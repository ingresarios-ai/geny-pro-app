import type { SupabaseClient } from '@supabase/supabase-js';
import { isSafePublicHttpsUrl } from '@/lib/app-url';
import type { Database, GenyChartSyncStateRow, Json } from '@/lib/database.types';
import {
  DEFAULT_GENYCHART_DRIVE_API_URL,
  GENYCHART_FUTURES_SPECS,
  getFuturesSpec,
  type FuturesSpec,
  type GenyChartBar,
} from '@/lib/genychart-shared';
import { createAdminClient, readAppSettings } from '@/lib/supabase/server';

export {
  DEFAULT_GENYCHART_DRIVE_API_URL,
  GENYCHART_FUTURES_SPECS,
  getFuturesSpec,
  type FuturesSpec,
  type GenyChartBar,
};

export const GENYCHART_SYNC_COOLDOWN_MS = 45_000;

export interface ParsedDayPayload {
  instrument: string;
  tradeDate: string;
  tickSize: number;
  bars: GenyChartBar[];
}

export interface CsvTextFile {
  name?: string;
  content: string;
}

export function toWallClockUnixSec(tsStr: string): number {
  const s = String(tsStr || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/.exec(s);
  if (m) {
    return Math.floor(
      Date.UTC(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3]),
        Number(m[4]),
        Number(m[5]),
        Number(m[6])
      ) / 1000
    );
  }
  const normalized = s.includes('T') ? s : s.replace(' ', 'T');
  const ms = Date.parse(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

export function unixSecToTradeDate(ts: number): string {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

function num(v: unknown, decimals?: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  if (typeof decimals === 'number') {
    const f = 10 ** decimals;
    return Math.round(n * f) / f;
  }
  return n;
}

function ch(v: unknown): string {
  return String(v ?? '').trim().slice(0, 1);
}

export function normalizeBar(raw: unknown): GenyChartBar | null {
  if (!Array.isArray(raw) || raw.length < 32) return null;
  const ts = Math.floor(Number(raw[0]));
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const open = num(raw[1], 4);
  const high = num(raw[2], 4);
  const low = num(raw[3], 4);
  const close = num(raw[4], 4);
  if (open <= 0 && close <= 0) return null;
  return [
    ts,
    open,
    high,
    low,
    close,
    Math.round(num(raw[5])),
    num(raw[6], 1),
    num(raw[7], 1),
    num(raw[8], 1),
    String(raw[9] ?? '').trim(),
    String(raw[10] ?? '').trim(),
    String(raw[11] ?? '').trim(),
    String(raw[12] ?? '').trim(),
    num(raw[13], 4),
    ch(raw[14]),
    ch(raw[15]),
    num(raw[16], 4),
    ch(raw[17]),
    ch(raw[18]),
    num(raw[19], 4),
    ch(raw[20]),
    ch(raw[21]),
    num(raw[22], 4),
    ch(raw[23]),
    ch(raw[24]),
    num(raw[25], 4),
    num(raw[26], 4),
    num(raw[27], 4),
    num(raw[28], 4),
    num(raw[29], 4),
    num(raw[30], 4),
    num(raw[31], 5) || 0.25,
  ];
}

interface PocSnap {
  ts: number;
  p30: number;
  p60: number;
  p120: number;
  p240: number;
  pD: number;
  pW: number;
}

export function parseGenyLabCsvsToDays(
  radarFiles: Array<CsvTextFile | string>,
  pocFiles: Array<CsvTextFile | string> = []
): ParsedDayPayload[] {
  const pocByInst = new Map<string, PocSnap[]>();

  for (const item of pocFiles) {
    const text = typeof item === 'string' ? item : item?.content || '';
    if (!text) continue;
    const lines = text.split(/\r?\n/);
    if (lines.length < 2) continue;

    const header = lines[0].split(',').map((h) => h.trim());
    const idxTs = header.indexOf('Timestamp') >= 0 ? header.indexOf('Timestamp') : 0;
    const idxInst = header.indexOf('Instrument') >= 0 ? header.indexOf('Instrument') : 1;
    const idxP30 = header.indexOf('POC_30') >= 0 ? header.indexOf('POC_30') : 9;
    const idxP60 = header.indexOf('POC_60') >= 0 ? header.indexOf('POC_60') : 10;
    const idxP120 = header.indexOf('POC_120') >= 0 ? header.indexOf('POC_120') : 11;
    const idxP240 = header.indexOf('POC_240') >= 0 ? header.indexOf('POC_240') : 12;
    const idxPD = header.indexOf('POC_D') >= 0 ? header.indexOf('POC_D') : 13;
    const idxPW = header.indexOf('POC_W') >= 0 ? header.indexOf('POC_W') : 14;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const p = line.split(',');
      if (p.length <= Math.max(idxInst, idxP30) || !p[idxTs]?.startsWith('202')) continue;
      const ts = toWallClockUnixSec(p[idxTs]);
      const inst = String(p[idxInst] || '').trim();
      if (!ts || !inst) continue;
      let list = pocByInst.get(inst);
      if (!list) {
        list = [];
        pocByInst.set(inst, list);
      }
      list.push({
        ts,
        p30: num(p[idxP30], 4),
        p60: num(p[idxP60], 4),
        p120: num(p[idxP120], 4),
        p240: num(p[idxP240], 4),
        pD: num(p[idxPD], 4),
        pW: num(p[idxPW], 4),
      });
    }
  }

  for (const list of pocByInst.values()) {
    list.sort((a, b) => a.ts - b.ts);
  }

  // Deduplicate by (instrument, ts), keeping the latest row encountered
  const instBars = new Map<string, Map<number, GenyChartBar>>();

  for (const item of radarFiles) {
    const text = typeof item === 'string' ? item : item?.content || '';
    if (!text) continue;
    const lines = text.split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const p = line.split(',');
      if (p.length < 38 || !p[0].startsWith('202')) continue;
      const ts = toWallClockUnixSec(p[0]);
      const inst = String(p[1] || '').trim();
      if (!ts || !inst) continue;

      let map = instBars.get(inst);
      if (!map) {
        map = new Map<number, GenyChartBar>();
        instBars.set(inst, map);
      }

      map.set(ts, [
        ts,
        num(p[3], 4),
        num(p[4], 4),
        num(p[5], 4),
        num(p[6], 4),
        Math.round(num(p[7])),
        num(p[8], 1),
        num(p[9], 1),
        num(p[10], 1),
        String(p[11] || '').trim(),
        String(p[12] || '').trim(),
        String(p[13] || '').trim(),
        String(p[14] || '').trim(),
        num(p[15], 4),
        ch(p[16]),
        ch(p[17]),
        num(p[19], 4),
        ch(p[20]),
        ch(p[21]),
        num(p[23], 4),
        ch(p[24]),
        ch(p[25]),
        num(p[27], 4),
        ch(p[28]),
        ch(p[29]),
        num(p[31], 4),
        num(p[32], 4),
        num(p[33], 4),
        num(p[34], 4),
        num(p[35], 4),
        num(p[36], 4),
        num(p[2], 5) || 0.25,
      ]);
    }
  }

  // Merge POC changes backward asof timestamp and bucket by (instrument, tradeDate)
  const dayBuckets = new Map<string, ParsedDayPayload>();

  for (const [inst, barMap] of instBars.entries()) {
    const sortedBars = Array.from(barMap.values()).sort((a, b) => a[0] - b[0]);
    const pocs = pocByInst.get(inst) || [];
    let pocPtr = -1;

    for (const bar of sortedBars) {
      const ts = bar[0];
      while (pocPtr + 1 < pocs.length && pocs[pocPtr + 1].ts <= ts) {
        pocPtr++;
      }
      if (pocPtr >= 0) {
        const snap = pocs[pocPtr];
        if (snap.p30 > 0) bar[25] = snap.p30;
        if (snap.p60 > 0) bar[26] = snap.p60;
        if (snap.p120 > 0) bar[27] = snap.p120;
        if (snap.p240 > 0) bar[28] = snap.p240;
        if (snap.pD > 0) bar[29] = snap.pD;
        if (snap.pW > 0) bar[30] = snap.pW;
      }

      const tradeDate = unixSecToTradeDate(ts);
      const key = `${inst}\u0000${tradeDate}`;
      let bucket = dayBuckets.get(key);
      if (!bucket) {
        bucket = {
          instrument: inst,
          tradeDate,
          tickSize: bar[31] || 0.25,
          bars: [],
        };
        dayBuckets.set(key, bucket);
      }
      bucket.bars.push(bar);
    }
  }

  return Array.from(dayBuckets.values()).sort((a, b) =>
    a.tradeDate === b.tradeDate
      ? a.instrument.localeCompare(b.instrument)
      : a.tradeDate.localeCompare(b.tradeDate)
  );
}

