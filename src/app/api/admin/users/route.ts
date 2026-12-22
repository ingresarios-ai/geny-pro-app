import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { provisionOrUpdateMember } from '@/lib/provisioning';
import { resolvePublicAppUrl } from '@/lib/app-url';
import {
  normalizePhoneNumber,
  resolveCountry,
  splitNormalizedPhone,
} from '@/lib/countries';
import type { Database } from '@/lib/database.types';

function normalizeAdminCountry(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  return resolveCountry(clean)?.name || clean;
}

function normalizeAdminPhone(raw?: string, countryName?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.startsWith('+') || clean.startsWith('00')) {
    const fallbackDial = resolveCountry(countryName)?.dialCode || '';
    const parsed = splitNormalizedPhone(clean, fallbackDial);
    const norm = normalizePhoneNumber(parsed.dialCode, parsed.localNumber);
    if (norm.ok) return norm.value;
  }
  return clean;
}

export const maxDuration = 60;

async function requireAdminSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'No autorizado', status: 401 as const, supabase, user: null, profile: null };

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile || profile.role !== 'admin') {
    return { error: 'Se requiere rol de Administrador', status: 403 as const, supabase, user, profile: null };
  }

  return { error: null, status: 200 as const, supabase, user, profile };
}

export async function POST(request: Request) {
  const auth = await requireAdminSession();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: {
    users?: Array<{
      email?: string;
      fullName?: string;
      phone?: string;
      country?: string;
      role?: 'student' | 'mentor' | 'admin';
      status?: 'active' | 'past_due' | 'canceled' | 'expired' | 'refunded' | 'paused' | 'inactive';
      source?: 'hotmart' | 'whop' | 'ghl' | 'manual';
      planName?: string;
      startsAt?: string | null;
      expiresAt?: string | null;
      notes?: string;
      password?: string;
      sendInviteEmail?: boolean;
    }>;
    email?: string;
    fullName?: string;
    phone?: string;
    country?: string;
    role?: 'student' | 'mentor' | 'admin';
    status?: 'active' | 'past_due' | 'canceled' | 'expired' | 'refunded' | 'paused' | 'inactive';
    source?: 'hotmart' | 'whop' | 'ghl' | 'manual';
    planName?: string;
    startsAt?: string | null;
    expiresAt?: string | null;
    notes?: string;
    password?: string;
    sendInviteEmail?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const adminClient = createAdminClient();
  const db = adminClient || auth.supabase;
  const { data: settings } = await db.from('app_settings').select('*').eq('id', 1).maybeSingle();
  const originUrl = new URL(request.url).origin;

  const list = Array.isArray(body.users) ? body.users.slice(0, 200) : [body];
  const results = [];

  for (const item of list) {
    const email = String(item.email || '')
      .trim()
      .toLowerCase();
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) {
      results.push({ email, ok: false, error: 'Correo inválido' });
      continue;
    }

    if (item.startsAt && Number.isNaN(Date.parse(item.startsAt))) {
      results.push({ email, ok: false, error: 'Fecha de alta inválida' });
      continue;
    }
    if (item.expiresAt && Number.isNaN(Date.parse(item.expiresAt))) {
      results.push({ email, ok: false, error: 'Fecha de baja inválida' });
      continue;
    }
    if (
      item.startsAt &&
      item.expiresAt &&
      Date.parse(item.expiresAt) < Date.parse(item.startsAt)
    ) {
      results.push({
        email,
        ok: false,
        error: 'La fecha de baja no puede ser anterior a la fecha de alta',
      });
      continue;
    }

    const normalizedCountry = normalizeAdminCountry(item.country);
    const normalizedPhone = normalizeAdminPhone(item.phone, normalizedCountry);

    const res = await provisionOrUpdateMember(db, adminClient, settings, {
      email,
      fullName: item.fullName,
      phone: normalizedPhone,
      country: normalizedCountry,
      role: item.role || 'student',
      status: item.status || 'active',
      source: item.source || 'manual',
      planName: item.planName || 'Geny Lab Pro',
      startsAt: item.startsAt || undefined,
      expiresAt: item.expiresAt === undefined ? undefined : item.expiresAt,
      allowUnlimited: item.expiresAt === null,
      notes: item.notes || '',
      password: item.password,
      sendInviteEmail: item.sendInviteEmail !== false,
      eventName: 'alta_manual_admin',
      updatedByUserId: auth.user.id,
      appUrl: resolvePublicAppUrl(originUrl),
    });

    results.push({
      email: res.email,
      ok: !res.error,
      error: res.error || undefined,
      userId: res.userId,
      startsAt: res.startsAt,
      expiresAt: res.expiresAt,
      createdAuthUser: res.createdAuthUser,
      invitedByEmail: res.invitedByEmail,
      serviceRoleActive: Boolean(adminClient),
    });
  }

  return NextResponse.json({ ok: true, results });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminSession();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: {
    userId?: string;
    pendingId?: string;
    email?: string;
    fullName?: string;
    phone?: string;
    country?: string;
    role?: 'student' | 'mentor' | 'admin';
    dailyAiLimitOverride?: number | null;
    status?: 'active' | 'past_due' | 'canceled' | 'expired' | 'refunded' | 'paused' | 'inactive';
    source?: 'hotmart' | 'whop' | 'ghl' | 'manual';
    planName?: string;
    startsAt?: string | null;
    expiresAt?: string | null;
    graceUntil?: string | null;
    notes?: string;
    newPassword?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  if (body.startsAt && Number.isNaN(Date.parse(body.startsAt))) {
    return NextResponse.json({ error: 'Fecha de alta inválida' }, { status: 400 });
  }
  if (body.expiresAt && Number.isNaN(Date.parse(body.expiresAt))) {
    return NextResponse.json({ error: 'Fecha de baja inválida' }, { status: 400 });
  }

  const adminClient = createAdminClient();
  const db = adminClient || auth.supabase;

  // Update pending pre-approval if pendingId provided without userId
  if (body.pendingId && !body.userId) {
    if (body.startsAt !== undefined || body.expiresAt !== undefined) {
      const { data: curPending } = await db
        .from('pending_memberships')
        .select('starts_at, expires_at')
        .eq('id', body.pendingId)
        .maybeSingle();

      const effectiveStartsIso = body.startsAt
        ? new Date(body.startsAt).toISOString()
        : curPending?.starts_at ?? new Date().toISOString();
      const effectiveExpiresIso =
        body.expiresAt !== undefined
          ? body.expiresAt
            ? new Date(body.expiresAt).toISOString()
            : null
          : curPending?.expires_at ?? null;

      if (
        effectiveExpiresIso &&
        Date.parse(effectiveExpiresIso) < Date.parse(effectiveStartsIso)
      ) {
        return NextResponse.json(
          { error: 'La fecha de baja no puede ser anterior a la fecha de alta.' },
          { status: 400 }
        );
      }
    }

    const { error } = await db
      .from('pending_memberships')
      .update({
        ...(body.status ? { status: body.status } : {}),
        ...(body.role ? { role: body.role } : {}),
        ...(body.planName !== undefined ? { plan_name: body.planName } : {}),
        ...(body.fullName !== undefined ? { full_name: body.fullName } : {}),
        ...(body.startsAt ? { starts_at: new Date(body.startsAt).toISOString() } : {}),
        ...(body.expiresAt !== undefined
          ? { expires_at: body.expiresAt ? new Date(body.expiresAt).toISOString() : null }
          : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      })
      .eq('id', body.pendingId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (!body.userId) {
    return NextResponse.json({ error: 'Falta userId' }, { status: 400 });
  }

  if (body.userId === auth.user.id && body.role && body.role !== 'admin') {
    return NextResponse.json(
      { error: 'No puedes quitarte a ti mismo el rol de Administrador para evitar perder acceso al panel.' },
      { status: 400 }
    );
  }

  if (body.userId === auth.user.id && body.status && body.status !== 'active') {
    return NextResponse.json(
      { error: 'No puedes desactivar tu propia cuenta de Administrador.' },
      { status: 400 }
    );
  }

  const { data: curProf } = await db
    .from('profiles')
    .select('email, stage')
    .eq('id', body.userId)
    .maybeSingle();

  const normalizedNewEmail = body.email ? body.email.trim().toLowerCase() : '';
  const wantsEmailChange = Boolean(normalizedNewEmail && normalizedNewEmail !== curProf?.email);
  const wantsPwdChange = Boolean(body.newPassword && body.newPassword.trim().length > 0);

  if ((wantsEmailChange || wantsPwdChange) && !adminClient) {
    return NextResponse.json(
      {
        error:
          'Configura SUPABASE_SERVICE_ROLE_KEY en el servidor para cambiar el correo o la contraseña de un alumno.',
      },
      { status: 400 }
    );
  }

  if (wantsPwdChange && body.newPassword!.length < 8) {
    return NextResponse.json(
      { error: 'La contraseña debe tener al menos 8 caracteres.' },
      { status: 400 }
    );
  }

  const { data: curMem } = await db
    .from('memberships')
    .select('*')
    .eq('user_id', body.userId)
    .maybeSingle();

  const resolvedStartsAtIso = body.startsAt
    ? new Date(body.startsAt).toISOString()
    : curMem?.starts_at ?? new Date().toISOString();
  const resolvedExpiresAtIso =
    body.expiresAt !== undefined
      ? body.expiresAt
        ? new Date(body.expiresAt).toISOString()
        : null
      : curMem?.expires_at ?? null;

  if (
    (body.startsAt !== undefined || body.expiresAt !== undefined) &&
    resolvedExpiresAtIso &&
    Date.parse(resolvedExpiresAtIso) < Date.parse(resolvedStartsAtIso)
  ) {
    return NextResponse.json(
      { error: 'La fecha de baja no puede ser anterior a la fecha de alta.' },
      { status: 400 }
    );
  }

  // Handle email or password update in Supabase Auth if requested
  if ((wantsEmailChange || wantsPwdChange) && adminClient) {
    const authPatch: { email?: string; password?: string; email_confirm?: boolean } = {};
    if (wantsEmailChange) {
      authPatch.email = normalizedNewEmail;
      authPatch.email_confirm = true;
    }
    if (wantsPwdChange) {
      authPatch.password = body.newPassword!;
    }
    const { error: authErr } = await adminClient.auth.admin.updateUserById(
      body.userId,
      authPatch
    );
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: 400 });
    }
    if (wantsPwdChange) {
      await db.from('user_events').insert({
        user_id: body.userId,
        email: normalizedNewEmail || curProf?.email || '',
        event_name: 'clave_asignada_por_admin',
        stage: curProf?.stage || 'Registrado',
        module: 'membresia',
        payload: { updated_by: auth.user.id },
      });
    }
  }

  // Update profile fields
  const profilePatch: Database['public']['Tables']['profiles']['Update'] = {};
  if (wantsEmailChange) profilePatch.email = normalizedNewEmail;
  if (body.fullName !== undefined) profilePatch.full_name = body.fullName.trim() || 'Trader';
  if (body.country !== undefined) profilePatch.country = normalizeAdminCountry(body.country);
  if (body.phone !== undefined) {
    profilePatch.phone = normalizeAdminPhone(body.phone, profilePatch.country ?? body.country);
  }
  if (body.role) profilePatch.role = body.role;
  if (body.dailyAiLimitOverride !== undefined) {
    profilePatch.daily_ai_limit_override = body.dailyAiLimitOverride;
  }

  if (Object.keys(profilePatch).length > 0) {
    const { error: profErr } = await db
      .from('profiles')
      .update(profilePatch)
      .eq('id', body.userId);
    if (profErr) return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  // Update membership fields
  if (
    wantsEmailChange ||
    body.status !== undefined ||
    body.source !== undefined ||
    body.planName !== undefined ||
    body.startsAt !== undefined ||
    body.expiresAt !== undefined ||
    body.graceUntil !== undefined ||
    body.notes !== undefined
  ) {
    const nextStatus = body.status ?? curMem?.status ?? 'active';
    const { error: memErr } = await db.from('memberships').upsert(
      {
        user_id: body.userId,
        status: nextStatus,
        source: body.source ?? curMem?.source ?? 'manual',
        plan_name: body.planName ?? curMem?.plan_name ?? 'Geny Lab Pro',
        buyer_email: wantsEmailChange ? normalizedNewEmail : curMem?.buyer_email ?? curProf?.email ?? null,
        starts_at: resolvedStartsAtIso,
        expires_at: resolvedExpiresAtIso,
        grace_until:
          body.graceUntil !== undefined ? body.graceUntil || null : curMem?.grace_until ?? null,
        notes: body.notes !== undefined ? body.notes : curMem?.notes ?? '',
        canceled_at: ['canceled', 'refunded', 'expired'].includes(nextStatus)
          ? new Date().toISOString()
          : null,
        updated_by: auth.user.id,
      },
      { onConflict: 'user_id' }
    );
    if (memErr) return NextResponse.json({ error: memErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
