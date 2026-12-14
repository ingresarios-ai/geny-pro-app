import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { getFuturesSpec, getYahooFuturesSymbol } from '@/lib/genychart-shared';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export type LiveCandle1m = [number, number, number, number, number, number];

interface FallbackPayload {
  ok: true;
  provider: 'yahoo';
  delayedMinutes: number;
  symbol: string;
  instrument: string;
  tickSize: number;
  marketPrice: number | null;
  marketTime: number | null;
  exchangeName: string;
  bars: LiveCandle1m[];
}

const CACHE_TTL_MS = 4000;
const yahooCache = new Map<string, { fetchedAt: number; payload: FallbackPayload }>();

async function fetchYahooFuturesChart(
  yahooSymbol: string,
  instrument: string,
  tickSize: number
): Promise<FallbackPayload> {
  const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
  let lastError = 'Yahoo Finance no devolvió datos.';

  for (const host of hosts) {
    try {
      const target = `${host}/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1m&range=5d&includePrePost=true`;
      const res = await fetch(target, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; GenyLab/1.2)',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        lastError = `Yahoo Finance HTTP ${res.status}`;
        continue;
      }

      const json = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              regularMarketPrice?: number;
              regularMarketTime?: number;
              exchangeName?: string;
            };
            timestamp?: Array<number | null>;
            indicators?: {
              quote?: Array<{
                open?: Array<number | null>;
                high?: Array<number | null>;
                low?: Array<number | null>;
                close?: Array<number | null>;
                volume?: Array<number | null>;
              }>;
            };
          }>;
          error?: { description?: string };
        };
      };

      const result = json.chart?.result?.[0];
      if (!result) {
        lastError = json.chart?.error?.description || `Sin resultados para ${yahooSymbol}`;
        continue;
      }

      const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
      const quote = result.indicators?.quote?.[0] || {};
      const opens = Array.isArray(quote.open) ? quote.open : [];
      const highs = Array.isArray(quote.high) ? quote.high : [];
      const lows = Array.isArray(quote.low) ? quote.low : [];
      const closes = Array.isArray(quote.close) ? quote.close : [];
      const volumes = Array.isArray(quote.volume) ? quote.volume : [];

      const byTs = new Map<number, LiveCandle1m>();
      for (let i = 0; i < timestamps.length; i++) {
        const rawTs = timestamps[i];
        const o = opens[i];
        const h = highs[i];
        const l = lows[i];
        const c = closes[i];
        if (
          typeof rawTs !== 'number' ||
          !Number.isFinite(rawTs) ||
          typeof o !== 'number' ||
          !Number.isFinite(o) ||
          typeof h !== 'number' ||
          !Number.isFinite(h) ||
          typeof l !== 'number' ||
          !Number.isFinite(l) ||
          typeof c !== 'number' ||
          !Number.isFinite(c)
        ) {
          continue;
        }
        const ts1m = Math.floor(rawTs / 60) * 60;
        const v = typeof volumes[i] === 'number' && Number.isFinite(volumes[i]) ? Number(volumes[i]) : 0;
        byTs.set(ts1m, [ts1m, o, Math.max(h, o, c), Math.min(l, o, c), c, v]);
      }

      const bars = Array.from(byTs.values()).sort((a, b) => a[0] - b[0]);
      const metaPrice =
        typeof result.meta?.regularMarketPrice === 'number' &&
        Number.isFinite(result.meta.regularMarketPrice)
          ? result.meta.regularMarketPrice
          : null;
      const metaTime =
        typeof result.meta?.regularMarketTime === 'number' &&
        Number.isFinite(result.meta.regularMarketTime)
          ? result.meta.regularMarketTime
          : null;

      if (metaPrice !== null && metaPrice > 0) {
        const targetTs =
          metaTime !== null
            ? Math.floor(metaTime / 60) * 60
            : bars.length
              ? bars[bars.length - 1][0]
              : Math.floor(Date.now() / 60000) * 60;

        const lastBar = bars[bars.length - 1];
        if (!lastBar || targetTs > lastBar[0]) {
          const openPrice = lastBar ? lastBar[4] : metaPrice;
          bars.push([
            targetTs,
            openPrice,
            Math.max(openPrice, metaPrice),
            Math.min(openPrice, metaPrice),
            metaPrice,
            0,
          ]);
        } else if (targetTs === lastBar[0]) {
          lastBar[2] = Math.max(lastBar[2], metaPrice);
          lastBar[3] = Math.min(lastBar[3], metaPrice);
          lastBar[4] = metaPrice;
        }
      }

      const recentBars = bars.length > 1500 ? bars.slice(-1500) : bars;

      return {
        ok: true,
        provider: 'yahoo',
        delayedMinutes: 15,
        symbol: yahooSymbol,
        instrument,
        tickSize,
        marketPrice: metaPrice,
        marketTime: metaTime,
        exchangeName: String(result.meta?.exchangeName || 'CME'),
        bars: recentBars,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Error consultando Yahoo Finance';
    }
  }

  throw new Error(lastError);
}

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
  const yahooSymbol = getYahooFuturesSymbol(instrument);
  const spec = getFuturesSpec(instrument);

  const cached = yahooCache.get(yahooSymbol);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json({
      ...cached.payload,
      instrument,
      tickSize: spec.tickSize,
    });
  }

  try {
    const payload = await fetchYahooFuturesChart(yahooSymbol, instrument, spec.tickSize);
    yahooCache.set(yahooSymbol, { fetchedAt: Date.now(), payload });
    return NextResponse.json(payload);
  } catch (err) {
    if (cached) {
      return NextResponse.json({
        ...cached.payload,
        instrument,
        tickSize: spec.tickSize,
      });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo obtener datos diferidos en este momento.',
      },
      { status: 502 }
    );
  }
}
