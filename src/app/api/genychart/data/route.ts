import { NextResponse } from 'next/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import {
  getCanonicalPocRoots,
  getFutureRoot,
} from '@/lib/genychart-shared';
import {
  syncGenyChartFromDrive,
  type GenyChartBar,
} from '@/lib/genychart';
import { createAdminClient, createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const AUTO_REFRESH_AGE_MS = 55_000;

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed) {
    return NextResponse.json(
      { error: access.reason, code: 'membership_inactive' },
      { status: 403 }
    );
  }

  const isAdmin = profile?.role === 'admin';
  if (!isAdmin) {
    return NextResponse.json(
      {
        error: 'GenyChart está temporalmente disponible solo para administradores.',
        code: 'genychart_admin_only',
      },
      { status: 403 }
    );
  }
  const adminClient = createAdminClient();
  const readDb = adminClient || supabase;

  const url = new URL(request.url);
  const requestedInst = String(url.searchParams.get('instrument') || '').trim();
  const requestedDate = String(url.searchParams.get('date') || 'ALL').trim() || 'ALL';
  const metaOnly = url.searchParams.get('metaOnly') === '1';
  const noSync = url.searchParams.get('noSync') === '1';
  const forceRefresh = url.searchParams.get('refresh') === '1';
  const maxDaysRaw = Number(url.searchParams.get('maxDays') || 14);
  const maxDays = Number.isFinite(maxDaysRaw) ? Math.max(1, Math.min(60, maxDaysRaw)) : 14;

  let [{ data: metaRows }, { data: syncState }] = await Promise.all([
    readDb
      .from('genychart_days')
      .select('instrument, trade_date, tick_size, bar_count, last_ts')
      .order('trade_date', { ascending: false })
      .limit(2000),
    readDb.from('genychart_sync_state').select('*').eq('id', 1).maybeSingle(),
  ]);

  const lastSyncMs = syncState?.last_sync_at ? Date.parse(syncState.last_sync_at) : 0;
  const isVpsManaged = syncState?.last_sync_source === 'vps' && (metaRows?.length || 0) > 0;
  const shouldAutoSync =
    !noSync &&
    (Boolean(adminClient) || isAdmin) &&
    ((metaRows?.length || 0) === 0 ||
      forceRefresh ||
      (!isVpsManaged && (!lastSyncMs || Date.now() - lastSyncMs >= AUTO_REFRESH_AGE_MS)));

  let syncWarning = '';
  if (shouldAutoSync) {
    const syncRes = await syncGenyChartFromDrive({
      userClient: supabase,
      force: forceRefresh && isAdmin,
      isAdmin,
    });
    if (syncRes.state) syncState = syncRes.state;
    if (!syncRes.ok && !syncRes.skipped && syncRes.reason) {
      syncWarning = syncRes.reason;
    }
    if (syncRes.synced) {
      const refreshed = await readDb
        .from('genychart_days')
        .select('instrument, trade_date, tick_size, bar_count, last_ts')
        .order('trade_date', { ascending: false })
        .limit(2000);
      if (refreshed.data) metaRows = refreshed.data;
    }
  }

  const allMeta = metaRows || [];
  const instruments = Array.from(new Set(allMeta.map((r) => r.instrument))).sort((a, b) =>
    a.localeCompare(b)
  );

  const reqRoot = requestedInst ? getFutureRoot(requestedInst) : '';
  const reqCanon = requestedInst ? getCanonicalPocRoots(requestedInst) : [];
  const selectedInstrument =
    (requestedInst && instruments.find((i) => i === requestedInst)) ||
    (reqRoot && instruments.find((i) => getFutureRoot(i) === reqRoot)) ||
    (reqCanon.length > 0 && instruments.find((i) => reqCanon.includes(getFutureRoot(i)))) ||
    instruments.find((i) => i.toUpperCase().startsWith('MES')) ||
    instruments[0] ||
    '';

  const datesForInst = Array.from(
    new Set(allMeta.filter((r) => r.instrument === selectedInstrument).map((r) => r.trade_date))
  ).sort((a, b) => a.localeCompare(b));

  const datesAll = Array.from(new Set(allMeta.map((r) => r.trade_date))).sort((a, b) =>
    a.localeCompare(b)
  );
  const dates = datesForInst.length ? datesForInst : datesAll;

  if (metaOnly || !selectedInstrument) {
    return NextResponse.json({
      ok: true,
      instruments,
      dates,
      instrument: selectedInstrument,
      date: requestedDate,
      days: {},
      loadedDates: [],
      barCount: 0,
      sync: syncState,
      syncWarning: syncWarning || undefined,
    });
  }

  const selectedDate =
    requestedDate !== 'ALL' && dates.includes(requestedDate) ? requestedDate : 'ALL';
  const targetDates = selectedDate === 'ALL' ? dates.slice(-maxDays) : [selectedDate];

  const daysMap: Record<string, GenyChartBar[]> = {};
  let totalBarsLoaded = 0;

  if (targetDates.length > 0) {
    const { data: dayRows, error: dayErr } = await readDb
      .from('genychart_days')
      .select('trade_date, bars')
      .eq('instrument', selectedInstrument)
      .in('trade_date', targetDates)
      .order('trade_date', { ascending: true });

    if (dayErr) {
      return NextResponse.json({ error: dayErr.message }, { status: 500 });
    }

    for (const row of dayRows || []) {
      const arr = Array.isArray(row.bars) ? (row.bars as unknown as GenyChartBar[]) : [];
      daysMap[row.trade_date] = arr;
      totalBarsLoaded += arr.length;
    }
  }

  return NextResponse.json({
    ok: true,
    instruments,
    dates,
    instrument: selectedInstrument,
    date: selectedDate,
    days: daysMap,
    loadedDates: Object.keys(daysMap).sort(),
    barCount: totalBarsLoaded,
    sync: syncState,
    syncWarning: syncWarning || undefined,
  });
}
