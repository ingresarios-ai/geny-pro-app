import { Suspense } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient, hasServiceRole } from '@/lib/supabase/server';
import { IntegrationsClient, type IntegrationsTab } from '@/components/IntegrationsClient';
import { resolvePublicAppUrl } from '@/lib/app-url';

export const dynamic = 'force-dynamic';

const VALID_TABS: readonly IntegrationsTab[] = ['ghl', 'pasarelas', 'ia', 'genychart', 'logs'];

export default async function AdminIntegracionesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sp = await searchParams;
  const initialTab: IntegrationsTab = VALID_TABS.includes(sp.tab as IntegrationsTab)
    ? (sp.tab as IntegrationsTab)
    : 'ghl';
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: viewer } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user?.id || '')
    .maybeSingle();

  if (viewer?.role !== 'admin') {
    redirect('/admin');
  }

  const hdrs = await headers();
  const host = hdrs.get('x-forwarded-host') || hdrs.get('host') || 'localhost:3000';
  const proto = hdrs.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
  const detectedOrigin = resolvePublicAppUrl(`${proto}://${host}`);

  const [{ data: settings }, { data: logs }, { data: gcSync }, { data: gcDays }] = await Promise.all([
    supabase.from('app_settings').select('*').eq('id', 1).maybeSingle(),
    supabase
      .from('webhook_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(80),
    supabase.from('genychart_sync_state').select('*').eq('id', 1).maybeSingle(),
    supabase
      .from('genychart_days')
      .select('instrument, trade_date, bar_count')
      .order('trade_date', { ascending: false })
      .limit(2000),
  ]);

  const secretFlags = {
    hasHotmartHottok: Boolean(settings?.hotmart_hottok),
    hasWhopSecret: Boolean(settings?.whop_webhook_secret),
    hasGeminiApiKey: Boolean(settings?.gemini_api_key?.trim()),
    hasAnthropicApiKey: Boolean(settings?.anthropic_api_key?.trim()),
    hasFmpApiKey: Boolean(settings?.fmp_api_key?.trim()),
    hasGenychartIngestSecret: Boolean(settings?.genychart_ingest_secret?.trim()),
    hasGhlInboundSecret: Boolean(settings?.ghl_inbound_secret?.trim()),
  };

  const maskedSettings = settings
    ? {
        ...settings,
        hotmart_hottok: '',
        whop_webhook_secret: '',
        gemini_api_key: '',
        anthropic_api_key: '',
        fmp_api_key: '',
        genychart_ingest_secret: '',
        ghl_inbound_secret: '',
      }
    : null;

  const envStatus = {
    supabaseServiceRole: hasServiceRole(),
    geminiApiKey: Boolean((process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()),
    anthropicApiKey: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    fmpApiKey: Boolean(process.env.FMP_API_KEY?.trim()),
    genychartIngestSecret: Boolean(process.env.GENYCHART_INGEST_SECRET?.trim()),
    ghlInboundSecret: Boolean(process.env.GHL_INBOUND_SECRET?.trim()),
  };

  const gcInstruments = Array.from(new Set((gcDays || []).map((d) => d.instrument))).sort();
  const gcDates = Array.from(new Set((gcDays || []).map((d) => d.trade_date))).sort();
  const gcTotalBars = (gcDays || []).reduce((acc, d) => acc + (d.bar_count || 0), 0);

  return (
    <Suspense fallback={null}>
      <IntegrationsClient
        isAdmin={true}
        initialTab={initialTab}
        appOrigin={detectedOrigin}
        initialSettings={maskedSettings}
        secretFlags={secretFlags}
        initialLogs={logs || []}
        envStatus={envStatus}
        genychartStatus={{
          sync: gcSync || null,
          instruments: gcInstruments,
          datesCount: gcDates.length,
          latestDate: gcDates[gcDates.length - 1] || null,
          totalBars: gcTotalBars,
        }}
      />
    </Suspense>
  );
}