export function mergeBarsByTimestamp(
  existing: GenyChartBar[],
  incoming: GenyChartBar[]
): GenyChartBar[] {
  const map = new Map<number, GenyChartBar>();
  for (const raw of existing) {
    if (Array.isArray(raw) && raw.length >= 32) {
      map.set(Number(raw[0]), raw);
    }
  }
  for (const raw of incoming) {
    if (Array.isArray(raw) && raw.length >= 32) {
      map.set(Number(raw[0]), raw);
    }
  }
  return Array.from(map.values()).sort((a, b) => a[0] - b[0]);
}

export async function upsertGenyChartDays(
  db: SupabaseClient<Database>,
  days: ParsedDayPayload[],
  source: 'drive' | 'vps' | 'manual'
): Promise<{
  daysUpserted: number;
  barsProcessed: number;
  totalDays: number;
  totalBars: number;
}> {
  if (!days.length) {
    const { data: counts } = await db.from('genychart_days').select('bar_count');
    const totalDays = counts?.length || 0;
    const totalBars = (counts || []).reduce((acc, r) => acc + (r.bar_count || 0), 0);
    return { daysUpserted: 0, barsProcessed: 0, totalDays, totalBars };
  }

  const instruments = Array.from(new Set(days.map((d) => d.instrument)));
  const tradeDates = Array.from(new Set(days.map((d) => d.tradeDate)));

  const { data: existingRows, error: fetchErr } = await db
    .from('genychart_days')
    .select('instrument, trade_date, tick_size, bars')
    .in('instrument', instruments)
    .in('trade_date', tradeDates);

  if (fetchErr) {
    throw new Error(`Error leyendo histórico genychart_days: ${fetchErr.message}`);
  }

  const existingMap = new Map<string, { tickSize: number; bars: GenyChartBar[] }>();
  for (const row of existingRows || []) {
    const key = `${row.instrument}\u0000${row.trade_date}`;
    const rawBars = Array.isArray(row.bars) ? (row.bars as unknown as GenyChartBar[]) : [];
    existingMap.set(key, {
      tickSize: Number(row.tick_size) || 0.25,
      bars: rawBars,
    });
  }

  let barsProcessed = 0;
  const rowsToUpsert: Database['public']['Tables']['genychart_days']['Insert'][] = [];

  for (const day of days) {
    const key = `${day.instrument}\u0000${day.tradeDate}`;
    const prev = existingMap.get(key);
    const merged = prev ? mergeBarsByTimestamp(prev.bars, day.bars) : mergeBarsByTimestamp([], day.bars);
    if (!merged.length) continue;

    barsProcessed += day.bars.length;
    const lastBar = merged[merged.length - 1];
    rowsToUpsert.push({
      instrument: day.instrument,
      trade_date: day.tradeDate,
      tick_size: Number(day.tickSize || lastBar[31] || prev?.tickSize || 0.25),
      bar_count: merged.length,
      last_ts: Number(lastBar[0]) || 0,
      bars: merged as unknown as Json,
    });
  }

  const BATCH_SIZE = 7;
  for (let i = 0; i < rowsToUpsert.length; i += BATCH_SIZE) {
    const batch = rowsToUpsert.slice(i, i + BATCH_SIZE);
    const { error: upsertErr } = await db
      .from('genychart_days')
      .upsert(batch, { onConflict: 'instrument,trade_date' });
    if (upsertErr) {
      throw new Error(`Error guardando genychart_days: ${upsertErr.message}`);
    }
  }

  const { data: allCounts } = await db.from('genychart_days').select('bar_count').limit(5000);
  const totalDays = allCounts?.length || rowsToUpsert.length;
  const totalBars = (allCounts || []).reduce((acc, r) => acc + (r.bar_count || 0), 0);

  await db.from('genychart_sync_state').upsert(
    {
      id: 1,
      last_sync_at: new Date().toISOString(),
      last_sync_source: source,
      last_sync_status: 'ok',
      last_sync_error: '',
      last_days_count: totalDays,
      last_bars_count: totalBars,
    },
    { onConflict: 'id' }
  );

  return {
    daysUpserted: rowsToUpsert.length,
    barsProcessed,
    totalDays,
    totalBars,
  };
}

