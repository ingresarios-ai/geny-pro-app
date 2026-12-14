import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import type { Json } from '@/lib/database.types';
import { getFuturesSpec } from '@/lib/genychart';
import { evaluateMembershipAccess, extractMetricsFromState } from '@/lib/membership';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface ReplayTradeInput {
  id?: string;
  asset: string;
  dir: 'LONG' | 'SHORT' | string;
  qty: number;
  entry: number;
  exit: number;
  stop?: number | null;
  reason?: string;
  pnlUsd?: number;
  entryTs?: number;
  exitTs?: number;
  tradeDate?: string;
}

function createCleanBaseState(firstName: string, existing?: Record<string, unknown> | null) {
  const todayStr = new Date().toLocaleDateString('en-CA');
  const isDemo = Boolean(existing?.ejemplo);
  const baseObj = existing && typeof existing === 'object' ? existing : {};

  return {
    ...baseObj,
    v: 1,
    ejemplo: false,
    nombre:
      typeof existing?.nombre === 'string' && existing.nombre.trim()
        ? existing.nombre
        : firstName || 'Trader',
    reto:
      !isDemo && existing?.reto && typeof existing.reto === 'object'
        ? existing.reto
        : { inicio: todayStr, hechos: [] },
    diag:
      existing?.diag && typeof existing.diag === 'object'
        ? existing.diag
        : {
            paso: 1,
            hecho: false,
            areas: {
              finanzas: false,
              inversiones: false,
              trading: false,
              mentalidad: false,
              metas: false,
            },
            resp: {},
          },
    pedem:
      existing?.pedem && typeof existing.pedem === 'object'
        ? existing.pedem
        : {
            planear: false,
            ejecutar: false,
            documentar: false,
            evaluar: false,
            mejorar: false,
          },
    movs: isDemo ? [] : Array.isArray(existing?.movs) ? existing.movs : [],
    trades: isDemo ? [] : Array.isArray(existing?.trades) ? existing.trades : [],
    metas: isDemo ? [] : Array.isArray(existing?.metas) ? existing.metas : [],
    checks:
      isDemo || !existing?.checks || typeof existing.checks !== 'object'
        ? {}
        : existing.checks,
    chat: Array.isArray(existing?.chat) ? existing.chat : [],
    ...(isDemo ? { r21: undefined, sesiones: undefined } : {}),
  };
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  let body: { trades?: ReplayTradeInput[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const incoming = Array.isArray(body?.trades) ? body.trades : [];
  if (!incoming.length) {
    return NextResponse.json(
      { error: 'No hay operaciones para enviar a tu bitácora' },
      { status: 400 }
    );
  }

  const [{ data: profile }, { data: membership }, { data: appState }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('memberships').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('user_app_state').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed || !profile) {
    return NextResponse.json(
      { error: access.reason, code: 'membership_inactive' },
      { status: 403 }
    );
  }

  if (profile.role !== 'admin') {
    return NextResponse.json(
      {
        error: 'GenyChart está temporalmente disponible solo para administradores.',
        code: 'genychart_admin_only',
      },
      { status: 403 }
    );
  }

  const existingRaw =
    appState?.state && typeof appState.state === 'object' && !Array.isArray(appState.state)
      ? (appState.state as Record<string, unknown>)
      : null;

  const clearedDemo = Boolean(existingRaw?.ejemplo);
  const firstName = (profile.full_name || user.email?.split('@')[0] || 'Trader')
    .trim()
    .split(/\s+/)[0]
    .slice(0, 30);

  const nextState = createCleanBaseState(firstName, existingRaw);
  const currentTrades = Array.isArray(nextState.trades)
    ? [...(nextState.trades as Array<Record<string, unknown>>)]
    : [];

  const seenGcIds = new Set(
    currentTrades
      .map((t) => (typeof t.genychartId === 'string' ? t.genychartId : ''))
      .filter(Boolean)
  );

  let added = 0;
  let skipped = 0;
  const newTrades: Array<Record<string, unknown>> = [];

  for (const item of incoming.slice(0, 100)) {
    const assetRaw = String(item.asset || '').trim();
    const spec = getFuturesSpec(assetRaw);
    const dir = String(item.dir || '').toUpperCase() === 'SHORT' ? 'short' : 'long';
    const qty = Math.max(1, Math.round(Number(item.qty || 1)));
    const entry = Number(item.entry);
    const exit = Number(item.exit);

    if (!assetRaw || !Number.isFinite(entry) || !Number.isFinite(exit) || entry <= 0 || exit <= 0) {
      skipped++;
      continue;
    }

    const gcId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `gc:${spec.root}:${item.entryTs || 0}:${item.exitTs || 0}:${dir}:${entry}:${exit}:${qty}`;

    if (seenGcIds.has(gcId)) {
      skipped++;
      continue;
    }
    seenGcIds.add(gcId);

    const dateFromTs =
      item.exitTs && Number.isFinite(Number(item.exitTs)) && Number(item.exitTs) > 0
        ? new Date(Number(item.exitTs) * 1000).toISOString().slice(0, 10)
        : '';
    const tradeDate =
      item.tradeDate && /^\d{4}-\d{2}-\d{2}$/.test(item.tradeDate)
        ? item.tradeDate
        : dateFromTs || new Date().toLocaleDateString('en-CA');

    const reason = String(item.reason || 'Replay GenyChart').trim().slice(0, 80);
    const stopVal = Number(item.stop);
    const hasStop = Number.isFinite(stopVal) && stopVal > 0 && stopVal !== entry;

    newTrades.push({
      id: crypto.randomUUID().slice(0, 10),
      genychartId: gcId,
      fecha: tradeDate,
      tipo: 'futuros',
      activo: spec.root,
      dir,
      entrada: Number(entry.toFixed(4)),
      salida: Number(exit.toFixed(4)),
      ...(hasStop ? { stop: Number(stopVal.toFixed(4)) } : {}),
      cantidad: qty,
      mult: spec.pointMultUsd,
      setup: 'GenyChart Replay',
      emo: 'Calma',
      plan: true,
      nota: `Simulación GenyChart (${assetRaw}) · Salida: ${reason}`,
    });
    added++;
  }

  if (added === 0) {
    return NextResponse.json({
      ok: true,
      added: 0,
      skipped,
      clearedDemo,
      totalTrades: currentTrades.length,
    });
  }

  nextState.trades = [...currentTrades, ...newTrades];

  const todayStr = new Date().toISOString().slice(0, 10);
  const isNewActiveDay = profile.last_active_date !== todayStr;
  const nextActiveDays = (profile.active_days_count || 0) + (isNewActiveDay ? 1 : 0);
  const metrics = extractMetricsFromState(nextState as Record<string, unknown>, nextActiveDays);

  const statePayload = {
    user_id: user.id,
    state: nextState as unknown as Json,
    is_demo: metrics.is_demo,
    diag_completed: metrics.diag_completed,
    reto21_closed_days: metrics.reto21_closed_days,
    trades_count: metrics.trades_count,
    total_pnl: metrics.total_pnl,
    win_rate: metrics.win_rate,
    plan_adherence: metrics.plan_adherence,
    movements_count: metrics.movements_count,
    savings_rate: metrics.savings_rate,
    goals_count: metrics.goals_count,
    checkins_count: metrics.checkins_count,
    mindset_sessions_count: metrics.mindset_sessions_count,
    saved_strategies_count: metrics.saved_strategies_count,
    radar_scans_count: metrics.radar_scans_count,
    ideas_built_count: metrics.ideas_built_count,
    geny_messages_count: metrics.geny_messages_count,
    general_score: metrics.general_score,
  };

  const { error: upsertErr } = await supabase
    .from('user_app_state')
    .upsert(statePayload, { onConflict: 'user_id' });

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  await supabase
    .from('profiles')
    .update({
      stage: metrics.stage,
      active_days_count: nextActiveDays,
      last_active_date: todayStr,
      last_active_at: new Date().toISOString(),
      last_module: 'genychart',
    })
    .eq('id', user.id);

  return NextResponse.json({
    ok: true,
    added,
    skipped,
    clearedDemo,
    totalTrades: newTrades.length + currentTrades.length,
  });
}
