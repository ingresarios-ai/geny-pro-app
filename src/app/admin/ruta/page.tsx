import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { computeRoadmapGamification } from '@/lib/gamification';
import { resolvePlanForUser } from '@/lib/plans';
import { AdminRoadmapClient } from '@/components/AdminRoadmapClient';

export const dynamic = 'force-dynamic';

export default async function AdminRutaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/ruta');

  const { data: viewer } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (!viewer || !['admin', 'mentor'].includes(viewer.role)) {
    redirect('/');
  }

  const [
    { data: modules },
    { data: lessons },
    { data: plans },
    { data: profiles },
    { data: memberships },
    { data: progressRows },
  ] = await Promise.all([
    supabase.from('roadmap_modules').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
    supabase.from('roadmap_lessons').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
    supabase.from('membership_plans').select('*').order('sort_order', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name, email, role, learning_path, last_roadmap_lesson_id, roadmap_completed_at, last_active_at')
      .eq('role', 'student')
      .order('created_at', { ascending: false }),
    supabase.from('memberships').select('user_id, plan_name'),
    supabase.from('user_roadmap_progress').select('user_id, lesson_id, status, video_watched, simulator_passed, last_accessed_at'),
  ]);

  const memMap = new Map((memberships || []).map((m) => [m.user_id, m.plan_name]));
  const lessonTitleMap = new Map((lessons || []).map((l) => [l.id, l.title]));
  const publishedModules = (modules || []).filter((m) => m.is_published !== false);
  const publishedLessonsByMod = new Map<string, typeof lessons>();
  for (const l of lessons || []) {
    if (l.is_published === false) continue;
    const arr = publishedLessonsByMod.get(l.module_id) || [];
    arr.push(l);
    publishedLessonsByMod.set(l.module_id, arr);
  }

  const progByUser = new Map<
    string,
    { byLesson: Map<string, { status: string; videoWatched: boolean }>; lastAt: string | null }
  >();

  for (const row of progressRows || []) {
    const cur = progByUser.get(row.user_id) || { byLesson: new Map(), lastAt: null };
    cur.byLesson.set(row.lesson_id, {
      status: row.status,
      videoWatched: Boolean(row.video_watched || row.status === 'completed'),
    });
    if (!cur.lastAt || row.last_accessed_at > cur.lastAt) cur.lastAt = row.last_accessed_at;
    progByUser.set(row.user_id, cur);
  }

  const studentProgress = (profiles || []).map((p) => {
    const planName = memMap.get(p.id) || 'Geny Lab Pro';
    const resolvedPlan = resolvePlanForUser(plans || [], planName, p.role);
    const stats = progByUser.get(p.id) || { byLesson: new Map(), lastAt: null };

    let totalAccessible = 0;
    let completedAccessible = 0;
    let videosWatched = 0;
    let modulesCompleted = 0;

    for (const mod of publishedModules) {
      const restricted =
        Array.isArray(mod.allowed_plan_slugs) &&
        mod.allowed_plan_slugs.length > 0 &&
        !mod.allowed_plan_slugs.includes(resolvedPlan.slug);
      if (restricted) continue;

      const modLessons = publishedLessonsByMod.get(mod.id) || [];
      let completedInMod = 0;
      for (const l of modLessons) {
        totalAccessible++;
        const pr = stats.byLesson.get(l.id);
        if (pr?.videoWatched) videosWatched++;
        if (pr?.status === 'completed') {
          completedAccessible++;
          completedInMod++;
        }
      }
      if (modLessons.length > 0 && completedInMod === modLessons.length) {
        modulesCompleted++;
      }
    }

    const isGraduated = totalAccessible > 0 && completedAccessible === totalAccessible;
    const gam = computeRoadmapGamification({
      videosWatched,
      lessonsCompleted: completedAccessible,
      modulesCompleted,
      totalLessons: totalAccessible,
      isGraduated,
    });

    return {
      id: p.id,
      fullName: p.full_name || '',
      email: p.email,
      planName,
      learningPath: p.learning_path,
      lastLessonTitle: p.last_roadmap_lesson_id ? lessonTitleMap.get(p.last_roadmap_lesson_id) || '—' : 'Aún no inicia',
      completedLessons: completedAccessible,
      xp: gam.xp,
      isGraduated: Boolean(p.roadmap_completed_at || isGraduated),
      lastAccessedAt: stats.lastAt || p.last_active_at,
    };
  });

  return (
    <AdminRoadmapClient
      isAdmin={viewer.role === 'admin'}
      initialModules={modules || []}
      initialLessons={lessons || []}
      plans={plans || []}
      studentProgress={studentProgress}
    />
  );
}