export async function syncGenyChartFromDrive(options: {
  userClient: SupabaseClient<Database>;
  force?: boolean;
  isAdmin?: boolean;
}): Promise<{
  ok: boolean;
  synced: boolean;
  skipped: boolean;
  reason?: string;
  daysUpserted: number;
  barsProcessed: number;
  state: GenyChartSyncStateRow | null;
}> {
  const { userClient, force = false, isAdmin = false } = options;
  const adminClient = createAdminClient();
  const db: SupabaseClient<Database> | null = adminClient || (isAdmin ? userClient : null);

  const { data: currentState } = await (db || userClient)
    .from('genychart_sync_state')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (!db) {
    return {
      ok: false,
      synced: false,
      skipped: true,
      reason: 'Sin permisos de escritura en backend (falta SUPABASE_SERVICE_ROLE_KEY)',
      daysUpserted: 0,
      barsProcessed: 0,
      state: currentState ?? null,
    };
  }

  const lastSyncMs = currentState?.last_sync_at
    ? Date.parse(currentState.last_sync_at)
    : 0;
  const hasCachedDays = (currentState?.last_days_count || 0) > 0;

  if (!force && hasCachedDays && lastSyncMs > 0 && Date.now() - lastSyncMs < GENYCHART_SYNC_COOLDOWN_MS) {
    return {
      ok: true,
      synced: false,
      skipped: true,
      reason: 'cooldown',
      daysUpserted: 0,
      barsProcessed: 0,
      state: currentState ?? null,
    };
  }

  const settings = await readAppSettings(userClient, 'genychart_drive_api_url');
  const configuredUrl = String(settings?.genychart_drive_api_url || '').trim();
  if (settings && !configuredUrl) {
    return {
      ok: true,
      synced: false,
      skipped: true,
      reason: 'drive_disabled',
      daysUpserted: 0,
      barsProcessed: 0,
      state: currentState ?? null,
    };
  }
  const driveUrl = configuredUrl || DEFAULT_GENYCHART_DRIVE_API_URL;

  if (!isSafePublicHttpsUrl(driveUrl)) {
    return {
      ok: false,
      synced: false,
      skipped: true,
      reason: 'URL de Drive API inválida o no segura',
      daysUpserted: 0,
      barsProcessed: 0,
      state: currentState ?? null,
    };
  }

  try {
    const res = await fetch(driveUrl, {
      redirect: 'follow',
      cache: 'no-store',
      signal: AbortSignal.timeout(25_000),
    });

    if (!res.ok) {
      throw new Error(`Drive API respondió HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      radarFiles?: CsvTextFile[];
      files?: CsvTextFile[];
      pocFiles?: CsvTextFile[];
    };

    if (json.ok === false) {
      throw new Error(json.error || 'Error reportado por Drive API');
    }

    const radarFiles = Array.isArray(json.radarFiles)
      ? json.radarFiles
      : Array.isArray(json.files)
        ? json.files
        : [];
    const pocFiles = Array.isArray(json.pocFiles) ? json.pocFiles : [];

    if (!radarFiles.length) {
      throw new Error('Drive API no devolvió archivos Radar CSV');
    }

    const parsedDays = parseGenyLabCsvsToDays(radarFiles, pocFiles);
    if (!parsedDays.length) {
      throw new Error('No se encontraron barras válidas en los CSV de Drive');
    }

    const result = await upsertGenyChartDays(db, parsedDays, 'drive');
    const { data: nextState } = await db
      .from('genychart_sync_state')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    return {
      ok: true,
      synced: true,
      skipped: false,
      daysUpserted: result.daysUpserted,
      barsProcessed: result.barsProcessed,
      state: nextState ?? null,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Error sincronizando Drive API';
    await db
      .from('genychart_sync_state')
      .upsert(
        {
          id: 1,
          last_sync_at: currentState?.last_sync_at ?? null,
          last_sync_source: currentState?.last_sync_source || 'drive',
          last_sync_status: 'error',
          last_sync_error: errMsg.slice(0, 400),
          last_days_count: currentState?.last_days_count || 0,
          last_bars_count: currentState?.last_bars_count || 0,
        },
        { onConflict: 'id' }
      );

    const { data: errState } = await db
      .from('genychart_sync_state')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    return {
      ok: false,
      synced: false,
      skipped: false,
      reason: errMsg,
      daysUpserted: 0,
      barsProcessed: 0,
      state: errState ?? null,
    };
  }
}

export async function resolveGenyChartIngestSecret(
  userClient?: SupabaseClient<Database>
): Promise<string> {
  const admin = createAdminClient();
  if (admin) {
    const { data } = await admin
      .from('app_settings')
      .select('genychart_ingest_secret')
      .eq('id', 1)
      .maybeSingle();
    if (data?.genychart_ingest_secret?.trim()) {
      return data.genychart_ingest_secret.trim();
    }
  } else if (userClient) {
    const settings = await readAppSettings(userClient, 'genychart_ingest_secret');
    if (settings?.genychart_ingest_secret?.trim()) {
      return settings.genychart_ingest_secret.trim();
    }
  }
  return (process.env.GENYCHART_INGEST_SECRET || '').trim();
}
