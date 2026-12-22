export const XP_VIDEO = 50;
export const XP_SIMULATOR = 100;
export const XP_MISSION_TOTAL = XP_VIDEO + XP_SIMULATOR;
export const XP_MODULE_BONUS = 200;
export const XP_GRADUATION_BONUS = 500;

export const ROADMAP_LEVELS = [
  { level: 1, minXp: 0, title: 'Explorador' },
  { level: 2, minXp: 250, title: 'Aprendiz Disciplinado' },
  { level: 3, minXp: 600, title: 'Estratega en Formación' },
  { level: 4, minXp: 1100, title: 'Operador Consistente' },
  { level: 5, minXp: 1800, title: 'Trader Geny Lab' },
] as const;

export interface RoadmapBadge {
  id: string;
  icon: string;
  label: string;
  desc: string;
  unlocked: boolean;
}

export interface RoadmapGamification {
  xp: number;
  level: number;
  rankTitle: string;
  nextRankTitle: string | null;
  xpToNextLevel: number;
  levelPct: number;
  videosWatched: number;
  lessonsCompleted: number;
  modulesCompleted: number;
  badges: RoadmapBadge[];
}

export function computeRoadmapGamification({
  videosWatched,
  lessonsCompleted,
  modulesCompleted,
  totalLessons,
  isGraduated,
}: {
  videosWatched: number;
  lessonsCompleted: number;
  modulesCompleted: number;
  totalLessons: number;
  isGraduated: boolean;
}): RoadmapGamification {
  const xp =
    videosWatched * XP_VIDEO +
    lessonsCompleted * XP_SIMULATOR +
    modulesCompleted * XP_MODULE_BONUS +
    (isGraduated ? XP_GRADUATION_BONUS : 0);

  let current: (typeof ROADMAP_LEVELS)[number] = ROADMAP_LEVELS[0];
  let next: (typeof ROADMAP_LEVELS)[number] | null = ROADMAP_LEVELS[1] || null;
  for (let i = 0; i < ROADMAP_LEVELS.length; i++) {
    if (xp >= ROADMAP_LEVELS[i].minXp) {
      current = ROADMAP_LEVELS[i];
      next = ROADMAP_LEVELS[i + 1] || null;
    }
  }

  const levelPct = next
    ? Math.max(0, Math.min(100, Math.round(((xp - current.minXp) / Math.max(1, next.minXp - current.minXp)) * 100)))
    : 100;

  const pctTotal = totalLessons > 0 ? Math.round((lessonsCompleted / totalLessons) * 100) : 0;

  const badges: RoadmapBadge[] = [
    {
      id: 'first_video',
      icon: '🎬',
      label: 'Primer Paso',
      desc: 'Mira tu primera micro-lección en video',
      unlocked: videosWatched >= 1,
    },
    {
      id: 'first_mission',
      icon: '⚡',
      label: 'En Acción',
      desc: 'Completa tu primera misión (video + simulador)',
      unlocked: lessonsCompleted >= 1,
    },
    {
      id: 'first_module',
      icon: '🧱',
      label: 'Base Sólida',
      desc: 'Completa un módulo completo del mapa',
      unlocked: modulesCompleted >= 1,
    },
    {
      id: 'halfway',
      icon: '🔥',
      label: 'Imparable',
      desc: 'Alcanza el 50% del Mapa de Ruta',
      unlocked: totalLessons > 0 && pctTotal >= 50,
    },
    {
      id: 'graduated',
      icon: '🏆',
      label: 'Graduado Geny Lab',
      desc: 'Completa todo tu Mapa de Ruta',
      unlocked: isGraduated,
    },
  ];

  return {
    xp,
    level: current.level,
    rankTitle: current.title,
    nextRankTitle: next ? next.title : null,
    xpToNextLevel: next ? Math.max(0, next.minXp - xp) : 0,
    levelPct,
    videosWatched,
    lessonsCompleted,
    modulesCompleted,
    badges,
  };
}
