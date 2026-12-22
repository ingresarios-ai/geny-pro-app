import type { MembershipPlanRow } from '@/lib/database.types';
import { resolvePlanTier } from '@/lib/membership';
import { GENY_TOOLS } from '@/lib/tools';

export const RADAR_UNIVERSE_OPTIONS = [
  { key: 'top10', label: 'Las 10 más líquidas' },
  { key: 'etf', label: 'Solo ETF (20)' },
  { key: 'top30', label: 'Top 30 Acciones' },
  { key: 'top60', label: 'Top 60 Acciones' },
  { key: 'lista', label: 'Lista personalizada' },
] as const;

export const ALL_TOOL_KEYS_LIST = GENY_TOOLS.map((t) => t.key);

export interface ResolvedPlanPermissions {
  slug: string;
  name: string;
  allowedTools: string[];
  radarUniverses: string[];
  aiDailyLimit: number;
  reto21MaxCycles: number | null;
}

export function slugifyPlan(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function resolvePlanForUser(
  plans: MembershipPlanRow[],
  planName?: string | null,
  role?: string | null
): ResolvedPlanPermissions {
  if (role === 'admin' || role === 'mentor') {
    return {
      slug: 'pro',
      name: role === 'admin' ? 'Super Admin' : 'Mentor',
      allowedTools: role === 'admin' ? ALL_TOOL_KEYS_LIST : ALL_TOOL_KEYS_LIST.filter((k) => k !== 'genychart'),
      radarUniverses: RADAR_UNIVERSE_OPTIONS.map((u) => u.key),
      aiDailyLimit: 500,
      reto21MaxCycles: null,
    };
  }

  const cleanName = String(planName || '').trim().toLowerCase();
  const cleanSlug = slugifyPlan(planName || '');

  const matched =
    plans.find((p) => p.name.trim().toLowerCase() === cleanName) ||
    plans.find((p) => p.slug.toLowerCase() === cleanSlug) ||
    plans.find((p) => cleanName && cleanName.includes(p.slug.toLowerCase())) ||
    plans.find((p) => p.slug === resolvePlanTier(planName, role)) ||
    null;

  if (matched) {
    return {
      slug: matched.slug,
      name: matched.name,
      allowedTools: Array.isArray(matched.allowed_tools) ? matched.allowed_tools : [],
      radarUniverses: Array.isArray(matched.radar_universes) ? matched.radar_universes : [],
      aiDailyLimit: matched.ai_daily_limit ?? 30,
      reto21MaxCycles: matched.reto21_max_cycles,
    };
  }

  // Safe fallback if plans table were empty
  const tier = resolvePlanTier(planName, role);
  if (tier === 'core') {
    return {
      slug: 'core',
      name: 'Geny Lab Core',
      allowedTools: ['inicio', 'ruta', 'reto21', 'trading', 'radar', 'dinero', 'metas', 'mentalidad', 'progreso', 'geny'],
      radarUniverses: ['top10', 'etf'],
      aiDailyLimit: 35,
      reto21MaxCycles: 1,
    };
  }
  return {
    slug: 'pro',
    name: 'Geny Lab Pro',
    allowedTools: ALL_TOOL_KEYS_LIST.filter((k) => k !== 'genychart'),
    radarUniverses: RADAR_UNIVERSE_OPTIONS.map((u) => u.key),
    aiDailyLimit: 100,
    reto21MaxCycles: null,
  };
}
