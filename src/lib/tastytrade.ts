import { getFuturesSpec, getTastytradeProductCodes } from '@/lib/genychart-shared';

export type TastytradeEnv = 'prod' | 'cert';

export const TASTYTRADE_USER_AGENT = 'GenyLab/1.2.0';

export type TastytradeErrorCode =
  | 'invalid_credentials'
  | 'account_not_entitled'
  | 'instrument_not_found'
  | 'upstream_error';

export class TastytradeError extends Error {
  readonly code: TastytradeErrorCode;
  readonly httpStatus: number;

  constructor(code: TastytradeErrorCode, message: string, httpStatus = 502) {
    super(message);
    this.name = 'TastytradeError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function getTastytradeBaseUrl(env: TastytradeEnv): string {
  return env === 'cert' ? 'https://api.cert.tastyworks.com' : 'https://api.tastyworks.com';
}

function buildHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': TASTYTRADE_USER_AGENT,
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text.slice(0, 300) };
  }
}

function extractApiErrorMessage(body: Record<string, unknown>, fallback: string): string {
  const errObj = body.error;
  if (errObj && typeof errObj === 'object') {
    const msg = (errObj as Record<string, unknown>).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  if (typeof body.error_description === 'string' && body.error_description.trim()) {
    return body.error_description.trim();
  }
  if (typeof body.message === 'string' && body.message.trim()) {
    return body.message.trim();
  }
  return fallback;
}

export async function exchangeTastytradeRefreshToken(params: {
  environment: TastytradeEnv;
  clientId?: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<{ accessToken: string; expiresIn: number }> {
  const baseUrl = getTastytradeBaseUrl(params.environment);
  const payload: Record<string, string> = {
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken.trim(),
    client_secret: params.clientSecret.trim(),
  };
  if (params.clientId?.trim()) {
    payload.client_id = params.clientId.trim();
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/oauth/token`, {
      method: 'POST',
      headers: {
        ...buildHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
  } catch (err) {
    throw new TastytradeError(
      'upstream_error',
      `No se pudo conectar con tastytrade (${err instanceof Error ? err.message : 'timeout'}).`,
      502
    );
  }

  const body = await parseJsonSafe(res);
  if (!res.ok) {
    const detail = extractApiErrorMessage(body, `HTTP ${res.status}`);
    if (res.status === 400 || res.status === 401) {
      throw new TastytradeError(
        'invalid_credentials',
        `Credenciales de tastytrade rechazadas (${detail}). Verifica tu Client Secret, Refresh Token y el entorno (Prod/Cert).`,
        401
      );
    }
    throw new TastytradeError(
      'upstream_error',
      `tastytrade respondió error al autenticar (${detail}).`,
      res.status >= 500 ? 502 : res.status
    );
  }

  const accessToken = typeof body.access_token === 'string' ? body.access_token.trim() : '';
  const expiresIn = Number(body.expires_in) || 900;
  if (!accessToken) {
    throw new TastytradeError(
      'upstream_error',
      'tastytrade no devolvió un access_token válido.',
      502
    );
  }

  return { accessToken, expiresIn };
}

export async function fetchTastytradeQuoteToken(
  environment: TastytradeEnv,
  accessToken: string
): Promise<{ token: string; dxlinkUrl: string; level: string }> {
  const baseUrl = getTastytradeBaseUrl(environment);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api-quote-tokens`, {
      method: 'GET',
      headers: buildHeaders(accessToken),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
  } catch (err) {
    throw new TastytradeError(
      'upstream_error',
      `Error de red pidiendo Quote Token a tastytrade (${err instanceof Error ? err.message : 'timeout'}).`,
      502
    );
  }

  const body = await parseJsonSafe(res);
  if (!res.ok) {
    const detail = extractApiErrorMessage(body, `HTTP ${res.status}`);
    if (res.status === 403) {
      throw new TastytradeError(
        'account_not_entitled',
        `Tu cuenta de tastytrade no tiene permisos activos para streaming de cotizaciones (${detail}). Verifica que esté fondeada y con acuerdos de mercado firmados, o usa el modo Diferido (~15m).`,
        403
      );
    }
    if (res.status === 401) {
      throw new TastytradeError(
        'invalid_credentials',
        `Sesión rechazada al pedir Quote Token (${detail}).`,
        401
      );
    }
    throw new TastytradeError(
      'upstream_error',
      `No se pudo obtener Quote Token de tastytrade (${detail}).`,
      res.status >= 500 ? 502 : res.status
    );
  }

  const data =
    body.data && typeof body.data === 'object' ? (body.data as Record<string, unknown>) : {};
  const token = typeof data.token === 'string' ? data.token.trim() : '';
  const dxlinkUrl = typeof data['dxlink-url'] === 'string' ? data['dxlink-url'].trim() : '';
  const level = typeof data.level === 'string' ? data.level.trim() : 'api';

  if (!token || !dxlinkUrl) {
    throw new TastytradeError(
      'account_not_entitled',
      'tastytrade no devolvió un endpoint DXLink válido para esta cuenta.',
      403
    );
  }

  return { token, dxlinkUrl, level };
}

export async function fetchTastytradeAccountSummary(
  environment: TastytradeEnv,
  accessToken: string
): Promise<string> {
  try {
    const baseUrl = getTastytradeBaseUrl(environment);
    const res = await fetch(`${baseUrl}/customers/me/accounts`, {
      method: 'GET',
      headers: buildHeaders(accessToken),
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return '';
    const body = await parseJsonSafe(res);
    const data = body.data as Record<string, unknown> | undefined;
    const items = Array.isArray(data?.items) ? data.items : [];
    const first = items[0] as Record<string, unknown> | undefined;
    const acct = (first?.account as Record<string, unknown> | undefined) || first;
    if (!acct) return '';
    const num = String(acct['account-number'] || '').trim();
    const type = String(acct['margin-or-cash'] || acct['account-type-name'] || '').trim();
    const masked = num.length > 4 ? `****${num.slice(-4)}` : num;
    if (!masked && !type) return '';
    return type ? `Cuenta ${masked} (${type})` : `Cuenta ${masked}`;
  } catch {
    return '';
  }
}

export interface ResolvedFutureContract {
  symbol: string;
  streamerSymbol: string;
  productCode: string;
  description: string;
  tickSize: number;
  multiplier: number;
}

interface TastyFutureItem {
  symbol?: string;
  'streamer-symbol'?: string;
  'product-code'?: string;
  description?: string;
  active?: boolean;
  'active-month'?: boolean;
  'tick-size'?: string | number;
  multiplier?: string | number;
  'notional-multiplier'?: string | number;
  'expiration-date'?: string;
}

export async function resolveTastytradeActiveFuture(
  environment: TastytradeEnv,
  accessToken: string,
  instrument: string
): Promise<ResolvedFutureContract> {
  const baseUrl = getTastytradeBaseUrl(environment);
  const codes = getTastytradeProductCodes(instrument);
  const fallbackSpec = getFuturesSpec(instrument);
  const todayIso = new Date().toISOString().slice(0, 10);

  for (const code of codes) {
    try {
      const qs = new URLSearchParams({ 'product-code': code });
      const res = await fetch(`${baseUrl}/instruments/futures?${qs.toString()}`, {
        method: 'GET',
        headers: buildHeaders(accessToken),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) continue;
      const body = await parseJsonSafe(res);
      const data = body.data as Record<string, unknown> | undefined;
      const items = (Array.isArray(data?.items) ? data.items : []) as TastyFutureItem[];

      const usable = items.filter(
        (it) => it && it.active !== false && typeof it['streamer-symbol'] === 'string' && it['streamer-symbol'].trim()
      );
      if (!usable.length) continue;

      const sorted = [...usable].sort((a, b) => {
        const aFront = a['active-month'] ? 0 : 1;
        const bFront = b['active-month'] ? 0 : 1;
        if (aFront !== bFront) return aFront - bFront;
        const aExp = a['expiration-date'] || '9999-12-31';
        const bExp = b['expiration-date'] || '9999-12-31';
        const aValid = aExp >= todayIso ? 0 : 1;
        const bValid = bExp >= todayIso ? 0 : 1;
        if (aValid !== bValid) return aValid - bValid;
        return aExp.localeCompare(bExp);
      });

      const chosen = sorted[0];
      if (chosen?.['streamer-symbol']) {
        const tick = Number(chosen['tick-size']) || fallbackSpec.tickSize;
        const mult = Number(chosen.multiplier || chosen['notional-multiplier']) || fallbackSpec.pointMultUsd;
        return {
          symbol: String(chosen.symbol || `/${code}`).trim(),
          streamerSymbol: chosen['streamer-symbol'].trim(),
          productCode: String(chosen['product-code'] || code).trim(),
          description: String(chosen.description || `Futuro ${code}`).trim(),
          tickSize: tick,
          multiplier: mult,
        };
      }
    } catch {
      // Try next product code candidate
    }
  }

  throw new TastytradeError(
    'instrument_not_found',
    `No se encontró un contrato futuro activo en tastytrade para ${instrument}.`,
    404
  );
}
