import { createClient } from '@/lib/supabase/server';
import { getServerViewer } from '@/lib/auth-server';
import { STATE_SUMMARY_COLS } from '@/lib/membership';
import { AdminUsersClient, type AdminUserRecord } from '@/components/AdminUsersClient';

export const dynamic = 'force-dynamic';

const VALID_FILTERS = ['active', 'past_due', 'risk', 'pending_claim', 'inactive'];

export default async function AdminAlumnosPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const sp = await searchParams;
  const initialFilter = sp.filter && VALID_FILTERS.includes(sp.filter) ? sp.filter : 'all';

  const supabase = await createClient();
  const [
    { profile: viewerProfile },
    { data: profiles },
    { data: memberships },
    { data: states },
    { data: pending },
    { data: plans },
  ] = await Promise.all([
    getServerViewer(),
    supabase
      .from('profiles')
      .select('id, email, full_name, phone, country, role, stage, active_days_count, last_active_at, last_module, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('memberships')
      .select('user_id, status, source, plan_name, starts_at, expires_at, grace_until'),
    supabase.from('user_app_state').select(STATE_SUMMARY_COLS),
    supabase
      .from('pending_memberships')
      .select('id, email, full_name, phone, country, role, status, source, plan_name, starts_at, expires_at, grace_until, created_at')
      .is('claimed_by', null)
      .order('created_at', { ascending: false }),
    supabase
      .from('membership_plans')
      .select('id, slug, name, description')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ]);

  const memMap = new Map((memberships || []).map((m) => [m.user_id, m]));
  const stateMap = new Map((states || []).map((s) => [s.user_id, s]));

  const records: AdminUserRecord[] = (profiles || []).map((p) => {
    const m = memMap.get(p.id);
    const st = stateMap.get(p.id);
    return {
      id: p.id,
      pendingId: null,
      isPendingClaim: false,
      email: p.email,
      fullName: p.full_name,
      phone: p.phone,
      country: p.country,
      role: p.role,
      stage: p.stage,
      status: m?.status || 'inactive',
      source: m?.source || 'manual',
      planName: m?.plan_name || 'Geny Lab Pro',
      startsAt: m?.starts_at || p.created_at,
      expiresAt: m?.expires_at || null,
      graceUntil: m?.grace_until || null,
      activeDays: p.active_days_count || 0,
      lastActiveAt: p.last_active_at || null,
      lastModule: p.last_module || 'inicio',
      createdAt: p.created_at,
      isDemo: st ? st.is_demo : true,
      generalScore: st?.general_score || 0,
      retoDays: st?.reto21_closed_days || 0,
      tradesCount: st?.trades_count || 0,
      totalPnl: Number(st?.total_pnl || 0),
      winRate: Number(st?.win_rate || 0),
    };
  });

  const existingEmails = new Set(records.map((r) => r.email.toLowerCase()));
  for (const pm of pending || []) {
    if (existingEmails.has(pm.email.toLowerCase())) continue;
    records.push({
      id: `pending-${pm.id}`,
      pendingId: pm.id,
      isPendingClaim: true,
      email: pm.email,
      fullName: pm.full_name || pm.email.split('@')[0],
      phone: pm.phone || '',
      country: pm.country || '',
      role: pm.role,
      stage: 'Pendiente 1er ingreso',
      status: pm.status,
      source: pm.source,
      planName: pm.plan_name,
      startsAt: pm.starts_at || pm.created_at,
      expiresAt: pm.expires_at,
      graceUntil: pm.grace_until,
      activeDays: 0,
      lastActiveAt: null,
      lastModule: '—',
      createdAt: pm.created_at,
      isDemo: true,
      generalScore: 0,
      retoDays: 0,
      tradesCount: 0,
      totalPnl: 0,
      winRate: 0,
    });
  }

  return (
    <AdminUsersClient
      initialRecords={records}
      isAdmin={viewerProfile?.role === 'admin'}
      initialStatusFilter={initialFilter}
      plans={plans || []}
    />
  );
}

