import { redirect } from 'next/navigation';
import { preload } from 'react-dom';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { resolvePlanForUser } from '@/lib/plans';
import { GENY_ENGINE_SRC } from '@/lib/engine-version';
import { GenyProApp } from '@/components/GenyProApp';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [
    { data: profile },
    { data: membership },
    { data: appState },
    { data: portalLinks },
    { data: plans },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, email, role, learning_path, ranking_alias, avatar_id')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase.from('user_app_state').select('state, reto21_closed_days').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('portal_links')
      .select('support_whatsapp_url, renewal_url_whop, renewal_url_hotmart')
      .eq('id', 1)
      .maybeSingle(),
    supabase.from('membership_plans').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed) {
    redirect('/renovar');
  }

  preload(GENY_ENGINE_SRC, { as: 'script' });

  const resolvedPlan = resolvePlanForUser(plans || [], membership?.plan_name, profile?.role);
  const displayPlanLabel =
    profile?.role === 'admin' || profile?.role === 'mentor'
      ? access.planLabel
      : resolvedPlan.name || access.planLabel;
  const fullName = profile?.full_name || user.email?.split('@')[0] || 'Trader';
  const firstName = fullName.trim().split(/\s+/)[0].slice(0, 30) || 'Trader';
  const membershipLabel =
    profile?.role === 'admin'
      ? 'Super Admin'
      : profile?.role === 'mentor'
        ? 'Mentor'
        : `${displayPlanLabel} · ${access.statusLabel}`;
  const upgradeUrl =
    portalLinks?.support_whatsapp_url ||
    portalLinks?.renewal_url_whop ||
    portalLinks?.renewal_url_hotmart ||
    '';

  const initialState =
    appState?.state &&
    typeof appState.state === 'object' &&
    !Array.isArray(appState.state) &&
    Object.keys(appState.state).length > 0
      ? (appState.state as Record<string, unknown>)
      : null;

  const learningPath =
    profile?.learning_path === 'roadmap' || profile?.learning_path === 'advanced'
      ? profile.learning_path
      : null;

  const adminV3BootScript =
    profile?.role === 'admin'
      ? `(function(){try{var id=${JSON.stringify(user.id)};var p=sessionStorage.getItem('genyAdminUiPick:'+id);if(p==='classic'||p==='guided')return;document.documentElement.dataset.ui='v3';var t=localStorage.getItem('genyV3Theme:'+id)||localStorage.getItem('genyV3LastTheme');document.documentElement.dataset.v3Theme=(t==='dark'?'dark':'light');localStorage.setItem('genyUiMode:'+id,'v3');localStorage.setItem('genyUiLastMode','v3');localStorage.setItem('genyV3LastTheme',t==='dark'?'dark':'light');}catch(_){}})();`
      : null;

  return (
    <>
      {adminV3BootScript ? <script dangerouslySetInnerHTML={{ __html: adminV3BootScript }} /> : null}
      <GenyProApp
        userId={user.id}
        email={profile?.email || user.email || ''}
        firstName={firstName}
        role={profile?.role || 'student'}
        membershipLabel={membershipLabel}
        planTier={access.tier}
        planLabel={displayPlanLabel}
        planSlug={resolvedPlan.slug}
        allowedTools={resolvedPlan.allowedTools}
        allowedRadarUniverses={resolvedPlan.radarUniverses}
        learningPath={learningPath}
        rankingAlias={profile?.ranking_alias || ''}
        avatarId={profile?.avatar_id || 'estratega'}
        upgradeUrl={upgradeUrl}
        retoDays={Number(appState?.reto21_closed_days || 0)}
        isGracePeriod={access.isGracePeriod}
        graceEndsAt={access.graceEndsAt}
        isExpiringSoon={access.isExpiringSoon}
        expiresAt={access.expiresAt}
        daysUntilExpiry={access.daysUntilExpiry}
        supportWhatsappUrl={portalLinks?.support_whatsapp_url || ''}
        renewalUrlWhop={portalLinks?.renewal_url_whop || ''}
        renewalUrlHotmart={portalLinks?.renewal_url_hotmart || ''}
        initialState={initialState}
      />
    </>
  );
}
