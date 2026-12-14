import { redirect } from 'next/navigation';
import { evaluateMembershipAccess } from '@/lib/membership';
import { createClient } from '@/lib/supabase/server';
import { ExpiringSoonBanner } from '@/components/ExpiringSoonBanner';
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

  const [{ data: profile }, { data: membership }, { data: portalLinks }] = await Promise.all([
    supabase.from('profiles').select('full_name, email, role').eq('id', user.id).maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('portal_links')
      .select('support_whatsapp_url, renewal_url_whop, renewal_url_hotmart')
      .eq('id', 1)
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
  if (!isAdmin) {
    redirect('/');
  }
  const renewLink = portalLinks?.renewal_url_whop || portalLinks?.renewal_url_hotmart || '';
  const showExpiringBanner =
    !access.isGracePeriod &&
    access.isExpiringSoon &&
    Boolean(access.expiresAt) &&
    access.daysUntilExpiry != null;

  return (
    <div className="gc-page-shell">
      {showExpiringBanner && access.expiresAt && access.daysUntilExpiry != null ? (
        <ExpiringSoonBanner
          compact
          expiresAt={access.expiresAt}
          daysUntilExpiry={access.daysUntilExpiry}
          planTier={access.tier}
          planLabel={access.planLabel}
          supportUrl={portalLinks?.support_whatsapp_url || ''}
          renewalUrl={renewLink}
        />
      ) : null}
      <GenyChartClient firstName={firstName} role={role} isAdmin={isAdmin} />
    </div>
  );
}
