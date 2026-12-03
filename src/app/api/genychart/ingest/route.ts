import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  normalizeBar,
  parseGenyLabCsvsToDays,
  resolveGenyChartIngestSecret,
  unixSecToTradeDate,
  upsertGenyChartDays,
  type CsvTextFile,
  type GenyChartBar,
  type ParsedDayPayload,
} from '@/lib/genychart';
import { createAdminClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractProvidedKey(request: Request): string {
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return (request.headers.get('x-genychart-key') || '').trim();
}

export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          'SUPABASE_SERVICE_ROLE_KEY no está configurada en el servidor para ingesta externa.',
      },
      { status: 503 }
    );
  }

  const expectedSecret = await resolveGenyChartIngestSecret();
  if (!expectedSecret) {
    return NextResponse.json(
      {
        error:
          'Configura la Llave de Ingesta (genychart_ingest_secret en Admin Integraciones o GENYCHART_INGEST_SECRET).',
      },
      { status: 503 }
    );
  }

  const provided = extractProvidedKey(request);
  if (!timingSafeMatch(provided, expectedSecret)) {
    return NextResponse.json({ error: 'Llave de ingesta inválida' }, { status: 401 });
  }

  let body: {
    radarFiles?: Array<CsvTextFile | string>;
    pocFiles?: Array<CsvTextFile | string>;
    days?: Array<{
      instrument?: string;
      tradeDate?: string;
      tickSize?: number;
      bars?: unknown[];
    }>;
    instrument?: string;
    tickSize?: number;
    bars?: unknown[];
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  let parsedDays: ParsedDayPayload[] = [];

  if (Array.isArray(body.radarFiles) && body.radarFiles.length > 0) {
    parsedDays = parseGenyLabCsvsToDays(
      body.radarFiles,
      Array.isArray(body.pocFiles) ? body.pocFiles : []
    );
  } else if (Array.isArray(body.days) && body.days.length > 0) {
    for (const item of body.days) {
      const instrument = String(item?.instrument || '').trim();
      const rawBars = Array.isArray(item?.bars) ? item.bars : [];
      if (!instrument || !rawBars.length) continue;

      const byDate = new Map<string, GenyChartBar[]>();
      for (const rb of rawBars) {
        const bar = normalizeBar(rb);
        if (!bar) continue;
        const d =
          item.tradeDate && /^\d{4}-\d{2}-\d{2}$/.test(item.tradeDate)
            ? item.tradeDate
            : unixSecToTradeDate(bar[0]);
        const list = byDate.get(d) || [];
        list.push(bar);
        byDate.set(d, list);
      }

      for (const [tradeDate, bars] of byDate.entries()) {
        parsedDays.push({
          instrument,
          tradeDate,
          tickSize: Number(item.tickSize || bars[0]?.[31] || 0.25),
          bars,
        });
      }
    }
  } else if (Array.isArray(body.bars) && body.bars.length > 0) {
    const bucket = new Map<string, ParsedDayPayload>();
    for (const item of body.bars) {
      let instrument = String(body.instrument || '').trim();
      let tradeDate = '';
      let rawArr: unknown = item;
      let tickSize = Number(body.tickSize || 0);

      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const obj = item as Record<string, unknown>;
        instrument = String(obj.instrument || instrument).trim();
        tradeDate = typeof obj.tradeDate === 'string' ? obj.tradeDate : '';
        tickSize = Number(obj.tickSize || tickSize || 0);
        rawArr = obj.bar ?? obj.bars;
      }

      const bar = normalizeBar(rawArr);
      if (!instrument || !bar) continue;
      const resolvedDate = /^\d{4}-\d{2}-\d{2}$/.test(tradeDate)
        ? tradeDate
        : unixSecToTradeDate(bar[0]);
      const key = `${instrument}\u0000${resolvedDate}`;
      let entry = bucket.get(key);
      if (!entry) {
        entry = {
          instrument,
          tradeDate: resolvedDate,
          tickSize: tickSize || bar[31] || 0.25,
          bars: [],
        };
        bucket.set(key, entry);
      }
      entry.bars.push(bar);
    }
    parsedDays = Array.from(bucket.values());
  } else {
    return NextResponse.json(
      { error: 'Se esperaba radarFiles, days o bars en el cuerpo JSON' },
      { status: 400 }
    );
  }

  if (!parsedDays.length) {
    return NextResponse.json(
      { error: 'No se encontraron barras válidas en el payload recibido' },
      { status: 400 }
    );
  }

  try {
    const result = await upsertGenyChartDays(admin, parsedDays, 'vps');
    return NextResponse.json({
      ok: true,
      daysUpserted: result.daysUpserted,
      barsProcessed: result.barsProcessed,
      totalDays: result.totalDays,
      totalBars: result.totalBars,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error guardando datos en Supabase';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
