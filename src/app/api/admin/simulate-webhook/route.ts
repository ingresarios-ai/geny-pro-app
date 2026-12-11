import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { provisionOrUpdateMember } from '@/lib/provisioning';
import { PLAN_NAMES, resolvePlanTier } from '@/lib/membership';
import { resolvePublicAppUrl } from '@/lib/app-url';
import type { Json } from '@/lib/database.types';

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const { data: adminProfile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (!adminProfile || adminProfile.role !== 'admin') {
    return NextResponse.json({ error: 'Solo Administradores' }, { status: 403 });
  }

  let body: {
    provider?: 'hotmart' | 'whop' | 'ghl';
    scenario?: 'approve' | 'overdue' | 'cancel' | 'refund';
    email?: string;
    fullName?: string;
    planName?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const provider: 'hotmart' | 'whop' | 'ghl' =
    body.provider === 'whop' ? 'whop' : body.provider === 'ghl' ? 'ghl' : 'hotmart';
  const scenario = body.scenario || 'approve';
  const email = String(body.email || '')
    .trim()
    .toLowerCase();

  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json({ error: 'Ingresa un correo válido para la simulación' }, { status: 400 });
  }

  const adminClient = createAdminClient();
  const db = adminClient || supabase;
  const { data: settings } = await db.from('app_settings').select('*').eq('id', 1).maybeSingle();
  const graceDays = settings?.grace_days ?? 3;

  const statusMap = {
    approve: 'active' as const,
    overdue: 'past_due' as const,
    cancel: 'canceled' as const,
    refund: 'refunded' as const,
  };

  const planName = body.planName?.trim() || PLAN_NAMES.pro;
  const tier = resolvePlanTier(planName);
  const ghlTag =
    tier === 'pro'
      ? settings?.ghl_tag_pro || 'activa genylab pro'
      : settings?.ghl_tag_core || 'activa genylab core';

  const eventLabelMap = {
    hotmart: {
      approve: 'PURCHASE_APPROVED (Simulado)',
      overdue: 'PURCHASE_OVERDUE (Simulado)',
      cancel: 'SUBSCRIPTION_CANCELLATION (Simulado)',
      refund: 'PURCHASE_REFUNDED (Simulado)',
    },
    whop: {
      approve: 'membership.went_valid (Simulado)',
      overdue: 'payment.failed (Simulado)',
      cancel: 'membership.went_invalid (Simulado)',
      refund: 'payment.refunded (Simulado)',
    },
    ghl: {
      approve: `tag:${ghlTag} (Simulado)`,
      overdue: 'ghl:overdue (Simulado)',
      cancel: 'ghl:cancel (Simulado)',
      refund: 'ghl:refund (Simulado)',
    },
  };

  const internalEventMap = {
    approve: 'compra_aprobada',
    overdue: 'pago_atrasado',
    cancel: 'membresia_cancelada',
    refund: 'membresia_reembolsada',
  };

  const status = statusMap[scenario];
  const graceUntil =
    scenario === 'overdue'
      ? new Date(Date.now() + graceDays * 86400000).toISOString()
      : null;

  const isGhl = provider === 'ghl';

  const res = await provisionOrUpdateMember(db, adminClient, settings, {
    email,
    fullName: body.fullName || 'Alumno Prueba',
    status,
    source: provider,
    planName,
    graceUntil,
    sendInviteEmail: false,
    skipOutboundGhl: isGhl,
    eventName:
      isGhl && scenario === 'approve'
        ? tier === 'pro'
          ? 'activacion_ghl_pro'
          : 'activacion_ghl_core'
        : internalEventMap[scenario],
    notes: isGhl
      ? scenario === 'approve'
        ? `Activado vía GHL simulado (tag: ${ghlTag})`
        : 'Simulación GHL'
      : undefined,
    updatedByUserId: user.id,
    appUrl: resolvePublicAppUrl(new URL(request.url).origin),
  });

  if (res.error) {
    await db.from('webhook_logs').insert({
      direction: 'inbound',
      provider,
      event_type: eventLabelMap[provider][scenario],
      email,
      user_id: res.userId,
      status: 'failed',
      http_status: 500,
      payload: {
        simulado_por_admin: true,
        scenario,
        planName,
        ...(isGhl ? { tag: ghlTag } : {}),
        email,
        fullName: body.fullName || 'Alumno Prueba',
      } as Json,
      error_message: res.error,
      response_body: JSON.stringify({ status, userId: res.userId, warnings: res.warnings }),
    });

    return NextResponse.json({ error: res.error, warnings: res.warnings }, { status: 500 });
  }

  await db.from('webhook_logs').insert({
    direction: 'inbound',
    provider,
    event_type: eventLabelMap[provider][scenario],
    email,
    user_id: res.userId,
    status: 'processed',
    http_status: 200,
    payload: {
      simulado_por_admin: true,
      scenario,
      planName,
      ...(isGhl ? { tag: ghlTag } : {}),
      email,
      fullName: body.fullName || 'Alumno Prueba',
    } as Json,
    error_message: res.warnings.length ? res.warnings.join(' | ') : null,
    response_body: JSON.stringify({ status, userId: res.userId, warnings: res.warnings }),
  });

  return NextResponse.json({
    ok: true,
    status,
    userId: res.userId,
    createdAuthUser: res.createdAuthUser,
    serviceRoleActive: Boolean(adminClient),
    warnings: res.warnings,
  });
}

