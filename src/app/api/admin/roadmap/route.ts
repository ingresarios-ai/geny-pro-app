import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { slugifyPlan } from '@/lib/plans';
import type { Database, Json } from '@/lib/database.types';

async function requireStaff(adminOnly = false) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = profile?.role || '';
  if (adminOnly ? role !== 'admin' : !['admin', 'mentor'].includes(role)) {
    return { error: NextResponse.json({ error: 'Sin permisos' }, { status: 403 }) };
  }
  return { supabase, role };
}

function normalizeSimType(raw: unknown): 'quiz' | 'scenario' | 'tool_mission' {
  if (raw === 'scenario' || raw === 'tool_mission') return raw;
  return 'quiz';
}

function validateVideoUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { ok: true, url: '' };
  if (trimmed.length > 600) {
    return { ok: false, error: 'La URL del video no puede superar 600 caracteres.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'La URL del video debe empezar con https://' };
    }
    return { ok: true, url: trimmed };
  } catch {
    return { ok: false, error: 'La URL del video debe empezar con https://' };
  }
}

export async function GET() {
  const ctx = await requireStaff(false);
  if ('error' in ctx) return ctx.error;

  const [{ data: modules }, { data: lessons }] = await Promise.all([
    ctx.supabase.from('roadmap_modules').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
    ctx.supabase.from('roadmap_lessons').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
  ]);

  return NextResponse.json({ modules: modules || [], lessons: lessons || [] });
}

export async function POST(req: Request) {
  const ctx = await requireStaff(true);
  if ('error' in ctx) return ctx.error;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const entity = body.entity === 'lesson' ? 'lesson' : 'module';

  if (entity === 'module') {
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) return NextResponse.json({ error: 'El título del módulo es obligatorio' }, { status: 400 });
    const slug = slugifyPlan(String(body.slug || title)) || `mod-${Date.now()}`;
    const planSlugs = Array.isArray(body.allowed_plan_slugs)
      ? body.allowed_plan_slugs.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [];

    const { data, error } = await ctx.supabase
      .from('roadmap_modules')
      .insert({
        slug: `${slug}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        description: String(body.description || '').trim().slice(0, 400),
        sort_order: Math.max(1, Math.floor(Number(body.sort_order) || 1)),
        allowed_plan_slugs: planSlugs,
        is_published: body.is_published !== false,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ module: data }, { status: 201 });
  }

  const moduleId = String(body.module_id || '').trim();
  const title = String(body.title || '').trim().slice(0, 140);
  if (!moduleId || !title) {
    return NextResponse.json({ error: 'Módulo y título de lección son obligatorios' }, { status: 400 });
  }

  const vidCheck = validateVideoUrl(body.video_url);
  if (!vidCheck.ok) {
    return NextResponse.json({ error: vidCheck.error }, { status: 400 });
  }

  const { data, error } = await ctx.supabase
    .from('roadmap_lessons')
    .insert({
      module_id: moduleId,
      title,
      summary: String(body.summary || '').trim().slice(0, 600),
      video_url: vidCheck.url,
      video_provider: String(body.video_provider || 'ghl').trim().slice(0, 40),
      duration_minutes: Math.max(1, Math.min(180, Math.floor(Number(body.duration_minutes) || 5))),
      simulator_type: normalizeSimType(body.simulator_type),
      simulator_config: (body.simulator_config && typeof body.simulator_config === 'object'
        ? body.simulator_config
        : {}) as Json,
      sort_order: Math.max(1, Math.floor(Number(body.sort_order) || 1)),
      is_published: body.is_published !== false,
    })
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lesson: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const ctx = await requireStaff(true);
  if ('error' in ctx) return ctx.error;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const entity = body.entity === 'lesson' ? 'lesson' : 'module';
  const id = String(body.id || '').trim();
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

  const now = new Date().toISOString();

  if (entity === 'module') {
    const updates: Database['public']['Tables']['roadmap_modules']['Update'] = { updated_at: now };
    if (body.title !== undefined) updates.title = String(body.title || '').trim().slice(0, 120);
    if (body.description !== undefined) updates.description = String(body.description || '').trim().slice(0, 400);
    if (body.sort_order !== undefined) updates.sort_order = Math.max(1, Math.floor(Number(body.sort_order) || 1));
    if (body.is_published !== undefined) updates.is_published = Boolean(body.is_published);
    if (body.allowed_plan_slugs !== undefined) {
      updates.allowed_plan_slugs = Array.isArray(body.allowed_plan_slugs)
        ? body.allowed_plan_slugs.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        : [];
    }

    const { data, error } = await ctx.supabase
      .from('roadmap_modules')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ module: data });
  }

  const updates: Database['public']['Tables']['roadmap_lessons']['Update'] = { updated_at: now };
  if (body.title !== undefined) updates.title = String(body.title || '').trim().slice(0, 140);
  if (body.summary !== undefined) updates.summary = String(body.summary || '').trim().slice(0, 600);
  if (body.video_url !== undefined) {
    const vidCheck = validateVideoUrl(body.video_url);
    if (!vidCheck.ok) {
      return NextResponse.json({ error: vidCheck.error }, { status: 400 });
    }
    updates.video_url = vidCheck.url;
  }
  if (body.video_provider !== undefined) updates.video_provider = String(body.video_provider || 'ghl').trim().slice(0, 40);
  if (body.duration_minutes !== undefined) {
    updates.duration_minutes = Math.max(1, Math.min(180, Math.floor(Number(body.duration_minutes) || 5)));
  }
  if (body.simulator_type !== undefined) updates.simulator_type = normalizeSimType(body.simulator_type);
  if (body.simulator_config !== undefined && typeof body.simulator_config === 'object') {
    updates.simulator_config = body.simulator_config as Json;
  }
  if (body.sort_order !== undefined) updates.sort_order = Math.max(1, Math.floor(Number(body.sort_order) || 1));
  if (body.is_published !== undefined) updates.is_published = Boolean(body.is_published);

  const { data, error } = await ctx.supabase
    .from('roadmap_lessons')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lesson: data });
}

export async function DELETE(req: Request) {
  const ctx = await requireStaff(true);
  if ('error' in ctx) return ctx.error;

  const url = new URL(req.url);
  const entity = url.searchParams.get('entity') === 'lesson' ? 'lesson' : 'module';
  const id = url.searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

  const table = entity === 'lesson' ? 'roadmap_lessons' : 'roadmap_modules';
  const { error } = await ctx.supabase.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
