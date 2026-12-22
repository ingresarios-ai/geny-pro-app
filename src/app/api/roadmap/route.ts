import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';
import { resolvePlanForUser } from '@/lib/plans';
import { computeRoadmapGamification } from '@/lib/gamification';
import { VALID_AVATAR_IDS, sanitizeAlias } from '@/lib/avatars';

async function loadRoadmapState(userId: string) {
  const supabase = await createClient();
  const [
    { data: profile },
    { data: membership },
    { data: plans },
    { data: modules },
    { data: lessons },
    { data: progressRows },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('role, learning_path, last_roadmap_lesson_id, roadmap_completed_at, ranking_alias, avatar_id')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('membership_plans').select('*').order('sort_order', { ascending: true }),
    supabase
      .from('roadmap_modules')
      .select('*')
      .eq('is_published', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('roadmap_lessons')
      .select('*')
      .eq('is_published', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase.from('user_roadmap_progress').select('*').eq('user_id', userId),
  ]);

  const role = profile?.role || 'student';
  const isStaff = role === 'admin' || role === 'mentor';
  const access = evaluateMembershipAccess(profile, membership);
  const resolvedPlan = resolvePlanForUser(plans || [], membership?.plan_name, role);
  const progressMap = new Map((progressRows || []).map((p) => [p.lesson_id, p]));

  const lessonsByMod = new Map<string, typeof lessons>();
  for (const l of lessons || []) {
    const arr = lessonsByMod.get(l.module_id) || [];
    arr.push(l);
    lessonsByMod.set(l.module_id, arr);
  }

  let prevLessonCompleted = true;
  let totalAccessibleCount = 0;
  let completedAccessibleCount = 0;
  let videosWatchedCount = 0;
  let modulesCompletedCount = 0;
  let firstIncompleteUnlockedId: string | null = null;
  let lastLessonValid = false;

  const builtModules = (modules || []).map((mod) => {
    const planRestricted =
      !isStaff &&
      Array.isArray(mod.allowed_plan_slugs) &&
      mod.allowed_plan_slugs.length > 0 &&
      !mod.allowed_plan_slugs.includes(resolvedPlan.slug);

    const modLessonsRaw = lessonsByMod.get(mod.id) || [];
    const lockedByOrder = !planRestricted && !prevLessonCompleted;

    const modLessons = modLessonsRaw.map((l) => {
      const prog = progressMap.get(l.id) || null;
      const isCompleted = prog?.status === 'completed';
      const isWatched = Boolean(prog?.video_watched || isCompleted);
      const lessonLockedByOrder = !planRestricted && !prevLessonCompleted;
      if (!planRestricted && !lessonLockedByOrder && l.id === profile?.last_roadmap_lesson_id) lastLessonValid = true;
      if (!planRestricted) {
        totalAccessibleCount++;
        if (isWatched) videosWatchedCount++;
        if (isCompleted) completedAccessibleCount++;
        if (!isCompleted && !lessonLockedByOrder && !firstIncompleteUnlockedId) {
          firstIncompleteUnlockedId = l.id;
        }
        prevLessonCompleted = prevLessonCompleted && isCompleted;
      }
      return {
        id: l.id,
        moduleId: l.module_id,
        title: l.title,
        summary: l.summary,
        videoUrl: l.video_url,
        videoProvider: l.video_provider,
        durationMinutes: l.duration_minutes,
        simulatorType: l.simulator_type,
        simulatorConfig: l.simulator_config,
        sortOrder: l.sort_order,
        lockedByPlan: planRestricted,
        lockedByOrder: lessonLockedByOrder,
        progress: prog
          ? {
              status: prog.status,
              videoWatched: prog.video_watched,
              simulatorPassed: prog.simulator_passed,
              completedAt: prog.completed_at,
              lastAccessedAt: prog.last_accessed_at,
            }
          : {
              status: 'not_started',
              videoWatched: false,
              simulatorPassed: false,
              completedAt: null,
              lastAccessedAt: null,
            },
      };
    });

    const completedInMod = modLessons.filter((l) => l.progress.status === 'completed').length;
    const allCompleted = modLessons.length > 0 && completedInMod === modLessons.length;

    if (!planRestricted && modLessons.length > 0) {
      if (allCompleted) modulesCompletedCount++;
    }

    return {
      id: mod.id,
      slug: mod.slug,
      title: mod.title,
      description: mod.description,
      sortOrder: mod.sort_order,
      allowedPlanSlugs: mod.allowed_plan_slugs || [],
      lockedByPlan: planRestricted,
      lockedByOrder,
      completedCount: completedInMod,
      totalCount: modLessons.length,
      isCompleted: allCompleted,
      lessons: modLessons,
    };
  });

  const resumeLessonId =
    firstIncompleteUnlockedId || (lastLessonValid && profile?.last_roadmap_lesson_id) || null;

  let resumeLessonTitle = '';
  let resumeModuleTitle = '';
  if (resumeLessonId) {
    for (const m of builtModules) {
      const found = m.lessons.find((l) => l.id === resumeLessonId);
      if (found) {
        resumeLessonTitle = found.title;
        resumeModuleTitle = m.title;
        break;
      }
    }
  }

  const percent =
    totalAccessibleCount > 0
      ? Math.round((completedAccessibleCount / totalAccessibleCount) * 100)
      : 0;
  const isGraduated = totalAccessibleCount > 0 && completedAccessibleCount === totalAccessibleCount;
  const gamification = computeRoadmapGamification({
    videosWatched: videosWatchedCount,
    lessonsCompleted: completedAccessibleCount,
    modulesCompleted: modulesCompletedCount,
    totalLessons: totalAccessibleCount,
    isGraduated,
  });

  return {
    accessAllowed: access.allowed,
    learningPath: profile?.learning_path || null,
    rankingAlias: profile?.ranking_alias || '',
    avatarId: profile?.avatar_id || 'estratega',
    roadmapCompletedAt: profile?.roadmap_completed_at || null,
    planSlug: resolvedPlan.slug,
    planName: resolvedPlan.name,
    resumeLessonId,
    resumeLessonTitle,
    resumeModuleTitle,
    completedCount: completedAccessibleCount,
    totalCount: totalAccessibleCount,
    percent,
    isGraduated,
    gamification,
    modules: builtModules,
  };
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const { accessAllowed, ...data } = await loadRoadmapState(user.id);
  if (!accessAllowed) {
    return NextResponse.json({ error: 'Membresía inactiva' }, { status: 403 });
  }
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    learningPath?: string;
    lessonId?: string;
    alias?: string;
    avatarId?: string;
  };
  const now = new Date().toISOString();

  const prevState = await loadRoadmapState(user.id);
  if (!prevState.accessAllowed) {
    return NextResponse.json({ error: 'Membresía inactiva' }, { status: 403 });
  }

  if (body.action === 'reset_preview') {
    const { data: caller, error: callerErr } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (callerErr) return NextResponse.json({ error: callerErr.message }, { status: 500 });
    if (!caller || !['admin', 'mentor'].includes(caller.role)) {
      return NextResponse.json({ error: 'Solo administradores o mentores' }, { status: 403 });
    }

    const { error: resetProfileErr } = await supabase
      .from('profiles')
      .update({
        learning_path: null,
        last_roadmap_lesson_id: null,
        roadmap_completed_at: null,
        ranking_alias: '',
        updated_at: now,
      })
      .eq('id', user.id);

    if (resetProfileErr) {
      return NextResponse.json({ error: resetProfileErr.message }, { status: 500 });
    }

    const { error: resetProgErr } = await supabase
      .from('user_roadmap_progress')
      .update({
        status: 'not_started',
        video_watched: false,
        video_watched_at: null,
        simulator_passed: false,
        simulator_passed_at: null,
        completed_at: null,
        last_accessed_at: now,
      })
      .eq('user_id', user.id);

    if (resetProgErr) {
      return NextResponse.json({ error: resetProgErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, redirectUrl: '/?preview=v3#inicio' });
  }

  if (body.action === 'set_identity') {
    const updates: { ranking_alias?: string; avatar_id?: string; updated_at: string } = {
      updated_at: now,
    };
    if (body.alias !== undefined) {
      const cleanAlias = sanitizeAlias(body.alias);
      if (cleanAlias.length < 2) {
        return NextResponse.json(
          { error: 'Escribe un seudónimo de 2 a 24 caracteres.' },
          { status: 400 }
        );
      }
      updates.ranking_alias = cleanAlias;
    }
    if (body.avatarId !== undefined) {
      const cleanAvatar = String(body.avatarId || '').trim();
      if (!VALID_AVATAR_IDS.has(cleanAvatar)) {
        return NextResponse.json({ error: 'Avatar no válido.' }, { status: 400 });
      }
      updates.avatar_id = cleanAvatar;
    }
    if (updates.ranking_alias === undefined && updates.avatar_id === undefined) {
      return NextResponse.json({ error: 'Nada que actualizar.' }, { status: 400 });
    }
    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { accessAllowed: _a, ...data } = await loadRoadmapState(user.id);
    return NextResponse.json({ ok: true, ...data });
  }

  if (body.action === 'set_profile') {
    const learningPath = body.learningPath === 'advanced' ? 'advanced' : 'roadmap';
    const { error } = await supabase
      .from('profiles')
      .update({ learning_path: learningPath, updated_at: now })
      .eq('id', user.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { accessAllowed: _a, ...data } = await loadRoadmapState(user.id);
    return NextResponse.json({ ok: true, ...data });
  }

  const lessonId = String(body.lessonId || '').trim();
  if (!lessonId) {
    return NextResponse.json({ error: 'Falta lessonId' }, { status: 400 });
  }

  const targetMod = prevState.modules.find((m) => m.lessons.some((l) => l.id === lessonId));
  const targetLesson = targetMod?.lessons.find((l) => l.id === lessonId);
  if (!targetMod || !targetLesson) {
    return NextResponse.json({ error: 'Lección no encontrada' }, { status: 404 });
  }
  if (targetMod.lockedByPlan || targetLesson.lockedByPlan) {
    return NextResponse.json({ error: 'Este módulo pertenece a un plan superior.' }, { status: 403 });
  }
  if (targetMod.lockedByOrder || targetLesson.lockedByOrder) {
    return NextResponse.json(
      { error: 'Completa la lección anterior para desbloquear este paso.' },
      { status: 403 }
    );
  }

  const prevXp = prevState.gamification.xp;
  const prevModulesDone = prevState.gamification.modulesCompleted;

  const { data: existing, error: existingErr } = await supabase
    .from('user_roadmap_progress')
    .select('*')
    .eq('user_id', user.id)
    .eq('lesson_id', lessonId)
    .maybeSingle();

  if (existingErr) {
    return NextResponse.json({ error: existingErr.message }, { status: 500 });
  }

  if (body.action === 'touch_lesson') {
    const nextStatus = existing?.status && existing.status !== 'not_started' ? existing.status : 'watching';
    const { error: upsertErr } = await supabase.from('user_roadmap_progress').upsert(
      {
        user_id: user.id,
        lesson_id: lessonId,
        status: nextStatus,
        video_watched: existing?.video_watched ?? false,
        video_watched_at: existing?.video_watched_at ?? null,
        simulator_passed: existing?.simulator_passed ?? false,
        simulator_passed_at: existing?.simulator_passed_at ?? null,
        completed_at: existing?.completed_at ?? null,
        last_accessed_at: now,
      },
      { onConflict: 'user_id,lesson_id' }
    );
    if (upsertErr) return NextResponse.json({ error: upsertErr.message }, { status: 500 });

    const { error: profErr } = await supabase
      .from('profiles')
      .update({ last_roadmap_lesson_id: lessonId, last_active_at: now, last_module: 'ruta' })
      .eq('id', user.id);
    if (profErr) return NextResponse.json({ error: profErr.message }, { status: 500 });
  } else if (body.action === 'complete_video') {
    const nextStatus = existing?.status === 'completed' ? 'completed' : 'practicing';
    const { error: upsertErr } = await supabase.from('user_roadmap_progress').upsert(
      {
        user_id: user.id,
        lesson_id: lessonId,
        status: nextStatus,
        video_watched: true,
        video_watched_at: existing?.video_watched_at || now,
        simulator_passed: existing?.simulator_passed ?? false,
        simulator_passed_at: existing?.simulator_passed_at ?? null,
        completed_at: existing?.completed_at ?? null,
        last_accessed_at: now,
      },
      { onConflict: 'user_id,lesson_id' }
    );
    if (upsertErr) return NextResponse.json({ error: upsertErr.message }, { status: 500 });

    const { error: profErr } = await supabase
      .from('profiles')
      .update({ last_roadmap_lesson_id: lessonId, last_active_at: now, last_module: 'ruta' })
      .eq('id', user.id);
    if (profErr) return NextResponse.json({ error: profErr.message }, { status: 500 });
  } else if (body.action === 'complete_simulator') {
    const { error: upsertErr } = await supabase.from('user_roadmap_progress').upsert(
      {
        user_id: user.id,
        lesson_id: lessonId,
        status: 'completed',
        video_watched: true,
        video_watched_at: existing?.video_watched_at || now,
        simulator_passed: true,
        simulator_passed_at: existing?.simulator_passed_at || now,
        completed_at: existing?.completed_at || now,
        last_accessed_at: now,
      },
      { onConflict: 'user_id,lesson_id' }
    );
    if (upsertErr) return NextResponse.json({ error: upsertErr.message }, { status: 500 });

    const { error: profErr } = await supabase
      .from('profiles')
      .update({ last_roadmap_lesson_id: lessonId, last_active_at: now, last_module: 'ruta' })
      .eq('id', user.id);
    if (profErr) return NextResponse.json({ error: profErr.message }, { status: 500 });
  } else {
    return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
  }

  const { accessAllowed: _b, ...state } = await loadRoadmapState(user.id);
  if (state.isGraduated && !state.roadmapCompletedAt) {
    const { error: gradErr } = await supabase
      .from('profiles')
      .update({ roadmap_completed_at: now })
      .eq('id', user.id);
    if (gradErr) return NextResponse.json({ error: gradErr.message }, { status: 500 });
    state.roadmapCompletedAt = now;
  }

  const xpGained = Math.max(0, state.gamification.xp - prevXp);
  const moduleUnlocked = state.gamification.modulesCompleted > prevModulesDone;

  return NextResponse.json({
    ok: true,
    graduated: state.isGraduated,
    xpGained,
    moduleUnlocked,
    ...state,
  });
}
