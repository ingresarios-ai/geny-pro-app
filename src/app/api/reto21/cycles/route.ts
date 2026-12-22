import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, role, reto21_active_cycle')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed || !profile) {
    return NextResponse.json({ error: access.reason }, { status: 403 });
  }

  if (access.tier !== 'pro') {
    return NextResponse.json(
      {
        error: 'Los ciclos ilimitados del Reto 1K - 10K son exclusivos de Geny Lab Pro.',
        code: 'pro_required',
      },
      { status: 403 }
    );
  }

  const currentCycle = Math.max(1, Number(profile.reto21_active_cycle || 1));
  const nextCycle = currentCycle + 1;
  const db = createAdminClient() || supabase;

  const { error: profErr } = await db
    .from('profiles')
    .update({ reto21_active_cycle: nextCycle })
    .eq('id', user.id);

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  await db
    .from('user_app_state')
    .update({ reto21_closed_days: 0 })
    .eq('user_id', user.id);

  return NextResponse.json({
    ok: true,
    activeCycle: nextCycle,
  });
}
