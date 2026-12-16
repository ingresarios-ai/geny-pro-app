import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { resolvePublicAppUrl } from '@/lib/app-url';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { data: adminProfile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (!adminProfile || adminProfile.role !== 'admin') {
    return NextResponse.json({ error: 'Solo Administradores' }, { status: 403 });
  }

  let body: { userId?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const adminClient = createAdminClient();
  const db = adminClient || supabase;

  let targetEmail = String(body.email || '')
    .trim()
    .toLowerCase();
  let stage = 'Registrado';

  if (body.userId) {
    const { data: prof } = await db
      .from('profiles')
      .select('email, stage')
      .eq('id', body.userId)
      .maybeSingle();
    if (prof?.email) {
      targetEmail = prof.email.trim().toLowerCase();
    }
    if (prof?.stage) {
      stage = prof.stage;
    }
  }

  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(targetEmail)) {
    return NextResponse.json({ error: 'Correo inválido o no encontrado' }, { status: 400 });
  }

  const siteUrl = resolvePublicAppUrl(new URL(request.url).origin);
  const redirectTo = `${siteUrl}/auth/callback?next=/actualizar-clave`;

  let shouldSendInvite = !body.userId && Boolean(adminClient);
  if (body.userId && adminClient) {
    const { data: authData } = await adminClient.auth.admin.getUserById(body.userId);
    if (authData?.user && !authData.user.email_confirmed_at) {
      shouldSendInvite = true;
    }
  }

  if (shouldSendInvite && adminClient) {
    const { error: invErr } = await adminClient.auth.admin.inviteUserByEmail(targetEmail, {
      redirectTo,
    });
    if (invErr) {
      const msg = invErr.message || 'No se pudo enviar la invitación';
      const isRateLimit = /rate limit/i.test(msg);
      return NextResponse.json(
        {
          error: isRateLimit
            ? `Límite de envío de correos de Supabase alcanzado (${msg}). Sube "Rate limit for sending emails" en Supabase → Authentication → Rate Limits.`
            : msg,
        },
        { status: isRateLimit ? 429 : 502 }
      );
    }

    if (body.userId) {
      await db.from('user_events').insert({
        user_id: body.userId,
        email: targetEmail,
        event_name: 'reenvio_correo_acceso',
        stage,
        module: 'membresia',
        payload: {
          mode: 'invite',
          sent_by: user.id,
        },
      });
    }

    return NextResponse.json({ ok: true, email: targetEmail, mode: 'invite' });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnon) {
    return NextResponse.json(
      { error: 'Falta configuración de Supabase en el servidor' },
      { status: 503 }
    );
  }

  let res: Response;
  try {
    res = await fetch(
      `${supabaseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnon,
        },
        body: JSON.stringify({ email: targetEmail }),
        signal: AbortSignal.timeout(15000),
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Error de red o tiempo de espera agotado al contactar a Supabase Auth.' },
      { status: 502 }
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let errMsg = errText || `Error HTTP ${res.status} al enviar correo`;
    try {
      const parsed = JSON.parse(errText) as { msg?: string; message?: string; error_description?: string };
      errMsg = parsed.msg || parsed.message || parsed.error_description || errMsg;
    } catch {
      // keep raw text
    }

    const isRateLimit = res.status === 429 || /rate limit/i.test(errMsg);
    return NextResponse.json(
      {
        error: isRateLimit
          ? `Límite de correos por hora de Supabase alcanzado (${errMsg}). Sube "Rate limit for sending emails" en Supabase → Authentication → Rate Limits o usa una clave temporal manual.`
          : errMsg,
      },
      { status: res.status === 429 ? 429 : 502 }
    );
  }

  if (body.userId) {
    await db.from('user_events').insert({
      user_id: body.userId,
      email: targetEmail,
      event_name: 'reenvio_correo_acceso',
      stage,
      module: 'membresia',
      payload: {
        mode: 'recovery',
        sent_by: user.id,
      },
    });
  }

  return NextResponse.json({ ok: true, email: targetEmail, mode: 'recovery' });
}
