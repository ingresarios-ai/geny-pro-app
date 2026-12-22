import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { VALID_TOOL_KEYS } from '@/lib/tools';

const VISIT_COOLDOWN_MS = 10 * 60 * 1000;

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      tool?: unknown;
    };

    const tool = typeof body.tool === 'string' ? body.tool.trim() : '';
    if (!tool || !VALID_TOOL_KEYS.has(tool)) {
      return NextResponse.json({ error: 'Herramienta inválida' }, { status: 400 });
    }

    const [{ data: profile }, { data: membership }] = await Promise.all([
      supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
      supabase
        .from('memberships')
        .select('status, source, plan_name, expires_at, grace_until')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    if (!evaluateMembershipAccess(profile, membership).allowed) {
      return NextResponse.json({ error: 'Membresía inactiva' }, { status: 403 });
    }

    if (tool === 'genychart' && profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Solo administradores' }, { status: 403 });
    }

    // Public client telemetry only records deduplicated visits; real actions are recorded server-side.
    const eventType = 'visit' as const;

    const cutoffIso = new Date(Date.now() - VISIT_COOLDOWN_MS).toISOString();
    const { data: recent } = await supabase
      .from('tool_usage_events')
      .select('id')
      .eq('user_id', user.id)
      .eq('tool_key', tool)
      .eq('event_type', eventType)
      .gte('created_at', cutoffIso)
      .limit(1);

    if (recent && recent.length > 0) {
      return NextResponse.json({ ok: true, deduped: true });
    }

    const { error: insertErr } = await supabase.from('tool_usage_events').insert({
      user_id: user.id,
      tool_key: tool,
      event_type: eventType,
      metadata: {},
    });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    // Best-effort profile heartbeat update (non-blocking)
    try {
      await supabase
        .from('profiles')
        .update({
          last_module: tool,
          last_active_at: new Date().toISOString(),
        })
        .eq('id', user.id);
    } catch {
      // ignore non-critical heartbeat update error
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Error in POST /api/track:', err);
    return NextResponse.json({ error: 'Error interno al registrar uso' }, { status: 500 });
  }
}
