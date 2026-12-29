export type ToolKey =
  | 'geny'
  | 'ruta'
  | 'reto21'
  | 'trading'
  | 'radar'
  | 'opciones'
  | 'replay'
  | 'dinero'
  | 'metas'
  | 'mentalidad'
  | 'progreso'
  | 'inicio'
  | 'genychart';

export interface GenyToolDef {
  key: ToolKey;
  label: string;
  category: string;
  description: string;
  color: string;
  adminOnly?: boolean;
}

export const GENY_TOOLS: GenyToolDef[] = [
  {
    key: 'geny',
    label: 'Mi Geny (IA)',
    category: 'Inteligencia Artificial',
    description: 'Mentora IA conversacional y registro asistido',
    color: '#8CFF2E',
  },
  {
    key: 'ruta',
    label: 'Mapa de Ruta',
    category: 'Aprendizaje',
    description: 'Módulos guiados, micro-videos y simuladores de práctica',
    color: '#8CFF2E',
  },
  {
    key: 'reto21',
    label: 'Reto 1K - 10K',
    category: 'Disciplina',
    description: 'Reto continuo de $1K a $10K, bitácora diaria y ranking',
    color: '#F7B731',
  },
  {
    key: 'trading',
    label: 'Bitácora de Trading',
    category: 'Trading',
    description: 'Registro de operaciones, PnL y adherencia al plan',
    color: '#2B9AFF',
  },
  {
    key: 'radar',
    label: 'Radar de Mercado',
    category: 'Trading',
    description: 'Escáner de oportunidades en ETFs y acciones',
    color: '#00E5A0',
  },
  {
    key: 'opciones',
    label: 'Estrategias de Opciones',
    category: 'Trading',
    description: 'Simulador de payoff y constructor de spreads',
    color: '#A78BFA',
  },
  {
    key: 'replay',
    label: 'Market Replay',
    category: 'Trading',
    description: 'Práctica de lectura vela por vela',
    color: '#38BDF8',
  },
  {
    key: 'dinero',
    label: 'Mi Dinero',
    category: 'Finanzas',
    description: 'Control de ingresos, gastos y tasa de ahorro',
    color: '#10E88A',
  },
  {
    key: 'metas',
    label: 'Mis Metas',
    category: 'Finanzas',
    description: 'Objetivos financieros con fecha y seguimiento',
    color: '#34D399',
  },
  {
    key: 'mentalidad',
    label: 'Mi Mentalidad',
    category: 'Psicología',
    description: 'Check-ins emocionales y sesiones de mindset',
    color: '#19D3F3',
  },
  {
    key: 'progreso',
    label: 'Progreso y PEDEM',
    category: 'Seguimiento',
    description: 'Métricas globales y evolución del método PEDEM',
    color: '#F472B6',
  },
  {
    key: 'inicio',
    label: 'Inicio y Diagnóstico',
    category: 'Base',
    description: 'Guía diaria y diagnóstico inicial de perfil',
    color: '#94A3B8',
  },
  {
    key: 'genychart',
    label: 'GenyChart',
    category: 'Interno / Admin',
    description: 'Gráficos de futuros con POCs y Tastytrade',
    color: '#FBBF24',
    adminOnly: true,
  },
];

export const VALID_TOOL_KEYS = new Set<string>(GENY_TOOLS.map((t) => t.key));

const TOOL_MAP = new Map<string, GenyToolDef>(GENY_TOOLS.map((t) => [t.key, t]));

export function getToolDef(key: string): GenyToolDef | undefined {
  return TOOL_MAP.get(key);
}
