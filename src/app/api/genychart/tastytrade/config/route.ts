import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import {
  decryptBrokerSecret,
  encryptBrokerSecret,
  maskIdentifier,
} from '@/lib/broker-crypto';
import {
  exchangeTastytradeRefreshToken,
  fetchTastytradeAccountSummary,
  fetchTastytradeQuoteToken,
  TastytradeError,
  type TastytradeEnv,
} from '@/lib/tastytrade';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

async function requireMember() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { errorResponse: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed) {
    return {
      errorResponse: NextResponse.json(
        { error: access.reason, code: 'membership_inactive' },
        { status: 403 }
      ),
    };
  }

  if (profile?.role !== 'admin') {
    return {
      errorResponse: NextResponse.json(
        {
          error: 'GenyChart está temporalmente disponible solo para administradores.',
          code: 'genychart_admin_only',
        },
        { status: 403 }
      ),
    };
  }

  return { supabase, user };
}

export async function GET() {
  const ctx = await requireMember();
  if ('errorResponse' in ctx) return ctx.errorResponse;

  const { data: row, error } = await ctx.supabase
    .from('user_broker_connections')
    .select(
      'environment, client_id, client_secret_enc, refresh_token_enc, account_label, last_verified_at, last_error'
    )
    .eq('user_id', ctx.user.id)
    .eq('provider', 'tastytrade')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!row) {
    return NextResponse.json({
      ok: true,
      connected: false,
      environment: 'prod',
      clientIdMasked: '',
      hasClientSecret: false,
      hasRefreshToken: false,
      accountLabel: '',
      lastVerifiedAt: null,
      lastError: '',
    });
  }

  return NextResponse.json({
    ok: true,
    connected: Boolean(row.client_secret_enc && row.refresh_token_enc),
    environment: row.environment === 'cert' ? 'cert' : 'prod',
    clientIdMasked: maskIdentifier(row.client_id),
    hasClientSecret: Boolean(row.client_secret_enc),
    hasRefreshToken: Boolean(row.refresh_token_enc),
    accountLabel: row.account_label || '',
    lastVerifiedAt: row.last_verified_at,
    lastError: row.last_error || '',
  });
}

export async function POST(request: Request) {
  const ctx = await requireMember();
  if ('errorResponse' in ctx) return ctx.errorResponse;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const environment: TastytradeEnv = body.environment === 'cert' ? 'cert' : 'prod';
  const inputClientId = typeof body.clientId === 'string' ? body.clientId.trim() : undefined;
  const inputSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : '';
  const inputRefresh = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';

  const { data: existing } = await ctx.supabase
    .from('user_broker_connections')
    .select('client_id, client_secret_enc, refresh_token_enc')
    .eq('user_id', ctx.user.id)
    .eq('provider', 'tastytrade')
    .maybeSingle();

  let clientSecret = inputSecret;
  let refreshToken = inputRefresh;
  const clientId = inputClientId || existing?.client_id || '';

  try {
    if (!clientSecret && existing?.client_secret_enc) {
      clientSecret = decryptBrokerSecret(existing.client_secret_enc);
    }
    if (!refreshToken && existing?.refresh_token_enc) {
      refreshToken = decryptBrokerSecret(existing.refresh_token_enc);
    }
  } catch {
    return NextResponse.json(
      {
        error: 'Las credenciales anteriores no pudieron descifrarse. Ingresa nuevamente Client Secret y Refresh Token.',
        code: 'invalid_credentials',
      },
      { status: 400 }
    );
  }

  if (!clientSecret || !refreshToken) {
    return NextResponse.json(
      {
        error: 'Debes ingresar tu Client Secret y tu Refresh Token de tastytrade.',
        code: 'invalid_credentials',
      },
      { status: 400 }
    );
  }

  let accountLabel = '';
  try {
    const { accessToken } = await exchangeTastytradeRefreshToken({
      environment,
      clientId,
      clientSecret,
      refreshToken,
    });
    const [, acct] = await Promise.all([
      fetchTastytradeQuoteToken(environment, accessToken),
      fetchTastytradeAccountSummary(environment, accessToken),
    ]);
    accountLabel = acct;
  } catch (err) {
    if (err instanceof TastytradeError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.httpStatus }
      );
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Error verificando cuenta de tastytrade.',
        code: 'upstream_error',
      },
      { status: 502 }
    );
  }

  const secretEnc = encryptBrokerSecret(clientSecret);
  const refreshEnc = encryptBrokerSecret(refreshToken);
  const nowIso = new Date().toISOString();

  const { error: upsertErr } = await ctx.supabase
    .from('user_broker_connections')
    .upsert(
      {
        user_id: ctx.user.id,
        provider: 'tastytrade',
        environment,
        client_id: clientId,
        client_secret_enc: secretEnc,
        refresh_token_enc: refreshEnc,
        account_label: accountLabel,
        last_verified_at: nowIso,
        last_error: '',
      },
      { onConflict: 'user_id,provider' }
    );

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    connected: true,
    environment,
    clientIdMasked: maskIdentifier(clientId),
    hasClientSecret: true,
    hasRefreshToken: true,
    accountLabel,
    lastVerifiedAt: nowIso,
    lastError: '',
  });
}

export async function DELETE() {
  const ctx = await requireMember();
  if ('errorResponse' in ctx) return ctx.errorResponse;

  const { error } = await ctx.supabase
    .from('user_broker_connections')
    .delete()
    .eq('user_id', ctx.user.id)
    .eq('provider', 'tastytrade');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, connected: false });
}
