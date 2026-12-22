import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { resolvePlanForUser } from '@/lib/plans';
import { ExpiringSoonBanner } from '@/components/ExpiringSoonBanner';
import { Reto21Client } from '@/components/reto21/Reto21Client';
import { V3RetoShell } from '@/components/V3RetoShell';
import './reto21.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Reto 1K - 10K · Geny Lab by INGRESARIOS',
  description:
    'Bitácora de disciplina, análisis de rendimiento y Ranking oficial del Reto 1K - 10K.',
};

export default async function Reto21Page() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/reto21');
  }

  const [{ data: profile }, { data: membership }, { data: portalLinks }, { data: plans }, { data: appState }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('full_name, email, role, ranking_alias, avatar_id, reto21_active_cycle')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('memberships')
        .select('status, source, plan_name, expires_at, grace_until')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase.from('portal_links').select('*').eq('id', 1).maybeSingle(),
      supabase
        .from('membership_plans')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase.from('user_app_state').select('ui_mode:state->>uiMode').eq('user_id', user.id).maybeSingle(),
    ]);

  const rawUiMode = (appState as { ui_mode?: unknown } | null)?.ui_mode;
  const initialUiMode: 'classic' | 'guided' | 'v3' | undefined =
    profile?.role === 'admin'
      ? 'v3'
      : rawUiMode === 'classic' || rawUiMode === 'guided' || rawUiMode === 'v3'
        ? rawUiMode
        : undefined;

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed) {
    redirect('/renovar');
  }

  const resolvedPlan = resolvePlanForUser(plans || [], membership?.plan_name, profile?.role);
  const displayPlanLabel =
    profile?.role === 'admin' || profile?.role === 'mentor'
      ? access.planLabel
      : resolvedPlan.name || access.planLabel;

  const fullName = profile?.full_name || user.email?.split('@')[0] || 'Trader';
  const firstName = fullName.trim().split(/\s+/)[0].slice(0, 30) || 'Trader';
  const upgradeUrl =
    portalLinks?.support_whatsapp_url ||
    portalLinks?.renewal_url_whop ||
    portalLinks?.renewal_url_hotmart ||
    '';
  const renewLink = portalLinks?.renewal_url_whop || portalLinks?.renewal_url_hotmart || '';
  const showExpiringBanner =
    !access.isGracePeriod &&
    access.isExpiringSoon &&
    Boolean(access.expiresAt) &&
    access.daysUntilExpiry != null;

  const adminV3BootScript =
    profile?.role === 'admin'
      ? `(function(){try{var id=${JSON.stringify(user.id)};var p=sessionStorage.getItem('genyAdminUiPick:'+id);if(p==='classic'||p==='guided')return;document.documentElement.dataset.ui='v3';var t=localStorage.getItem('genyV3Theme:'+id)||localStorage.getItem('genyV3LastTheme');document.documentElement.dataset.v3Theme=(t==='dark'?'dark':'light');localStorage.setItem('genyUiMode:'+id,'v3');localStorage.setItem('genyUiLastMode','v3');localStorage.setItem('genyV3LastTheme',t==='dark'?'dark':'light');}catch(_){}})();`
      : null;

  return (
    <>
      {adminV3BootScript ? <script dangerouslySetInnerHTML={{ __html: adminV3BootScript }} /> : null}
      <V3RetoShell
      userId={user.id}
      firstName={firstName}
      email={profile?.email || user.email || ''}
      role={profile?.role || 'student'}
      planLabel={displayPlanLabel}
      planTier={access.tier}
      allowedTools={resolvedPlan.allowedTools}
      rankingAlias={profile?.ranking_alias || ''}
      avatarId={profile?.avatar_id || 'estratega'}
      initialUiMode={initialUiMode}
    >
      {showExpiringBanner && access.expiresAt && access.daysUntilExpiry != null ? (
        <div style={{ maxWidth: 1320, margin: '0 auto', padding: '16px 22px 0' }}>
          <ExpiringSoonBanner
            noTopMargin
            expiresAt={access.expiresAt}
            daysUntilExpiry={access.daysUntilExpiry}
            planTier={access.tier}
            planLabel={displayPlanLabel}
            supportUrl={portalLinks?.support_whatsapp_url || ''}
            renewalUrl={renewLink}
          />
        </div>
      ) : null}
      <Reto21Client
        userId={user.id}
        email={profile?.email || user.email || ''}
        firstName={firstName}
        role={profile?.role || 'student'}
        planTier={access.tier}
        planLabel={displayPlanLabel}
        initialActiveCycle={
          access.tier === 'core'
            ? 1
            : Math.max(1, Number(profile?.reto21_active_cycle || 1))
        }
        upgradeUrl={upgradeUrl}
      />
    </V3RetoShell>
    </>
  );
}
