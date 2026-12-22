import type { MembershipRow, ProfileRow } from '@/lib/database.types';

export const STATE_SUMMARY_COLS =
  'user_id, is_demo, diag_completed, reto21_closed_days, trades_count, total_pnl, win_rate, plan_adherence, movements_count, savings_rate, goals_count, checkins_count, mindset_sessions_count, saved_strategies_count, radar_scans_count, ideas_built_count, geny_messages_count, general_score, updated_at' as const;

export type MembershipTier = 'core' | 'pro';

export const PLAN_NAMES: Record<MembershipTier, string> = {
  core: 'Geny Lab Core',
  pro: 'Geny Lab Pro',
};

export const PLAN_OPTIONS = [
  {
    value: 'Geny Lab Pro',
    tier: 'pro' as const,
    label: 'Geny Lab Pro',
    summary: 'Acceso total · Reto 1K - 10K ilimitado · Radar completo',
  },
  {
    value: 'Geny Lab Core',
    tier: 'core' as const,
    label: 'Geny Lab Core',
    summary: '1 ciclo Reto 1K - 10K · Radar Top 10 y ETF (20)',
  },
] as const;

export function resolvePlanTier(
  planName?: string | null,
  role?: string | null
): MembershipTier {
  if (role === 'admin' || role === 'mentor') return 'pro';
  if (/\bcore\b/i.test(String(planName || ''))) return 'core';
  return 'pro';
}

