import { NextResponse } from 'next/server';
import { createClient, readAppSettings } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import {
  computeSingleTraderStats,
  dbRowToEntryDto,
  formatProfitFactor,
} from '@/lib/reto21';

export const maxDuration = 60;

const GEMINI_FALLBACK_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
];

function redactApiSecrets(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{10,}/g, '[REDACTED_KEY]');
}

function buildGeminiEndpoint(modelId: string, useVertex: boolean): string {
  const modelEnc = encodeURIComponent(modelId);
  const customBase = (process.env.GEMINI_BASE_URL || '').trim().replace(/\/$/, '');
  if (customBase) {
    return `${customBase}/v1beta/models/${modelEnc}:generateContent`;
  }
  if (!useVertex) {
    return `https://generativelanguage.googleapis.com/v1beta/models/${modelEnc}:generateContent`;
  }
  const vertexVersion = modelId.includes('preview') ? 'v1beta1' : 'v1';
  return `https://aiplatform.googleapis.com/${vertexVersion}/publishers/google/models/${modelEnc}:generateContent`;
}

async function postGemini(
  url: string,
  geminiKey: string,
  prompt: string
): Promise<{
  ok: boolean;
  status: number;
  text: string;
  inputTokens: number;
  outputTokens: number;
  detail: string;
}> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': geminiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 1200,
          temperature: 0.65,
        },
      }),
      signal: AbortSignal.timeout(35000),
    });

    if (!res.ok) {
      const errJson = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      return {
        ok: false,
        status: res.status,
        text: '',
        inputTokens: 0,
        outputTokens: 0,
        detail: redactApiSecrets(String(errJson?.error?.message || '')).slice(0, 240),
      };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text)
      .join('')
      .trim();

    return {
      ok: Boolean(text),
      status: text ? 200 : 502,
      text,
      inputTokens: Number(data.usageMetadata?.promptTokenCount || 0),
      outputTokens: Number(data.usageMetadata?.candidatesTokenCount || 0),
      detail: text ? '' : 'Respuesta vacía de Gemini',
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      text: '',
      inputTokens: 0,
      outputTokens: 0,
      detail: redactApiSecrets(
        err instanceof Error ? err.message : 'Error de red hacia Gemini'
      ).slice(0, 240),
    };
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: profile }, { data: membership }, settings] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, email, full_name, role, daily_ai_limit_override, reto21_active_cycle')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
    readAppSettings(supabase),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed || !profile) {
    return NextResponse.json({ error: access.reason }, { status: 403 });
  }

  const isStaff = profile.role === 'admin' || profile.role === 'mentor';

  let body: {
    trader?: {
      userId?: string;
      isCurrentUser?: boolean;
      cycleNumber?: number;
      profitFactor?: number | null;
      totalGains?: number;
      totalLosses?: number;
      battingAverage?: number;
      avgPL?: number;
      totalTrades?: number;
      diasOperados?: number;
      participations?: number;
      sentiments?: Record<string, number>;
      observations?: string[];
    };
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  let trader = body.trader;

  if (!isStaff) {
    // Never trust client-supplied metrics/observations for students: compute directly from their DB entries
    const requestedCycle =
      access.tier === 'core'
        ? 1
        : Math.max(
            1,
            Math.round(Number(body.trader?.cycleNumber || profile.reto21_active_cycle || 1))
          );

    const { data: ownRows, error: ownErr } = await supabase
      .from('reto21_entries')
      .select('*')
      .eq('user_id', user.id)
      .eq('cycle_number', requestedCycle)
      .order('entry_date', { ascending: true });

    if (ownErr) {
      return NextResponse.json({ error: ownErr.message }, { status: 500 });
    }

    const dtoList = (ownRows || []).map(dbRowToEntryDto);
    const computed = computeSingleTraderStats(dtoList, {
      userId: user.id,
      email: profile.email || user.email || '',
      displayName: profile.full_name,
      cycleNumber: requestedCycle,
      isCurrentUser: true,
    });

    if (!computed) {
      return NextResponse.json(
        { error: 'Registra al menos 1 día en este ciclo para generar tu análisis IA.' },
        { status: 400 }
      );
    }

    trader = {
      userId: user.id,
      isCurrentUser: true,
      cycleNumber: requestedCycle,
      profitFactor: computed.profitFactor,
      totalGains: computed.totalGains,
      totalLosses: computed.totalLosses,
      battingAverage: computed.battingAverage,
      avgPL: computed.avgPL,
      totalTrades: computed.totalTrades,
      diasOperados: computed.diasOperados,
      participations: computed.participations,
      sentiments: computed.sentiments,
      observations: computed.observations,
    };
  } else if (!trader) {
    return NextResponse.json({ error: 'Faltan datos del trader' }, { status: 400 });
  }

  const anthropicKey = (
    settings?.anthropic_api_key ||
    process.env.ANTHROPIC_API_KEY ||
    ''
  ).trim();
  const geminiKey = (
    settings?.gemini_api_key ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();

  if (!anthropicKey && !geminiKey) {
    return NextResponse.json(
      { error: 'Geny IA no tiene API Key configurada. Agrégala en /admin/integraciones.' },
      { status: 501 }
    );
  }

  const dailyLimit =
    profile.daily_ai_limit_override ??
    settings?.default_ai_daily_limit ??
    (Number(process.env.GENY_DAILY_LIMIT) || 40);
  const todayIso = new Date().toISOString().slice(0, 10);

  const { count: usedToday } = await supabase
    .from('ai_usage_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('usage_date', todayIso);

  if (profile.role === 'student' && (usedToday || 0) >= dailyLimit) {
    return NextResponse.json({ error: 'Límite diario de consultas IA alcanzado' }, { status: 429 });
  }

  const pfValue = formatProfitFactor(
    trader.profitFactor,
    Number(trader.totalGains || 0),
    Number(trader.totalLosses || 0)
  );
  const wrPct = (Number(trader.battingAverage || 0) * 100).toFixed(1);
  const avgPlStr = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(Number(trader.avgPL || 0));

  const sentimentsText =
    Object.entries(trader.sentiments || {})
      .map(([k, v]) => `${k} (${v} días)`)
      .join(', ') || 'Ninguno registrado';

  const observationsText =
    (Array.isArray(trader.observations) ? trader.observations : [])
      .slice(0, 8)
      .map((o) => `- "${String(o).slice(0, 280)}"`)
      .join('\n') || 'Ninguna registrada';

  const prompt = `Actúa como un coach de trading experimentado y constructivo de INGRESARIOS. Estás analizando el desempeño de un trader en el 'Reto 1K - 10K'.
El objetivo es proporcionar un feedback breve (máximo 3 párrafos cortos), accionable y motivador en español latino.

Aquí están los datos del trader:
- Métricas Clave:
  - Días operados: ${Number(trader.diasOperados || 0)} de 21 (reportes totales: ${Number(trader.participations || 0)})
  - Profit Factor: ${pfValue}
  - Batting Average (Efectividad): ${wrPct}%
  - Ganancia/Pérdida Promedio por Trade: ${avgPlStr}
  - Total de Trades: ${Number(trader.totalTrades || 0)}
- Estados Emocionales Frecuentes: ${sentimentsText}
- Observaciones Recientes:
${observationsText}

Basado en estos datos, genera un análisis que:
1. Resalte una fortaleza clave (un aspecto positivo de su operativa).
2. Identifique una posible área de mejora, conectando las métricas con los sentimientos u observaciones.
3. Ofrezca una sugerencia práctica y alentadora para sus próximos días del Reto 1K - 10K.

El tono debe ser de apoyo, claro y directo, en texto plano sin encabezados markdown.`;

  const requestedModel =
    settings?.ai_model?.trim() ||
    process.env.GENY_MODEL?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    '';
  const wantsGemini = requestedModel.toLowerCase().startsWith('gemini');
  const preferGemini = (wantsGemini && Boolean(geminiKey)) || Boolean(geminiKey && !anthropicKey);

  if (preferGemini) {
    const models = Array.from(
      new Set([requestedModel, ...GEMINI_FALLBACK_MODELS].filter(Boolean))
    );
    let lastError = 'Gemini no pudo generar el análisis.';

    for (const modelId of models) {
      let attempt = await postGemini(buildGeminiEndpoint(modelId, false), geminiKey, prompt);
      if (!attempt.ok && (attempt.status === 401 || attempt.status === 403)) {
        attempt = await postGemini(buildGeminiEndpoint(modelId, true), geminiKey, prompt);
      }
      if (attempt.ok) {
        await supabase.from('ai_usage_logs').insert({
          user_id: user.id,
          usage_date: todayIso,
          model: modelId,
          input_tokens: attempt.inputTokens,
          output_tokens: attempt.outputTokens,
        });
        return NextResponse.json({ analysis: attempt.text, model: modelId, provider: 'gemini' });
      }
      lastError = attempt.detail || lastError;
      if (attempt.status === 429) {
        return NextResponse.json(
          { error: 'Cuota de Gemini alcanzada temporalmente. Intenta en unos segundos.' },
          { status: 429 }
        );
      }
    }

    if (!anthropicKey) {
      return NextResponse.json({ error: lastError }, { status: 502 });
    }
  }

  const anthropicModel =
    !wantsGemini && requestedModel ? requestedModel : process.env.GENY_MODEL?.trim() || 'claude-haiku-4-5';
  const anthropicBaseUrl = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(
    /\/$/,
    ''
  );

  const anthropicRes = await fetch(`${anthropicBaseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: anthropicModel,
      max_tokens: 900,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(35000),
  });

  if (!anthropicRes.ok) {
    return NextResponse.json(
      { error: 'No se pudo generar el análisis con IA en este momento.' },
      { status: 502 }
    );
  }

  const data = (await anthropicRes.json()) as {
    content?: Array<{ type?: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const analysis = (data.content || [])
    .filter((b) => b.type === 'text' && b.text)
    .map((b) => b.text)
    .join('')
    .trim();

  await supabase.from('ai_usage_logs').insert({
    user_id: user.id,
    usage_date: todayIso,
    model: anthropicModel,
    input_tokens: Number(data.usage?.input_tokens || 0),
    output_tokens: Number(data.usage?.output_tokens || 0),
  });

  return NextResponse.json({ analysis, model: anthropicModel, provider: 'anthropic' });
}
