import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { decryptBrokerSecret } from '@/lib/broker-crypto';
import {
  exchangeTastytradeRefreshToken,
  fetchTastytradeQuoteToken,
  resolveTastytradeActiveFuture,
  TastytradeError,
  type TastytradeEnv,
} from '@/lib/tastytrade';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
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
    return NextResponse.json(
      { error: access.reason, code: 'membership_inactive' },
      { status: 403 }
    );
  }

  if (profile?.role !== 'admin') {
    return NextResponse.json(
      {
        error: 'GenyChart está temporalmente disponible solo para administradores.',
        code: 'genychart_admin_only',
      },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const instrument = String(url.searchParams.get('instrument') || 'MES').trim() || 'MES';

  const { data: conn, error: connErr } = await supabase
    .from('user_broker_connections')
    .select('environment, client_id, client_secret_enc, refresh_token_enc')
    .eq('user_id', user.id)
    .eq('provider', 'tastytrade')
    .maybeSingle();

  if (connErr) {
    return NextResponse.json({ error: connErr.message }, { status: 500 });
  }

  if (!conn || !conn.client_secret_enc || !conn.refresh_token_enc) {
    return NextResponse.json(
      {
        error: 'Conecta primero tu cuenta de tastytrade para ver datos en tiempo real.',
        code: 'not_connected',
      },
      { status: 404 }
    );
  }

  const environment: TastytradeEnv = conn.environment === 'cert' ? 'cert' : 'prod';
  let clientSecret: string;
  let refreshToken: string;
  try {
    clientSecret = decryptBrokerSecret(conn.client_secret_enc);
    refreshToken = decryptBrokerSecret(conn.refresh_token_enc);
  } catch {
    return NextResponse.json(
      {
        error: 'No se pudieron leer tus credenciales guardadas. Vuelve a guardarlas en tastytrade.',
        code: 'invalid_credentials',
      },
      { status: 401 }
    );
  }

  try {
    const { accessToken } = await exchangeTastytradeRefreshToken({
      environment,
      clientId: conn.client_id || undefined,
      clientSecret,
      refreshToken,
    });

    const [quote, contract] = await Promise.all([
      fetchTastytradeQuoteToken(environment, accessToken),
      resolveTastytradeActiveFuture(environment, accessToken, instrument),
    ]);

    await supabase
      .from('user_broker_connections')
      .update({
        last_verified_at: new Date().toISOString(),
        last_error: '',
      })
      .eq('user_id', user.id)
      .eq('provider', 'tastytrade');

    return NextResponse.json({
      ok: true,
      environment,
      token: quote.token,
      dxlinkUrl: quote.dxlinkUrl,
      level: quote.level,
      contract,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Error conectando sesión de tastytrade.';
    await supabase
      .from('user_broker_connections')
      .update({ last_error: msg.slice(0, 400) })
      .eq('user_id', user.id)
      .eq('provider', 'tastytrade');

    if (err instanceof TastytradeError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.httpStatus }
      );
    }

    return NextResponse.json({ error: msg, code: 'upstream_error' }, { status: 502 });
  }
}