export function normalizePlanName(planName?: string | null): string {
  const clean = String(planName || '').trim();
  if (/\bcore\b/i.test(clean)) return PLAN_NAMES.core;
  if (!clean || /^geny\s*(pro|lab)$/i.test(clean)) return PLAN_NAMES.pro;
  return clean.slice(0, 80);
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/**
 * Returns an ISO timestamp exactly 1 calendar year after `startDate` (or now),
 * clamping Feb 29 to Feb 28 in non-leap years while preserving UTC time-of-day.
 */
export function addOneYearIso(startDate?: string | Date | null): string {
  const base =
    startDate instanceof Date
      ? new Date(startDate.getTime())
      : typeof startDate === 'string' && startDate.trim() && !Number.isNaN(Date.parse(startDate))
        ? new Date(startDate)
        : new Date();
  if (Number.isNaN(base.getTime())) {
    return addOneYearIso(new Date());
  }
  const nextYear = base.getUTCFullYear() + 1;
  const month = base.getUTCMonth();
  const day = base.getUTCDate();
  const clampedDay = month === 1 && day === 29 && !isLeapYear(nextYear) ? 28 : day;
  const next = new Date(
    Date.UTC(
      nextYear,
      month,
      clampedDay,
      base.getUTCHours(),
      base.getUTCMinutes(),
      base.getUTCSeconds(),
      base.getUTCMilliseconds()
    )
  );
  return next.toISOString();
}

/**
 * Computes YYYY-MM-DD exactly 1 calendar year after a YYYY-MM-DD input string.
 */
export function addOneYearDateInput(yyyyMmDd: string): string {
  const clean = String(yyyyMmDd || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
  const [yStr, mStr, dStr] = clean.split('-');
  const nextYear = Number(yStr) + 1;
  const month = Number(mStr);
  const day = Number(dStr);
  const clampedDay = month === 2 && day === 29 && !isLeapYear(nextYear) ? 28 : day;
  return `${String(nextYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function todayDateInput(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resolveEffectiveMembershipStatus(
  status: string,
  role: string,
  expiresAt: string | null
): string {
  if (
    status === 'active' &&
    role === 'student' &&
    expiresAt &&
    !Number.isNaN(Date.parse(expiresAt)) &&
    Date.parse(expiresAt) <= Date.now()
  ) {
    return 'expired';
  }
  return status;
}

export const EXPIRING_SOON_DAYS = 30;

export interface MembershipAccessEvaluation {
  allowed: boolean;
  isGracePeriod: boolean;
  graceEndsAt: string | null;
  isExpiringSoon: boolean;
  expiresAt: string | null;
  daysUntilExpiry: number | null;
  status: string;
  statusLabel: string;
  source: string;
  reason: string;
  tier: MembershipTier;
  planLabel: string;
}

export const STATUS_LABELS: Record<string, string> = {
  active: 'Activa',
  past_due: 'Pago pendiente (en período de gracia)',
  canceled: 'Cancelada',
  expired: 'Vencida',
  refunded: 'Reembolsada',
  paused: 'Pausada',
  inactive: 'Sin membresía activa',
};

export function evaluateMembershipAccess(
  profile: Pick<ProfileRow, 'role'> | null,
  membership:
    | (Pick<MembershipRow, 'status' | 'source' | 'expires_at' | 'grace_until'> & {
        plan_name?: string | null;
      })
    | null
): MembershipAccessEvaluation {
  const tier = resolvePlanTier(membership?.plan_name, profile?.role);
  const planLabel = PLAN_NAMES[tier];

  if (profile && (profile.role === 'admin' || profile.role === 'mentor')) {
    return {
      allowed: true,
      isGracePeriod: false,
      graceEndsAt: null,
      isExpiringSoon: false,
      expiresAt: null,
      daysUntilExpiry: null,
      status: 'active',
      statusLabel: profile.role === 'admin' ? 'Administrador' : 'Mentor',
      source: membership?.source || 'manual',
      reason: 'Rol administrativo',
      tier: 'pro',
      planLabel: PLAN_NAMES.pro,
    };
  }

  if (!membership) {
    return {
      allowed: false,
      isGracePeriod: false,
      graceEndsAt: null,
      isExpiringSoon: false,
      expiresAt: null,
      daysUntilExpiry: null,
      status: 'inactive',
      statusLabel: STATUS_LABELS.inactive,
      source: 'manual',
      reason: 'No encontramos una membresía asociada a este correo.',
      tier,
      planLabel,
    };
  }

  const now = Date.now();
  const status = membership.status || 'inactive';
  const source = membership.source || 'manual';

  if (status === 'active') {
    const expiresMs = membership.expires_at ? Date.parse(membership.expires_at) : NaN;
    if (!Number.isNaN(expiresMs) && expiresMs <= now) {
      return {
        allowed: false,
        isGracePeriod: false,
        graceEndsAt: null,
        isExpiringSoon: false,
        expiresAt: membership.expires_at,
        daysUntilExpiry: null,
        status: 'expired',
        statusLabel: STATUS_LABELS.expired,
        source,
        reason: 'Tu período de membresía ha finalizado.',
        tier,
        planLabel,
      };
    }

    const daysUntilExpiry =
      !Number.isNaN(expiresMs) ? Math.max(1, Math.ceil((expiresMs - now) / 86_400_000)) : null;
    const isExpiringSoon = daysUntilExpiry !== null && daysUntilExpiry <= EXPIRING_SOON_DAYS;

    return {
      allowed: true,
      isGracePeriod: false,
      graceEndsAt: null,
      isExpiringSoon,
      expiresAt: membership.expires_at ?? null,
      daysUntilExpiry,
      status: 'active',
      statusLabel: STATUS_LABELS.active,
      source,
      reason: 'Membresía activa',
      tier,
      planLabel,
    };
  }

  if (status === 'past_due') {
    if (membership.grace_until && new Date(membership.grace_until).getTime() > now) {
      return {
        allowed: true,
        isGracePeriod: true,
        graceEndsAt: membership.grace_until,
        isExpiringSoon: false,
        expiresAt: membership.expires_at ?? null,
        daysUntilExpiry: null,
        status: 'past_due',
        statusLabel: STATUS_LABELS.past_due,
        source,
        reason: 'Pago pendiente dentro del período de gracia.',
        tier,
        planLabel,
      };
    }
    return {
      allowed: false,
      isGracePeriod: false,
      graceEndsAt: membership.grace_until,
      isExpiringSoon: false,
      expiresAt: membership.expires_at ?? null,
      daysUntilExpiry: null,
      status: 'past_due',
      statusLabel: 'Suspendida por falta de pago',
      source,
      reason: 'El período de gracia para actualizar tu pago ha vencido.',
      tier,
      planLabel,
    };
  }

  const reasons: Record<string, string> = {
    canceled: 'Tu suscripción fue cancelada.',
    expired: 'Tu membresía ha expirado.',
    refunded: 'El acceso fue revocado por reembolso o contracargo.',
    paused: 'Tu membresía se encuentra pausada temporalmente.',
    inactive: 'Esta cuenta aún no tiene una membresía activa.',
  };

  return {
    allowed: false,
    isGracePeriod: false,
    graceEndsAt: null,
    isExpiringSoon: false,
    expiresAt: membership.expires_at ?? null,
    daysUntilExpiry: null,
    status,
    statusLabel: STATUS_LABELS[status] || status,
    source,
    reason: reasons[status] || 'Membresía inactiva.',
    tier,
    planLabel,
  };
}

export interface ExtractedStudentMetrics {
  is_demo: boolean;
  diag_completed: boolean;
  reto21_closed_days: number;
  trades_count: number;
  total_pnl: number;
  win_rate: number;
  plan_adherence: number;
  movements_count: number;
  savings_rate: number;
  goals_count: number;
  checkins_count: number;
  mindset_sessions_count: number;
  saved_strategies_count: number;
  radar_scans_count: number;
  ideas_built_count: number;
  geny_messages_count: number;
  general_score: number;
  stage: string;
  ranking_alias: string;
  ranking_opt_in: boolean;
  display_name: string;
  unlockedMilestones: string[];
}

function calcTradePnl(t: Record<string, unknown>): number {
  const entrada = Number(t.entrada || 0);
  const salida = Number(t.salida || 0);
  const cantidad = Number(t.cantidad || 0);
  const mult = Number(t.mult || 1) || 1;
  const comision = Number(t.comision || 0) || 0;
  if (t.pnlManual != null && !(entrada > 0 && salida > 0)) {
    return Number(t.pnlManual) - comision;
  }
  const dirFactor = t.dir === 'short' ? -1 : 1;
  return (salida - entrada) * cantidad * mult * dirFactor - comision;
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function isoDateDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86400000).toLocaleDateString('en-CA');
}

export function extractMetricsFromState(
  raw: Record<string, unknown> | null | undefined,
  activeDaysCount: number
): ExtractedStudentMetrics {
  const s = raw || {};
  const isDemo = Boolean(s.ejemplo);
  const diag = (s.diag as Record<string, unknown>) || {};
  const diagCompleted = Boolean(diag.hecho);

  const movs = Array.isArray(s.movs) ? (s.movs as Record<string, unknown>[]) : [];
  const trades = Array.isArray(s.trades) ? (s.trades as Record<string, unknown>[]) : [];
  const metas = Array.isArray(s.metas) ? (s.metas as Record<string, unknown>[]) : [];
  const sesiones = Array.isArray(s.sesiones) ? (s.sesiones as Record<string, unknown>[]) : [];
  const estrats = Array.isArray(s.estrats) ? (s.estrats as Record<string, unknown>[]) : [];
  const checks = (s.checks && typeof s.checks === 'object' ? s.checks : {}) as Record<
    string,
    Record<string, unknown>
  >;
  const r21 = (s.r21 && typeof s.r21 === 'object' ? s.r21 : {}) as Record<string, unknown>;
  const r21Dias = (r21.dias && typeof r21.dias === 'object' ? r21.dias : {}) as Record<
    string,
    Record<string, unknown>
  >;
  const jr = (s.jr && typeof s.jr === 'object' ? s.jr : {}) as Record<string, unknown>;
  const jrn = (jr.n && typeof jr.n === 'object' ? jr.n : {}) as Record<string, number>;

  const closedDays = isDemo
    ? 0
    : Object.values(r21Dias).filter((d) => Boolean(d && d.cerrado)).length;

  const ing = movs
    .filter((m) => m.tipo === 'ingreso')
    .reduce((acc, m) => acc + Number(m.monto || 0), 0);
  const gas = movs
    .filter((m) => m.tipo === 'gasto')
    .reduce((acc, m) => acc + Number(m.monto || 0), 0);
  const aho = movs
    .filter((m) => m.tipo === 'ahorro')
    .reduce((acc, m) => acc + Number(m.monto || 0), 0);
  const bal = ing - gas - aho;
  const savingsRate = ing > 0 ? aho / ing : 0;

  const pnls = trades.map(calcTradePnl);
  const wins = pnls.filter((p) => p > 0).length;
  const totalPnl = pnls.reduce((a, b) => a + b, 0);
  const winRate = pnls.length ? (wins / pnls.length) * 100 : 0;
  const planRate = pnls.length
    ? trades.filter((t) => Boolean(t.plan)).length / pnls.length
    : 0;
  const docRate = pnls.length
    ? trades.filter((t) => Boolean(t.nota && t.emo)).length / pnls.length
    : 0;

  const days7 = Array.from({ length: 7 }, (_, i) => isoDateDaysAgo(6 - i));
  const regDays = days7.filter((d) => movs.some((m) => m.fecha === d)).length;
  const finScore = movs.length
    ? clamp100(Math.min(savingsRate / 0.2, 1) * 70 + (regDays / 7) * 30 + (bal >= 0 ? 0 : -15))
    : 0;
  const traScore = pnls.length ? clamp100(planRate * 60 + docRate * 40) : 0;

  const cs7 = days7.map((d) => checks[d]).filter(Boolean);
  const menScore = cs7.length
    ? clamp100(
        (cs7.reduce((acc, c) => {
          const animo = Number(c.animo || 0);
          const energia = Number(c.energia || 0);
          const control = Number(c.control || 0);
          return acc + (animo + energia + control * 2) / 20;
        }, 0) /
          7) *
          100
      )
    : 0;
  const habScore = cs7.length
    ? clamp100(
        (cs7.reduce((acc, c) => {
          const h = (c.h && typeof c.h === 'object' ? c.h : {}) as Record<string, unknown>;
          return acc + Object.values(h).filter(Boolean).length;
        }, 0) /
          42) *
          100
      )
    : 0;

  const generalScore = isDemo ? 0 : Math.round((finScore + traScore + menScore + habScore) / 4);

  const realTrades = isDemo ? 0 : trades.length;
  const realMovs = isDemo ? 0 : movs.length;
  const realMetas = isDemo ? 0 : metas.length;
  const realChecks = isDemo ? 0 : Object.keys(checks).length;
  const realSesiones = isDemo ? 0 : sesiones.length;
  const savedStrategies = estrats.length;
  const radarScans = Number(jrn.radar || 0);
  const ideasBuilt = Number(jrn.armar || 0);
  const genyMsgs = Number(jrn.geny || 0);

  const uso =
    realTrades + realMovs + realChecks + savedStrategies + radarScans + genyMsgs;

  const stage =
    closedDays >= 21
      ? 'Graduado Reto 21'
      : closedDays >= 7 || activeDaysCount >= 10
        ? 'Comprometido'
        : activeDaysCount >= 3 && (closedDays >= 3 || uso >= 5)
          ? 'Constante'
          : diagCompleted || uso > 0
            ? 'Activado'
            : 'Registrado';

  const unlockedMilestones: string[] = [];
  if (diagCompleted) unlockedMilestones.push('diagnostico_completo');
  if (realTrades > 0) unlockedMilestones.push('primera_operacion');
  if (realMovs > 0) unlockedMilestones.push('primer_movimiento');
  if (realChecks > 0) unlockedMilestones.push('primer_checkin');
  if (realMetas > 0) unlockedMilestones.push('primera_meta');
  if (closedDays >= 1) unlockedMilestones.push('reto_dia_1');
  if (closedDays >= 7) unlockedMilestones.push('reto_dia_7');
  if (closedDays >= 14) unlockedMilestones.push('reto_dia_14');
  if (closedDays >= 21) unlockedMilestones.push('reto_completo');
  if (savedStrategies > 0) unlockedMilestones.push('primera_estrategia');
  if (radarScans > 0) unlockedMilestones.push('primer_radar');
  if (ideasBuilt > 0) unlockedMilestones.push('primera_idea_armada');
  if (genyMsgs > 0) unlockedMilestones.push('primera_charla_geny');
  if (activeDaysCount >= 3) unlockedMilestones.push('activo_3_dias');
  if (activeDaysCount >= 7) unlockedMilestones.push('activo_7_dias');
  if (activeDaysCount >= 14) unlockedMilestones.push('activo_14_dias');

  return {
    is_demo: isDemo,
    diag_completed: diagCompleted,
    reto21_closed_days: closedDays,
    trades_count: realTrades,
    total_pnl: isDemo ? 0 : Number(totalPnl.toFixed(2)),
    win_rate: isDemo ? 0 : Number(winRate.toFixed(1)),
    plan_adherence: isDemo ? 0 : Number((planRate * 100).toFixed(1)),
    movements_count: realMovs,
    savings_rate: isDemo ? 0 : Number((savingsRate * 100).toFixed(1)),
    goals_count: realMetas,
    checkins_count: realChecks,
    mindset_sessions_count: realSesiones,
    saved_strategies_count: savedStrategies,
    radar_scans_count: radarScans,
    ideas_built_count: ideasBuilt,
    geny_messages_count: genyMsgs,
    general_score: generalScore,
    stage,
    ranking_alias: typeof s.alias === 'string' ? s.alias.slice(0, 40) : '',
    ranking_opt_in: s.enRanking !== false,
    display_name: typeof s.nombre === 'string' && s.nombre.trim() ? s.nombre.trim().slice(0, 60) : 'Trader',
    unlockedMilestones,
  };
}

