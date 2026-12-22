import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import {
  AccountType,
  buildProcessedDataFromDbEntries,
  maskEmail,
  type ProcessedReto21Data,
  type RankedTrader,
  type Reto21DbRowWithProfile,
} from '@/lib/reto21';

export const maxDuration = 30;

function redactTraderForStudent(trader: RankedTrader, currentUserId: string): RankedTrader {
  const isMe = Boolean(trader.userId && trader.userId === currentUserId);
  const masked = trader.maskedEmail || maskEmail(trader.email);
  return {
    ...trader,
    email: masked,
    maskedEmail: masked,
    isCurrentUser: isMe,
    observations: isMe ? trader.observations : [],
    evidences: isMe ? trader.evidences : [],
  };
}

function redactProcessedDataForStudent(
  data: ProcessedReto21Data,
  currentUserId: string
): ProcessedReto21Data {
  return {
    [AccountType.REAL_PA]: data[AccountType.REAL_PA].map((t) =>
      redactTraderForStudent(t, currentUserId)
    ),
    [AccountType.FUNDING_TEST]: data[AccountType.FUNDING_TEST].map((t) =>
      redactTraderForStudent(t, currentUserId)
    ),
    [AccountType.DEMO]: data[AccountType.DEMO].map((t) =>
      redactTraderForStudent(t, currentUserId)
    ),
    [AccountType.UNKNOWN]: data[AccountType.UNKNOWN].map((t) =>
      redactTraderForStudent(t, currentUserId)
    ),
    traderStatsList: data.traderStatsList.map((t) =>
      redactTraderForStudent(t, currentUserId)
    ),
    overallStats: data.overallStats,
  };
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: viewerProfile }, { data: membership }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, role')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(viewerProfile, membership);
  if (!access.allowed || !viewerProfile) {
    return NextResponse.json({ error: access.reason }, { status: 403 });
  }

  const isStaff = viewerProfile.role === 'admin' || viewerProfile.role === 'mentor';
  const db = createAdminClient() || supabase;

  const [{ data: allEntries, error: entErr }, { data: allProfiles }] = await Promise.all([
    db
      .from('reto21_entries')
      .select('*')
      .order('entry_date', { ascending: true }),
    db
      .from('profiles')
      .select('id, email, full_name, ranking_alias, avatar_id, reto21_active_cycle'),
  ]);

  if (entErr) {
    return NextResponse.json({ error: entErr.message }, { status: 500 });
  }

  const profileMap = new Map(
    (allProfiles || []).map((p) => [
      p.id,
      {
        email: p.email,
        fullName: p.full_name,
        rankingAlias: p.ranking_alias || '',
        avatarId: p.avatar_id || '',
        activeCycle: Math.max(1, Number(p.reto21_active_cycle || 1)),
      },
    ])
  );

  // Pick each trader's active cycle entries (or fallback to their highest recorded cycle if active has 0 entries yet)
  const highestCycleWithData = new Map<string, number>();
  for (const row of allEntries || []) {
    const c = Number(row.cycle_number || 1);
    const prev = highestCycleWithData.get(row.user_id) || 0;
    if (c > prev) highestCycleWithData.set(row.user_id, c);
  }

  const activeEntriesByUser = new Map<string, number>();
  for (const row of allEntries || []) {
    const prof = profileMap.get(row.user_id);
    const targetCycle = prof?.activeCycle || 1;
    if (Number(row.cycle_number || 1) === targetCycle) {
      activeEntriesByUser.set(row.user_id, targetCycle);
    }
  }

  const filteredRows: Reto21DbRowWithProfile[] = [];
  for (const row of allEntries || []) {
    const targetCycle =
      activeEntriesByUser.get(row.user_id) ??
      highestCycleWithData.get(row.user_id) ??
      1;
    if (Number(row.cycle_number || 1) !== targetCycle) continue;
    const prof = profileMap.get(row.user_id);
    filteredRows.push({
      ...row,
      profileEmail: prof?.email,
      profileName: prof?.fullName,
      profileAlias: prof?.rankingAlias,
      profileAvatarId: prof?.avatarId,
    });
  }

  const rawData = buildProcessedDataFromDbEntries(filteredRows, user.id);
  const data = isStaff
    ? rawData
    : redactProcessedDataForStudent(rawData, user.id);

  const myTrader =
    data.traderStatsList.find((t) => t.userId === user.id || t.isCurrentUser) || null;

  return NextResponse.json({
    data,
    isStaff,
    currentUserId: user.id,
    myTrader,
  });
}
