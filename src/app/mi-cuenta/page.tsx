import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { resolvePlanForUser } from '@/lib/plans';
import { findCountryByIso2 } from '@/lib/countries';
import { AccountClient } from '@/components/AccountClient';
import './account.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Mi cuenta · Geny Lab by INGRESARIOS',
  description: 'Administra tu perfil, avatar, seudónimo, plan, vigencia y seguridad en Geny Lab.',
};

const SOURCE_LABELS: Record<string, string> = {
  hotmart: 'Hotmart',
  whop: 'Whop',
  ghl: 'GoHighLevel',
  manual: 'Alta manual / Equipo',
};

function safeHttpUrl(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  return '';
}

export default async function MiCuentaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/mi-cuenta');
  }

  const [
    { data: profile },
    { data: membership },
    { data: plans },
    { data: portalLinks },
    { data: appState },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'full_name, email, phone, country, role, stage, learning_path, ranking_alias, ranking_opt_in, avatar_id, active_days_count, daily_ai_limit_override, reto21_active_cycle, created_at'
      )
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until, starts_at')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('membership_plans')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('portal_links')
      .select('support_whatsapp_url, renewal_url_whop, renewal_url_hotmart')
      .eq('id', 1)
      .maybeSingle(),
    supabase
      .from('user_app_state')
      .select('reto21_closed_days, trades_count, general_score')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const role = profile?.role || 'student';
  const access = evaluateMembershipAccess(profile, membership);
  const resolvedPlan = resolvePlanForUser(plans || [], membership?.plan_name, role);
  const displayPlanName =
    role === 'admin' || role === 'mentor'
      ? access.planLabel
      : resolvedPlan.name || access.planLabel;
  const roleLabel =
    role === 'admin' ? 'Super Admin' : role === 'mentor' ? 'Mentor' : 'Alumno';
  const sourceKey = String(membership?.source || 'manual').toLowerCase();
  const sourceLabel = SOURCE_LABELS[sourceKey] || sourceKey;
  const aiDailyLimit =
    profile?.daily_ai_limit_override != null && profile.daily_ai_limit_override > 0
      ? profile.daily_ai_limit_override
      : resolvedPlan.aiDailyLimit;
  const supportWhatsappUrl = safeHttpUrl(portalLinks?.support_whatsapp_url);
  const renewUrl =
    safeHttpUrl(portalLinks?.renewal_url_whop) ||
    safeHttpUrl(portalLinks?.renewal_url_hotmart) ||
    supportWhatsappUrl;

  const reqHeaders = await headers();
  const rawGeoCountry = (
    reqHeaders.get('x-vercel-ip-country') ||
    reqHeaders.get('cf-ipcountry') ||
    ''
  )
    .trim()
    .toUpperCase();
  const detectedCountryIso2 = findCountryByIso2(rawGeoCountry)?.iso2 || null;

  const v3BootScript = `(function(){try{var id=${JSON.stringify(user.id)};var p=sessionStorage.getItem('genyUiSessionPick:'+id);if(p==='classic'||p==='guided'){document.documentElement.dataset.ui=p;delete document.documentElement.dataset.v3Theme;return;}document.documentElement.dataset.ui='v3';var t=localStorage.getItem('genyV3Theme:'+id)||localStorage.getItem('genyV3LastTheme');document.documentElement.dataset.v3Theme=(t==='dark'?'dark':'light');localStorage.setItem('genyUiMode:'+id,'v3');localStorage.setItem('genyUiLastMode','v3');localStorage.setItem('genyV3LastTheme',t==='dark'?'dark':'light');}catch(_){}})();`;

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: v3BootScript }} />
      <AccountClient
        userId={user.id}
        email={profile?.email || user.email || ''}
        role={role}
        roleLabel={roleLabel}
        planName={displayPlanName}
        planTier={access.tier}
        status={access.status}
        statusLabel={access.statusLabel}
        allowed={access.allowed}
        isGracePeriod={access.isGracePeriod}
        graceEndsAt={access.graceEndsAt}
        isExpiringSoon={access.isExpiringSoon}
        expiresAt={access.expiresAt}
        daysUntilExpiry={access.daysUntilExpiry}
        startsAt={membership?.starts_at || null}
        createdAt={profile?.created_at || null}
        sourceLabel={sourceLabel}
        allowedTools={resolvedPlan.allowedTools}
        radarUniverses={resolvedPlan.radarUniverses}
        aiDailyLimit={aiDailyLimit}
        reto21MaxCycles={resolvedPlan.reto21MaxCycles}
        activeDaysCount={Number(profile?.active_days_count || 0)}
        retoDays={Number(appState?.reto21_closed_days || 0)}
        tradesCount={Number(appState?.trades_count || 0)}
        generalScore={
          appState?.general_score != null ? Number(appState.general_score) : null
        }
        supportWhatsappUrl={supportWhatsappUrl}
        renewUrl={renewUrl}
        detectedCountryIso2={detectedCountryIso2}
        initialProfile={{
          fullName: profile?.full_name || '',
          rankingAlias: profile?.ranking_alias || '',
          avatarId: profile?.avatar_id || 'estratega',
          phone: profile?.phone || '',
          country: profile?.country || '',
          rankingOptIn: profile?.ranking_opt_in ?? true,
          learningPath:
            profile?.learning_path === 'roadmap' || profile?.learning_path === 'advanced'
              ? profile.learning_path
              : null,
        }}
      />
    </>
  );
}
