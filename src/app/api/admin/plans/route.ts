import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { VALID_TOOL_KEYS } from '@/lib/tools';
import { RADAR_UNIVERSE_OPTIONS, slugifyPlan } from '@/lib/plans';
import type { Database } from '@/lib/database.types';

const VALID_UNIVERSES = new Set<string>(RADAR_UNIVERSE_OPTIONS.map((u) => u.key));

async function requireAdmin() {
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

  if (profile?.role !== 'admin') {
    return { error: NextResponse.json({ error: 'Solo administradores' }, { status: 403 }) };
  }
  return { supabase, user };
}

function sanitizeTools(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((v): v is string => typeof v === 'string' && VALID_TOOL_KEYS.has(v)))
  );
}

function sanitizeUniverses(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((v): v is string => typeof v === 'string' && VALID_UNIVERSES.has(v)))
  );
}

function parseMaxCycles(raw: unknown): number | null {
  if (raw === null || raw === '' || raw === 'unlimited') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

export async function GET() {
  const ctx = await requireAdmin();
  if ('error' in ctx) return ctx.error;

  const { data, error } = await ctx.supabase
    .from('membership_plans')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ plans: data || [] });
}

export async function POST(req: Request) {
  const ctx = await requireAdmin();
  if ('error' in ctx) return ctx.error;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(body.name || '').trim().slice(0, 80);
  if (!name) return NextResponse.json({ error: 'El nombre del plan es obligatorio' }, { status: 400 });

  const slug = slugifyPlan(String(body.slug || name));
  if (!slug) return NextResponse.json({ error: 'Slug inválido' }, { status: 400 });

  const { data, error } = await ctx.supabase
    .from('membership_plans')
    .insert({
      slug,
      name,
      description: String(body.description || '').trim().slice(0, 300),
      price_monthly: Math.max(0, Number(body.price_monthly) || 0),
      price_annual: Math.max(0, Number(body.price_annual) || 0),
      ghl_tag: String(body.ghl_tag || '').trim().slice(0, 120),
      ai_daily_limit: Math.max(0, Math.min(5000, Math.floor(Number(body.ai_daily_limit) || 30))),
      reto21_max_cycles: parseMaxCycles(body.reto21_max_cycles),
      allowed_tools: sanitizeTools(body.allowed_tools),
      radar_universes: sanitizeUniverses(body.radar_universes),
      is_active: body.is_active !== false,
      sort_order: Math.floor(Number(body.sort_order) || 10),
    })
    .select('*')
    .single();

  if (error) {
    const msg = error.code === '23505' ? 'Ya existe un plan con ese identificador (slug).' : error.message;
    return NextResponse.json({ error: msg }, { status: error.code === '23505' ? 409 : 500 });
  }
  return NextResponse.json({ plan: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const ctx = await requireAdmin();
  if ('error' in ctx) return ctx.error;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id || '').trim();
  if (!id) return NextResponse.json({ error: 'Falta id del plan' }, { status: 400 });

  const updates: Database['public']['Tables']['membership_plans']['Update'] = { updated_at: new Date().toISOString() };
  if (body.name !== undefined) updates.name = String(body.name || '').trim().slice(0, 80);
  if (body.description !== undefined) updates.description = String(body.description || '').trim().slice(0, 300);
  if (body.price_monthly !== undefined) updates.price_monthly = Math.max(0, Number(body.price_monthly) || 0);
  if (body.price_annual !== undefined) updates.price_annual = Math.max(0, Number(body.price_annual) || 0);
  if (body.ghl_tag !== undefined) updates.ghl_tag = String(body.ghl_tag || '').trim().slice(0, 120);
  if (body.ai_daily_limit !== undefined) {
    updates.ai_daily_limit = Math.max(0, Math.min(5000, Math.floor(Number(body.ai_daily_limit) || 0)));
  }
  if (body.reto21_max_cycles !== undefined) updates.reto21_max_cycles = parseMaxCycles(body.reto21_max_cycles);
  if (body.allowed_tools !== undefined) updates.allowed_tools = sanitizeTools(body.allowed_tools);
  if (body.radar_universes !== undefined) updates.radar_universes = sanitizeUniverses(body.radar_universes);
  if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);
  if (body.sort_order !== undefined) updates.sort_order = Math.floor(Number(body.sort_order) || 0);

  const { data, error } = await ctx.supabase
    .from('membership_plans')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ plan: data });
}

export async function DELETE(req: Request) {
  const ctx = await requireAdmin();
  if ('error' in ctx) return ctx.error;

  const url = new URL(req.url);
  const id = url.searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'Falta id del plan' }, { status: 400 });

  const { data: existing } = await ctx.supabase
    .from('membership_plans')
    .select('slug')
    .eq('id', id)
    .maybeSingle();

  if (!existing) return NextResponse.json({ error: 'Plan no encontrado' }, { status: 404 });
  if (existing.slug === 'core' || existing.slug === 'pro') {
    return NextResponse.json(
      { error: 'Los planes base Core y Pro no se pueden eliminar (puedes editarlos o desactivarlos).' },
      { status: 400 }
    );
  }

  const { error } = await ctx.supabase.from('membership_plans').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
