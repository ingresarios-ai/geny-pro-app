import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { provisionOrUpdateMember } from '@/lib/provisioning';
import { PLAN_NAMES, resolvePlanTier } from '@/lib/membership';
import { resolvePublicAppUrl } from '@/lib/app-url';
import {
  MAX_WEBHOOK_BYTES,
  shouldLogWebhookAuthFailure,
  summarizeRejectedPayload,
} from '@/lib/webhook-guard';
import type { Json } from '@/lib/database.types';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeGhlTag(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactGhlTag(value: string): string {
  return normalizeGhlTag(value).replace(/\s+/g, '');
}

function tagsMatch(candidate: string, target: string): boolean {
  const normTarget = normalizeGhlTag(target);
  if (!normTarget) return false;
  const normCand = normalizeGhlTag(candidate);
  if (normCand === normTarget) return true;
  return compactGhlTag(candidate) === compactGhlTag(target);
}

function resolveGhlStartsAt(
  customData: Record<string, unknown>,
  body: Record<string, unknown>
): string | null {
  const isoCandidate = firstNonEmptyString(
    customData.starts_at,
    customData.startsAt,
    customData.fecha_alta,
    body.starts_at,
    body.startsAt,
    body.fecha_alta
  );
  if (isoCandidate) {
    const ms = Date.parse(isoCandidate);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toISOString();
    }
  }
  return null;
}

function resolveGhlExpiresAt(
  customData: Record<string, unknown>,
  body: Record<string, unknown>
): string | null {
  const isoCandidate = firstNonEmptyString(
    customData.expires_at,
    customData.expiresAt,
    body.expires_at,
    body.expiresAt
  );
  if (isoCandidate) {
    const ms = Date.parse(isoCandidate);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toISOString();
    }
  }

  for (const rawDays of [customData.dias, customData.days, body.dias, body.days]) {
    if (rawDays === undefined || rawDays === null || rawDays === '') continue;
    const days = typeof rawDays === 'number' ? rawDays : Number(String(rawDays).trim());
    if (Number.isFinite(days) && days >= 1 && days <= 3650) {
      return new Date(Date.now() + days * 86_400_000).toISOString();
    }
  }

  return null;
}

function splitTagList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .flatMap((item) => (typeof item === 'string' ? item.split(',') : []))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function firstNonEmptyString(...candidates: unknown[]): string {
  for (const cand of candidates) {
    if (typeof cand === 'string' && cand.trim()) {
      return cand.trim();
    }
  }
  return '';
}

function sanitizePayloadForLog(body: Record<string, unknown>): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...body };
  if ('secret' in clone) clone.secret = '[REDACTED]';
  if (clone.customData && typeof clone.customData === 'object' && !Array.isArray(clone.customData)) {
    const cd = { ...(clone.customData as Record<string, unknown>) };
    if ('secret' in cd) cd.secret = '[REDACTED]';
    clone.customData = cd;
  }
  return clone;
}

