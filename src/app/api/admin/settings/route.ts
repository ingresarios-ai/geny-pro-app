import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isSafePublicHttpsUrl } from '@/lib/app-url';
import type { Database } from '@/lib/database.types';

const URL_FIELD_LABELS = [
  ['ghl_webhook_url', 'URL del Webhook de GHL'],
  ['renewal_url_hotmart', 'URL Checkout / Renovación Hotmart'],
  ['renewal_url_whop', 'URL Checkout / Renovación Whop'],
  ['support_whatsapp_url', 'URL WhatsApp de Soporte'],
  ['privacy_url', 'URL Política de Privacidad'],
  ['genychart_drive_api_url', 'URL Drive API de GenyChart'],
] as const;

export async function PUT(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile || profile.role !== 'admin') {
    return NextResponse.json(
      { error: 'Solo Administradores pueden modificar integraciones' },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  for (const [key, label] of URL_FIELD_LABELS) {
    if (key in body) {
      const val = String(body[key] ?? '').trim();
      if (val !== '' && !isSafePublicHttpsUrl(val)) {
        return NextResponse.json(
          {
            error: `${label} debe ser una URL pública https:// válida (no se permiten http://, localhost ni IPs privadas).`,
          },
          { status: 400 }
        );
      }
    }
  }

  const patch: Database['public']['Tables']['app_settings']['Update'] = {};

  if ('ghl_enabled' in body) patch.ghl_enabled = Boolean(body.ghl_enabled);
  if ('ghl_webhook_url' in body) patch.ghl_webhook_url = String(body.ghl_webhook_url ?? '').trim();
  if ('ghl_send_milestones' in body) {
    patch.ghl_send_milestones = body.ghl_send_milestones !== false;
  }
  if ('ghl_send_membership_events' in body) {
    patch.ghl_send_membership_events = body.ghl_send_membership_events !== false;
  }
  if ('ghl_inbound_enabled' in body) {
    patch.ghl_inbound_enabled = body.ghl_inbound_enabled !== false;
  }
  if ('ghl_tag_pro' in body) {
    patch.ghl_tag_pro =
      String(body.ghl_tag_pro ?? '').trim().slice(0, 120) || 'activa genylab pro';
  }
  if ('ghl_tag_core' in body) {
    patch.ghl_tag_core =
      String(body.ghl_tag_core ?? '').trim().slice(0, 120) || 'activa genylab core';
  }
  if ('hotmart_enabled' in body) patch.hotmart_enabled = body.hotmart_enabled !== false;
  if ('whop_enabled' in body) patch.whop_enabled = body.whop_enabled !== false;
  if ('renewal_url_hotmart' in body) {
    patch.renewal_url_hotmart = String(body.renewal_url_hotmart ?? '').trim();
  }
  if ('renewal_url_whop' in body) {
    patch.renewal_url_whop = String(body.renewal_url_whop ?? '').trim();
  }
  if ('support_whatsapp_url' in body) {
    patch.support_whatsapp_url = String(body.support_whatsapp_url ?? '').trim();
  }
  if ('privacy_url' in body) patch.privacy_url = String(body.privacy_url ?? '').trim();
  if ('grace_days' in body) {
    patch.grace_days = Math.max(0, Math.min(30, Number(body.grace_days ?? 3) || 0));
  }
  if ('default_ai_daily_limit' in body) {
    patch.default_ai_daily_limit = Math.max(
      0,
      Math.min(1000, Number(body.default_ai_daily_limit ?? 40) || 40)
    );
  }
  if ('ai_model' in body) {
    patch.ai_model = String(body.ai_model || 'claude-haiku-4-5').trim() || 'claude-haiku-4-5';
  }
  if ('genychart_drive_api_url' in body) {
    patch.genychart_drive_api_url = String(body.genychart_drive_api_url ?? '').trim();
  }

  const nextHottok = String(body.hotmart_hottok ?? '').trim();
  if (body.clear_hotmart_hottok === true) {
    patch.hotmart_hottok = '';
  } else if (nextHottok !== '') {
    patch.hotmart_hottok = nextHottok;
  }

  const nextWhopSecret = String(body.whop_webhook_secret ?? '').trim();
  if (body.clear_whop_secret === true) {
    patch.whop_webhook_secret = '';
  } else if (nextWhopSecret !== '') {
    patch.whop_webhook_secret = nextWhopSecret;
  }

  const nextGemini = String(body.gemini_api_key ?? '').trim();
  if (body.clear_gemini_api_key === true) {
    patch.gemini_api_key = '';
  } else if (nextGemini !== '') {
    patch.gemini_api_key = nextGemini;
  }

  const nextAnthropic = String(body.anthropic_api_key ?? '').trim();
  if (body.clear_anthropic_api_key === true) {
    patch.anthropic_api_key = '';
  } else if (nextAnthropic !== '') {
    patch.anthropic_api_key = nextAnthropic;
  }

  const nextFmp = String(body.fmp_api_key ?? '').trim();
  if (body.clear_fmp_api_key === true) {
    patch.fmp_api_key = '';
  } else if (nextFmp !== '') {
    patch.fmp_api_key = nextFmp;
  }

  const nextGcSecret = String(body.genychart_ingest_secret ?? '').trim();
  if (body.clear_genychart_ingest_secret === true) {
    patch.genychart_ingest_secret = '';
  } else if (nextGcSecret !== '') {
    patch.genychart_ingest_secret = nextGcSecret;
  }

  const nextGhlInboundSecret = String(body.ghl_inbound_secret ?? '').trim();
  if (body.clear_ghl_inbound_secret === true) {
    patch.ghl_inbound_secret = '';
  } else if (nextGhlInboundSecret !== '') {
    patch.ghl_inbound_secret = nextGhlInboundSecret;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: true });
  }

  const { error } = await supabase.from('app_settings').update(patch).eq('id', 1);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
