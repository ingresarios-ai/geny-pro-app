import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { XP_SIMULATOR, XP_VIDEO } from '@/lib/gamification';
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
    supabase.from('membership_plans').select('slug, name').order('sort_order', { ascending: true }),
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
  const progByUser = new Map<string, { completed: number; watching: number; xp: number; lastAt: string | null }>();

  for (const row of progressRows || []) {
    const cur = progByUser.get(row.user_id) || { completed: 0, watching: 0, xp: 0, lastAt: null };
    if (row.video_watched || row.status === 'completed') cur.xp += XP_VIDEO;
    if (row.status === 'completed') {
      cur.completed += 1;
      cur.xp += XP_SIMULATOR;
    } else if (row.status !== 'not_started') {
      cur.watching += 1;
    }
    if (!cur.lastAt || row.last_accessed_at > cur.lastAt) cur.lastAt = row.last_accessed_at;
    progByUser.set(row.user_id, cur);
  }

  const studentProgress = (profiles || []).map((p) => {
    const stats = progByUser.get(p.id) || { completed: 0, watching: 0, xp: 0, lastAt: null };
    return {
      id: p.id,
      fullName: p.full_name || '',
      email: p.email,
      planName: memMap.get(p.id) || 'Geny Lab Pro',
      learningPath: p.learning_path,
      lastLessonTitle: p.last_roadmap_lesson_id ? lessonTitleMap.get(p.last_roadmap_lesson_id) || '—' : 'Aún no inicia',
      completedLessons: stats.completed,
      xp: stats.xp,
      isGraduated: Boolean(p.roadmap_completed_at),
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
