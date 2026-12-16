import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  normalizePlanName,
  resolveEffectiveMembershipStatus,
  resolvePlanTier,
  STATE_SUMMARY_COLS,
} from '@/lib/membership';
import { VALID_TOOL_KEYS } from '@/lib/tools';
import {
  AdminToolUsageClient,
  type ToolAnalyticsEvent,
  type ToolAnalyticsUser,
} from '@/components/AdminToolUsageClient';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 1000;

const EXCLUDED_USER_EVENTS = new Set([
  'registro',
  'login',
  'compra_aprobada',
  'renovacion',
  'membresia_actualizada',
  'test_ghl',
  'sync_manual',
  'activacion_ghl_pro',
  'activacion_ghl_core',
  'alta_manual_admin',
]);

async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null }>,
  maxPages = 25
): Promise<T[]> {
  const all: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data } = await fetchPage(from, to);
    const batch = data || [];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return all;
}

export default async function AdminEstadisticasPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin/estadisticas');
  }

  const { data: viewer } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (!viewer || !['admin', 'mentor'].includes(viewer.role)) {
    redirect('/');
  }

  const [profiles, memberships, states, toolEvents, aiLogs, retoEntries, userEvents] =
    await Promise.all([
      fetchAllPages((from, to) =>
        supabase
          .from('profiles')
          .select('id, full_name, email, role, stage, last_active_at, last_module, created_at')
          .order('created_at', { ascending: false })
          .range(from, to)
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('memberships')
          .select('user_id, plan_name, status, expires_at')
          .range(from, to)
      ),
      fetchAllPages((from, to) =>
        supabase.from('user_app_state').select(STATE_SUMMARY_COLS).range(from, to)
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('tool_usage_events')
          .select('user_id, tool_key, event_type, created_at')
          .order('created_at', { ascending: false })
          .range(from, to)
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('ai_usage_logs')
          .select('user_id, created_at')
          .order('created_at', { ascending: false })
          .range(from, to)
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('reto21_entries')
          .select('user_id, created_at')
          .order('created_at', { ascending: false })
          .range(from, to)
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('user_events')
          .select('user_id, module, event_name, created_at')
          .order('created_at', { ascending: false })
          .range(from, to)
      ),
    ]);

  const memMap = new Map(memberships.map((m) => [m.user_id, m]));
  const stateMap = new Map(states.map((s) => [s.user_id, s]));

  const users: ToolAnalyticsUser[] = profiles.map((p) => {
    const m = memMap.get(p.id) || null;
    const st = stateMap.get(p.id) || null;
    const planTier = resolvePlanTier(m?.plan_name, p.role);
    const planLabel = m?.plan_name ? normalizePlanName(m.plan_name) : 'Geny Lab Pro';
    const effectiveStatus = m
      ? resolveEffectiveMembershipStatus(m.status, p.role, m.expires_at)
      : p.role === 'admin' || p.role === 'mentor'
        ? 'active'
        : 'inactive';

    return {
      id: p.id,
      fullName: p.full_name || '',
      email: p.email,
      role: p.role,
      stage: p.stage,
      planTier,
      planLabel,
      effectiveStatus,
      lastActiveAt: p.last_active_at,
      lastModule: p.last_module,
      stateMetrics: st
        ? {
            isDemo: Boolean(st.is_demo),
            updatedAt: st.updated_at,
            diagCompleted: Boolean(st.diag_completed),
            reto21ClosedDays: st.reto21_closed_days || 0,
            tradesCount: st.trades_count || 0,
            movementsCount: st.movements_count || 0,
            goalsCount: st.goals_count || 0,
            checkinsCount: st.checkins_count || 0,
            mindsetSessionsCount: st.mindset_sessions_count || 0,
            savedStrategiesCount: st.saved_strategies_count || 0,
            radarScansCount: st.radar_scans_count || 0,
            ideasBuiltCount: st.ideas_built_count || 0,
            genyMessagesCount: st.geny_messages_count || 0,
          }
        : null,
    };
  });

  const events: ToolAnalyticsEvent[] = [];

  for (const ev of toolEvents) {
    if (!ev.user_id || !VALID_TOOL_KEYS.has(ev.tool_key)) continue;
    events.push({
      userId: ev.user_id,
      toolKey: ev.tool_key,
      eventType: ev.event_type === 'action' ? 'action' : 'visit',
      createdAt: ev.created_at,
    });
  }

  for (const ai of aiLogs) {
    if (!ai.user_id) continue;
    events.push({
      userId: ai.user_id,
      toolKey: 'geny',
      eventType: 'action',
      createdAt: ai.created_at,
    });
  }

  for (const r of retoEntries) {
    if (!r.user_id) continue;
    events.push({
      userId: r.user_id,
      toolKey: 'reto21',
      eventType: 'action',
      createdAt: r.created_at,
    });
  }

  for (const ue of userEvents) {
    if (!ue.user_id) continue;
    if (EXCLUDED_USER_EVENTS.has(ue.event_name)) continue;
    if (!ue.module || !VALID_TOOL_KEYS.has(ue.module)) continue;
    events.push({
      userId: ue.user_id,
      toolKey: ue.module,
      eventType: 'action',
      createdAt: ue.created_at,
    });
  }

  return <AdminToolUsageClient users={users} events={events} />;
}