export async function handleGhlInboundWebhook(
  request: Request,
  forcedTier?: 'pro' | 'core'
): Promise<NextResponse> {
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY no está configurada en el servidor' },
      { status: 503 }
    );
  }

  const rawText = await request.text();
  const rawBytes = Buffer.byteLength(rawText, 'utf8');
  if (rawBytes > MAX_WEBHOOK_BYTES) {
    return NextResponse.json(
      { error: 'Payload demasiado grande (máx. 256 KB)' },
      { status: 413 }
    );
  }
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  let body: Record<string, unknown> = {};

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(rawText);
    for (const [k, v] of params.entries()) {
      body[k] = v;
    }
  } else {
    try {
      const parsed = JSON.parse(rawText || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      } else {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }
  }

  const { data: settings } = await admin
    .from('app_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (settings && settings.ghl_inbound_enabled === false) {
    return NextResponse.json({ ok: true, ignored: 'ghl_inbound_disabled' });
  }

  const customData = (
    body.customData && typeof body.customData === 'object' && !Array.isArray(body.customData)
      ? body.customData
      : {}
  ) as Record<string, unknown>;
  const contact = (
    body.contact && typeof body.contact === 'object' && !Array.isArray(body.contact)
      ? body.contact
      : {}
  ) as Record<string, unknown>;

  const safePayload = sanitizePayloadForLog(body);

  const expectedSecret = (
    settings?.ghl_inbound_secret ||
    process.env.GHL_INBOUND_SECRET ||
    ''
  ).trim();

  const parsedReqUrl = new URL(request.url);
  const urlSecret = (parsedReqUrl.searchParams.get('secret') || '').trim();
  const authHeader = (request.headers.get('authorization') || '').trim();
  const bearerSecret = /^bearer\s+/i.test(authHeader)
    ? authHeader.replace(/^bearer\s+/i, '').trim()
    : '';
  const receivedSecret = (
    request.headers.get('x-ghl-secret') ||
    bearerSecret ||
    urlSecret ||
    firstNonEmptyString(body.secret, customData.secret)
  ).trim();

  if (!expectedSecret || !receivedSecret || !safeEqual(receivedSecret, expectedSecret)) {
    if (shouldLogWebhookAuthFailure(request)) {
      await admin.from('webhook_logs').insert({
        direction: 'inbound',
        provider: 'ghl',
        event_type: 'auth_failed',
        status: 'failed',
        http_status: 401,
        payload: summarizeRejectedPayload(safePayload, rawBytes) as Json,
        error_message: expectedSecret
          ? 'Secreto GHL inválido'
          : 'GHL Inbound Secret no configurado en Admin',
      });
    }
    return NextResponse.json({ error: 'Secreto GHL no válido' }, { status: 401 });
  }

  const queryPlanNorm = normalizeGhlTag(parsedReqUrl.searchParams.get('plan') || '');
  const resolvedForcedTier: 'pro' | 'core' | null =
    forcedTier ||
    (queryPlanNorm === 'pro' || queryPlanNorm === 'geny lab pro'
      ? 'pro'
      : queryPlanNorm === 'core' || queryPlanNorm === 'geny lab core'
        ? 'core'
        : null);

  const externalEventId =
    firstNonEmptyString(
      request.headers.get('x-ghl-event-id'),
      request.headers.get('webhook-id'),
      request.headers.get('x-request-id'),
      body.event_id,
      body.eventId,
      customData.event_id,
      customData.eventId
    ) || null;

  if (externalEventId) {
    const { data: dupById } = await admin
      .from('webhook_logs')
      .select('id')
      .eq('direction', 'inbound')
      .eq('provider', 'ghl')
      .eq('external_event_id', externalEventId)
      .eq('status', 'processed')
      .maybeSingle();
    if (dupById) {
      return NextResponse.json({ ok: true, idempotent: true });
    }
  }

  const email = firstNonEmptyString(
    customData.email,
    customData.correo,
    body.email,
    body.correo,
    contact.email
  ).toLowerCase();

  const firstLast = [
    firstNonEmptyString(
      customData.first_name,
      customData.firstName,
      body.first_name,
      body.firstName,
      contact.first_name,
      contact.firstName
    ),
    firstNonEmptyString(
      customData.last_name,
      customData.lastName,
      body.last_name,
      body.lastName,
      contact.last_name,
      contact.lastName
    ),
  ]
    .filter(Boolean)
    .join(' ');

  const fullName = firstNonEmptyString(
    customData.nombre,
    customData.full_name,
    customData.fullName,
    customData.name,
    body.full_name,
    body.fullName,
    body.nombre,
    body.name,
    contact.full_name,
    contact.fullName,
    contact.name,
    firstLast
  );

  const phone = firstNonEmptyString(
    customData.telefono,
    customData.phone,
    customData.whatsapp,
    body.phone,
    body.telefono,
    body.whatsapp,
    contact.phone
  );

  const country = firstNonEmptyString(
    customData.country,
    customData.pais,
    body.country,
    body.pais,
    contact.country
  );

  const externalCustomerId =
    firstNonEmptyString(
      body.contact_id,
      body.contactId,
      contact.id,
      contact.contact_id,
      contact.contactId,
      customData.contact_id,
      customData.contactId
    ) || null;

  if (!email || !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) {
    await admin.from('webhook_logs').insert({
      direction: 'inbound',
      provider: 'ghl',
      event_type: 'missing_email',
      status: 'ignored',
      http_status: 200,
      payload: safePayload as Json,
      error_message: 'Webhook GHL sin correo válido',
    });
    return NextResponse.json({ ok: true, ignored: 'missing_email' });
  }

  let planName: string | null = null;
  let eventType = '';
  let activationNote = '';

  if (resolvedForcedTier) {
    planName = resolvedForcedTier === 'pro' ? PLAN_NAMES.pro : PLAN_NAMES.core;
    eventType = `endpoint:${resolvedForcedTier}`;
    activationNote = `Activado vía Webhook GHL (${planName})`;
  } else {
    const proTagRaw = (settings?.ghl_tag_pro || 'activa genylab pro').trim();
    const coreTagRaw = (settings?.ghl_tag_core || 'activa genylab core').trim();

    const explicitTriggerRaw = firstNonEmptyString(
      customData.tag,
      body.tag,
      customData.plan,
      body.plan
    );

    const rawTagList = Array.from(
      new Set([
        ...splitTagList(customData.tags),
        ...splitTagList(body.tags),
        ...splitTagList(contact.tags),
      ])
    );

    let matchedTag = '';

    // 1. Explicit trigger tag or plan field takes top priority (Pro wins if both could match)
    if (explicitTriggerRaw) {
      if (
        tagsMatch(explicitTriggerRaw, proTagRaw) ||
        tagsMatch(explicitTriggerRaw, 'pro') ||
        tagsMatch(explicitTriggerRaw, 'geny lab pro')
      ) {
        planName = PLAN_NAMES.pro;
        matchedTag = explicitTriggerRaw;
      } else if (
        tagsMatch(explicitTriggerRaw, coreTagRaw) ||
        tagsMatch(explicitTriggerRaw, 'core') ||
        tagsMatch(explicitTriggerRaw, 'geny lab core')
      ) {
        planName = PLAN_NAMES.core;
        matchedTag = explicitTriggerRaw;
      }
    }

    // 2. Otherwise inspect the contact's full tags array/string (Pro wins if both tags are present)
    if (!planName) {
      const proIdx = rawTagList.findIndex(
        (t) => tagsMatch(t, proTagRaw) || tagsMatch(t, 'geny lab pro')
      );
      if (proIdx !== -1) {
        planName = PLAN_NAMES.pro;
        matchedTag = rawTagList[proIdx];
      } else {
        const coreIdx = rawTagList.findIndex(
          (t) => tagsMatch(t, coreTagRaw) || tagsMatch(t, 'geny lab core')
        );
        if (coreIdx !== -1) {
          planName = PLAN_NAMES.core;
          matchedTag = rawTagList[coreIdx];
        }
      }
    }

    if (!planName) {
      const receivedTags = explicitTriggerRaw
        ? [explicitTriggerRaw, ...rawTagList]
        : rawTagList;
      await admin.from('webhook_logs').insert({
        direction: 'inbound',
        provider: 'ghl',
        event_type: 'tag_not_matched',
        email,
        external_event_id: externalEventId,
        status: 'ignored',
        http_status: 200,
        payload: safePayload as Json,
        error_message: `Ningún tag coincide con "${proTagRaw}" ni "${coreTagRaw}"`,
      });
      return NextResponse.json({
        ok: true,
        ignored: 'tag_not_matched',
        receivedTags,
      });
    }

    eventType = `tag:${matchedTag}`;
    activationNote = `Activado vía GHL (tag: ${matchedTag})`;
  }

  if (!externalEventId) {
    const sixtySecondsAgo = new Date(Date.now() - 60_000).toISOString();
    const { data: recentDup } = await admin
      .from('webhook_logs')
      .select('id')
      .eq('direction', 'inbound')
      .eq('provider', 'ghl')
      .eq('email', email)
      .eq('event_type', eventType)
      .eq('status', 'processed')
      .gte('created_at', sixtySecondsAgo)
      .limit(1)
      .maybeSingle();
    if (recentDup) {
      return NextResponse.json({ ok: true, idempotent: true });
    }
  }

  const tier = resolvePlanTier(planName);
  const mode = resolvedForcedTier ? 'dedicated_endpoint' : 'tag_match';
  const startsAt = resolveGhlStartsAt(customData, body);
  const expiresAt = resolveGhlExpiresAt(customData, body);

  const res = await provisionOrUpdateMember(admin, admin, settings, {
    email,
    fullName,
    phone,
    country,
    status: 'active',
    source: 'ghl',
    planName,
    externalCustomerId,
    startsAt: startsAt ?? undefined,
    expiresAt: expiresAt ?? undefined,
    sendInviteEmail: true,
    skipOutboundGhl: true,
    eventName: tier === 'pro' ? 'activacion_ghl_pro' : 'activacion_ghl_core',
    notes: activationNote,
    appUrl: resolvePublicAppUrl(parsedReqUrl.origin),
  });

  if (res.error) {
    await admin.from('webhook_logs').insert({
      direction: 'inbound',
      provider: 'ghl',
      event_type: eventType,
      email,
      user_id: res.userId,
      external_event_id: externalEventId,
      status: 'failed',
      http_status: 500,
      payload: safePayload as Json,
      error_message: res.error,
      response_body: JSON.stringify({
        mode,
        planName,
        tier,
        warnings: res.warnings,
      }),
    });

    return NextResponse.json(
      {
        ok: false,
        mode,
        error: res.error,
        warnings: res.warnings,
      },
      { status: 500 }
    );
  }

  await admin.from('webhook_logs').insert({
    direction: 'inbound',
    provider: 'ghl',
    event_type: eventType,
    email,
    user_id: res.userId,
    external_event_id: externalEventId,
    status: 'processed',
    http_status: 200,
    payload: safePayload as Json,
    error_message: res.warnings.length ? res.warnings.join(' | ') : null,
    response_body: JSON.stringify({
      mode,
      planName,
      tier,
      userId: res.userId,
      startsAt: res.startsAt,
      expiresAt: res.expiresAt,
      createdAuthUser: res.createdAuthUser,
      invitedByEmail: res.invitedByEmail,
      warnings: res.warnings,
    }),
  });

  return NextResponse.json({
    ok: true,
    mode,
    planName,
    tier,
    email: res.email,
    userId: res.userId,
    startsAt: res.startsAt,
    expiresAt: res.expiresAt,
    createdAuthUser: res.createdAuthUser,
    invitedByEmail: res.invitedByEmail,
    warnings: res.warnings,
  });
}
