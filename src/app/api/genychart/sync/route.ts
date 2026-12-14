import { NextResponse } from 'next/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { syncGenyChartFromDrive } from '@/lib/genychart';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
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

  const isAdmin = profile?.role === 'admin';
  if (!isAdmin) {
    return NextResponse.json(
      {
        error: 'GenyChart está temporalmente disponible solo para administradores.',
        code: 'genychart_admin_only',
      },
      { status: 403 }
    );
  }
  let force = false;
  try {
    const body = (await request.json()) as { force?: boolean };
    force = Boolean(body?.force) && isAdmin;
  } catch {
    force = false;
  }

  const result = await syncGenyChartFromDrive({
    userClient: supabase,
    force,
    isAdmin,
  });

  if (!result.ok && !result.skipped) {
    return NextResponse.json(
      {
        ok: false,
        error: result.reason || 'Error al sincronizar desde Drive',
        sync: result.state,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    synced: result.synced,
    skipped: result.skipped,
    reason: result.reason,
    daysUpserted: result.daysUpserted,
    barsProcessed: result.barsProcessed,
    sync: result.state,
  });
}
