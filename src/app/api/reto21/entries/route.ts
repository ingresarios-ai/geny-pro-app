import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import {
  AccountType,
  computeSingleTraderStats,
  dbRowToEntryDto,
  normalizeAccountType,
  rankTraders,
} from '@/lib/reto21';

export const maxDuration = 30;

async function syncRetoProgress(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  userEmail: string,
  cycleNumber: number
) {
  const { data: cycleRows } = await supabase
    .from('reto21_entries')
    .select('entry_date')
    .eq('user_id', userId)
    .eq('cycle_number', cycleNumber);

  const distinctDays = Math.min(
    21,
    new Set((cycleRows || []).map((r) => String(r.entry_date).slice(0, 10))).size
  );

  const db = createAdminClient() || supabase;

  const { data: appState } = await db
    .from('user_app_state')
    .select('is_demo')
    .eq('user_id', userId)
    .maybeSingle();

  if (appState) {
    await db
      .from('user_app_state')
      .update({
        reto21_closed_days: distinctDays,
        is_demo: distinctDays > 0 ? false : appState.is_demo,
      })
      .eq('user_id', userId);
  } else if (distinctDays > 0) {
    await db.from('user_app_state').insert({
      user_id: userId,
      is_demo: false,
      reto21_closed_days: distinctDays,
      state: {},
    });
  }

  if (distinctDays >= 21) {
    await db.from('profiles').update({ stage: 'Graduado Reto 21' }).eq('id', userId);
  } else if (distinctDays >= 7) {
    await db
      .from('profiles')
      .update({ stage: 'Comprometido' })
      .eq('id', userId)
      .in('stage', ['Registrado', 'Activado', 'Constante']);
  } else if (distinctDays >= 1) {
    await db
      .from('profiles')
      .update({ stage: 'Activado' })
      .eq('id', userId)
      .eq('stage', 'Registrado');
  }

  const milestones: string[] = [];
  if (distinctDays >= 1) milestones.push('reto_dia_1');
  if (distinctDays >= 7) milestones.push('reto_dia_7');
  if (distinctDays >= 14) milestones.push('reto_dia_14');
  if (distinctDays >= 21) milestones.push('reto_completo');

  if (milestones.length > 0) {
    const { data: existingEvents } = await db
      .from('user_events')
      .select('event_name')
      .eq('user_id', userId)
      .in('event_name', milestones);

    const seen = new Set((existingEvents || []).map((e) => e.event_name));
    const inserts = milestones
      .filter((m) => !seen.has(m))
      .map((m) => ({
        user_id: userId,
        email: userEmail,
        event_name: m,
        payload: { source: 'reto21_v2', cycle_number: cycleNumber, days: distinctDays },
      }));

    if (inserts.length > 0) {
      await db.from('user_events').insert(inserts);
    }
  }

  return distinctDays;
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: profile }, { data: membership }, { data: rawEntries }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, email, full_name, role, reto21_active_cycle')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('reto21_entries')
      .select('*')
      .eq('user_id', user.id)
      .order('cycle_number', { ascending: false })
      .order('entry_date', { ascending: true }),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed || !profile) {
    return NextResponse.json({ error: access.reason }, { status: 403 });
  }

  const activeCycle =
    access.tier === 'core' ? 1 : Math.max(1, Number(profile.reto21_active_cycle || 1));
  const entries = (rawEntries || []).map(dbRowToEntryDto);

  const byCycle = new Map<number, typeof entries>();
  for (const e of entries) {
    const arr = byCycle.get(e.cycleNumber) || [];
    arr.push(e);
    byCycle.set(e.cycleNumber, arr);
  }

  const cycleNumbers = Array.from(new Set([activeCycle, ...byCycle.keys()])).sort(
    (a, b) => b - a
  );

  const cycleSummaries = cycleNumbers.map((cNum) => {
    const cEntries = byCycle.get(cNum) || [];
    const stats = computeSingleTraderStats(cEntries, {
      userId: user.id,
      email: profile.email || user.email || '',
      displayName: profile.full_name,
      cycleNumber: cNum,
      isCurrentUser: true,
    });
    const ranked = stats ? rankTraders([stats])[0] : null;
    return {
      cycleNumber: cNum,
      participations: cEntries.length,
      diasOperados: stats?.diasOperados ?? 0,
      totalTrades: stats?.totalTrades ?? 0,
      positiveTrades: stats?.positiveTrades ?? 0,
      negativeTrades: stats?.negativeTrades ?? 0,
      netProfit: stats ? Number((stats.totalGains - stats.totalLosses).toFixed(2)) : 0,
      profitFactor:
        stats && Number.isFinite(stats.profitFactor)
          ? Number(Number(stats.profitFactor).toFixed(2))
          : stats && stats.totalGains > 0 && stats.totalLosses === 0
            ? null
            : 0,
      battingAverage: stats ? Number((stats.battingAverage * 100).toFixed(1)) : 0,
      score: ranked ? Number((ranked.score * 100).toFixed(2)) : 0,
      startDate: cEntries[0]?.entryDate || null,
      endDate: cEntries[cEntries.length - 1]?.entryDate || null,
    };
  });

  return NextResponse.json({
    activeCycle,
    planTier: access.tier,
    planLabel: access.planLabel,
    entries,
    cycleSummaries,
  });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, email, role, reto21_active_cycle')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed || !profile) {
    return NextResponse.json({ error: access.reason }, { status: 403 });
  }

  let body: {
    cycleNumber?: number;
    entryDate?: string;
    didTrade?: boolean;
    hadPlan?: string;
    accountType?: string;
    tradeCount?: number;
    positiveTrades?: number;
    totalGains?: number;
    negativeTrades?: number;
    totalLosses?: number;
    market?: string;
    strategyType?: string;
    sentiments?: string[];
    accountScreenshotUrl?: string;
    playbookScreenshotUrl?: string;
    observations?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const requestedCycle = Math.max(
    1,
    Math.round(Number(body.cycleNumber || profile.reto21_active_cycle || 1))
  );
  if (access.tier === 'core' && requestedCycle > 1) {
    return NextResponse.json(
      {
        error: 'Los ciclos adicionales del Reto 1K - 10K son exclusivos de Geny Lab Pro.',
        code: 'pro_required',
      },
      { status: 403 }
    );
  }
  const cycleNumber = access.tier === 'core' ? 1 : requestedCycle;

  const entryDate = String(body.entryDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
    return NextResponse.json({ error: 'Fecha inválida (formato requerido YYYY-MM-DD)' }, { status: 400 });
  }

  // Enforce max 21 days per cycle unless updating an existing day
  const { data: existingCycleRows } = await supabase
    .from('reto21_entries')
    .select('id, entry_date')
    .eq('user_id', user.id)
    .eq('cycle_number', cycleNumber);

  const existingForDate = (existingCycleRows || []).find(
    (r) => String(r.entry_date).slice(0, 10) === entryDate
  );

  if (!existingForDate && (existingCycleRows || []).length >= 21) {
    return NextResponse.json(
      {
        error:
          access.tier === 'core'
            ? 'Ya completaste los 21 días de tu ciclo incluido en Geny Lab Core. Pasa a Geny Lab Pro para abrir nuevos ciclos.'
            : `Ya completaste los 21 días del Ciclo #${cycleNumber}. Inicia un nuevo ciclo para seguir registrando.`,
      },
      { status: 400 }
    );
  }

  const didTrade = body.didTrade !== false;
  const accountType = normalizeAccountType(body.accountType || AccountType.DEMO);
  const safePositive = didTrade
    ? Math.max(0, Math.min(1000, Math.round(Number(body.positiveTrades || 0))))
    : 0;
  const safeNegative = didTrade
    ? Math.max(0, Math.min(1000, Math.round(Number(body.negativeTrades || 0))))
    : 0;
  const rawTradeCount = didTrade
    ? Math.max(0, Math.min(2000, Math.round(Number(body.tradeCount || 0))))
    : 0;
  const safeTradeCount =
    didTrade && rawTradeCount > 0 ? rawTradeCount : safePositive + safeNegative;
  const safeGains = didTrade
    ? Math.max(0, Number(Number(body.totalGains || 0).toFixed(2)))
    : 0;
  const safeLosses = didTrade
    ? Math.max(0, Number(Math.abs(Number(body.totalLosses || 0)).toFixed(2)))
    : 0;

  const sentiments = (Array.isArray(body.sentiments) ? body.sentiments : [])
    .map((s) => String(s || '').trim().slice(0, 48))
    .filter(Boolean)
    .slice(0, 12);

  const sanitizeUrl = (u?: string) => {
    const s = String(u || '').trim().slice(0, 1000);
    if (!s) return '';
    if (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/')) {
      return s;
    }
    return '';
  };

  const payload = {
    user_id: user.id,
    cycle_number: cycleNumber,
    entry_date: entryDate,
    did_trade: didTrade,
    had_plan: String(body.hadPlan || 'Sí, lo cumplí al pie de la letra').trim().slice(0, 120),
    account_type: accountType,
    trade_count: safeTradeCount,
    positive_trades: safePositive,
    total_gains: safeGains,
    negative_trades: safeNegative,
    total_losses: safeLosses,
    market: String(body.market || '').trim().slice(0, 100),
    strategy_type: String(body.strategyType || 'Discrecional').trim().slice(0, 100),
    sentiments,
    account_screenshot_url: sanitizeUrl(body.accountScreenshotUrl),
    playbook_screenshot_url: sanitizeUrl(body.playbookScreenshotUrl),
    observations: String(body.observations || '').trim().slice(0, 2000),
  };

  const { data: savedRow, error: saveErr } = await supabase
    .from('reto21_entries')
    .upsert(payload, { onConflict: 'user_id,cycle_number,entry_date' })
    .select('*')
    .single();

  if (saveErr || !savedRow) {
    return NextResponse.json(
      { error: saveErr?.message || 'No se pudo guardar el reporte del día' },
      { status: 500 }
    );
  }

  const distinctDays = await syncRetoProgress(
    supabase,
    user.id,
    profile.email || user.email || '',
    cycleNumber
  );

  return NextResponse.json({
    ok: true,
    entry: dbRowToEntryDto(savedRow),
    closedDays: distinctDays,
  });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, email, role, reto21_active_cycle')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed || !profile) {
    return NextResponse.json({ error: access.reason }, { status: 403 });
  }

  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  if (!id) {
    return NextResponse.json({ error: 'Falta id de registro' }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from('reto21_entries')
    .select('id, cycle_number')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Registro no encontrado' }, { status: 404 });
  }

  const { error: delErr } = await supabase
    .from('reto21_entries')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  const activeCycle =
    access.tier === 'core' ? 1 : Math.max(1, Number(profile.reto21_active_cycle || 1));
  const distinctDays = await syncRetoProgress(
    supabase,
    user.id,
    profile.email || user.email || '',
    activeCycle
  );

  return NextResponse.json({ ok: true, closedDays: distinctDays });
}
