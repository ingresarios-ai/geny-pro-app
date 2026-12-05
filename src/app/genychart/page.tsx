import { redirect } from 'next/navigation';
import { evaluateMembershipAccess } from '@/lib/membership';
import { createClient } from '@/lib/supabase/server';
import { GenyChartClient } from '@/components/GenyChartClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'GenyChart · Geny Lab by INGRESARIOS',
  description: 'Terminal cuantitativa de Futuros con ReditumSniper, GenyTrend, POCs y Market Replay.',
};

export default async function GenyChartPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/genychart');
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase.from('profiles').select('full_name, email, role').eq('id', user.id).maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed) {
    redirect('/renovar');
  }

  const fullName = profile?.full_name || user.email?.split('@')[0] || 'Trader';
  const firstName = fullName.trim().split(/\s+/)[0].slice(0, 30) || 'Trader';
  const role = profile?.role || 'student';
  const isAdmin = role === 'admin';

  return <GenyChartClient firstName={firstName} role={role} isAdmin={isAdmin} />;
}
