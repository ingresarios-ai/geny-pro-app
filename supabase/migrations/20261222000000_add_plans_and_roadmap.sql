-- ============================================================
-- GENY LAB — Dynamic Plans & Permissions + Interactive Roadmap
-- ============================================================

-- 1. Dynamic Membership Plans table
CREATE TABLE IF NOT EXISTS public.membership_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_monthly NUMERIC NOT NULL DEFAULT 0,
  price_annual NUMERIC NOT NULL DEFAULT 0,
  ghl_tag TEXT NOT NULL DEFAULT '',
  ai_daily_limit INTEGER NOT NULL DEFAULT 30,
  reto21_max_cycles INTEGER, -- NULL = ilimitado, 0 = bloqueado, 1 = 1 ciclo
  allowed_tools TEXT[] NOT NULL DEFAULT ARRAY['inicio','ruta','trading','dinero','metas','mentalidad','progreso','geny']::TEXT[],
  radar_universes TEXT[] NOT NULL DEFAULT ARRAY['top10','etf']::TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS membership_plans_select ON public.membership_plans;
CREATE POLICY membership_plans_select ON public.membership_plans
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS membership_plans_write ON public.membership_plans;
CREATE POLICY membership_plans_write ON public.membership_plans
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- Seed default plans
INSERT INTO public.membership_plans (
  slug, name, description, price_monthly, price_annual, ghl_tag,
  ai_daily_limit, reto21_max_cycles, allowed_tools, radar_universes, sort_order
) VALUES
  (
    'starter',
    'Geny Lab Starter',
    'Base de orden y disciplina: Mapa de Ruta inicial, bitácora, finanzas, metas y mentalidad.',
    49, 490, 'activa genylab starter',
    15, 0,
    ARRAY['inicio','ruta','trading','dinero','metas','mentalidad','progreso','geny']::TEXT[],
    ARRAY[]::TEXT[],
    1
  ),
  (
    'core',
    'Geny Lab Core',
    'Ejecución disciplinada: 1 ciclo del Reto 1K - 10K y Radar Top 10 + ETFs (20).',
    69, 690, 'activa genylab core',
    35, 1,
    ARRAY['inicio','ruta','reto21','trading','radar','dinero','metas','mentalidad','progreso','geny']::TEXT[],
    ARRAY['top10','etf']::TEXT[],
    2
  ),
  (
    'pro',
    'Geny Lab Pro',
    'Acceso total ilimitado a todas las herramientas, Reto 1K - 10K ilimitado y Radar completo.',
    99, 990, 'activa genylab pro',
    100, NULL,
    ARRAY['inicio','ruta','reto21','trading','radar','opciones','replay','dinero','metas','mentalidad','progreso','geny']::TEXT[],
    ARRAY['top10','etf','top30','top60','lista']::TEXT[],
    3
  )
ON CONFLICT (slug) DO NOTHING;

-- 2. Roadmap Modules
CREATE TABLE IF NOT EXISTS public.roadmap_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  allowed_plan_slugs TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], -- empty = todos los planes
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_roadmap_modules_order
  ON public.roadmap_modules (sort_order ASC, created_at ASC);

ALTER TABLE public.roadmap_modules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS roadmap_modules_select ON public.roadmap_modules;
CREATE POLICY roadmap_modules_select ON public.roadmap_modules
  FOR SELECT TO authenticated
  USING (is_published = true OR private.is_admin_or_mentor());

DROP POLICY IF EXISTS roadmap_modules_write ON public.roadmap_modules;
CREATE POLICY roadmap_modules_write ON public.roadmap_modules
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- 3. Roadmap Lessons (Missions: Micro-video + Simulator)
CREATE TABLE IF NOT EXISTS public.roadmap_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES public.roadmap_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  video_provider TEXT NOT NULL DEFAULT 'ghl',
  duration_minutes INTEGER NOT NULL DEFAULT 5,
  simulator_type TEXT NOT NULL DEFAULT 'quiz' CHECK (simulator_type IN ('quiz', 'scenario', 'tool_mission')),
  simulator_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_roadmap_lessons_module_order
  ON public.roadmap_lessons (module_id, sort_order ASC, created_at ASC);

ALTER TABLE public.roadmap_lessons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS roadmap_lessons_select ON public.roadmap_lessons;
CREATE POLICY roadmap_lessons_select ON public.roadmap_lessons
  FOR SELECT TO authenticated
  USING (is_published = true OR private.is_admin_or_mentor());

DROP POLICY IF EXISTS roadmap_lessons_write ON public.roadmap_lessons;
CREATE POLICY roadmap_lessons_write ON public.roadmap_lessons
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- 4. User Roadmap Progress (Exact consumption tracking)
CREATE TABLE IF NOT EXISTS public.user_roadmap_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES public.roadmap_lessons(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'watching', 'practicing', 'completed')),
  video_watched BOOLEAN NOT NULL DEFAULT false,
  video_watched_at TIMESTAMPTZ,
  simulator_passed BOOLEAN NOT NULL DEFAULT false,
  simulator_passed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_accessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roadmap_progress_user_last
  ON public.user_roadmap_progress (user_id, last_accessed_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_roadmap_progress_lesson
  ON public.user_roadmap_progress (lesson_id);

ALTER TABLE public.user_roadmap_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_roadmap_progress_select ON public.user_roadmap_progress;
CREATE POLICY user_roadmap_progress_select ON public.user_roadmap_progress
  FOR SELECT TO authenticated
  USING (((SELECT auth.uid()) = user_id) OR private.is_admin_or_mentor());

DROP POLICY IF EXISTS user_roadmap_progress_insert ON public.user_roadmap_progress;
CREATE POLICY user_roadmap_progress_insert ON public.user_roadmap_progress
  FOR INSERT TO authenticated
  WITH CHECK (((SELECT auth.uid()) = user_id) OR private.is_admin());

DROP POLICY IF EXISTS user_roadmap_progress_update ON public.user_roadmap_progress;
CREATE POLICY user_roadmap_progress_update ON public.user_roadmap_progress
  FOR UPDATE TO authenticated
  USING (((SELECT auth.uid()) = user_id) OR private.is_admin())
  WITH CHECK (((SELECT auth.uid()) = user_id) OR private.is_admin());

-- 5. Alter profiles to persist user's chosen route & exact resume lesson
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS learning_path TEXT,
  ADD COLUMN IF NOT EXISTS last_roadmap_lesson_id UUID REFERENCES public.roadmap_lessons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS roadmap_completed_at TIMESTAMPTZ;

-- 6. Seed 5 editable starter modules + 10 missions
INSERT INTO public.roadmap_modules (slug, title, description, sort_order, allowed_plan_slugs) VALUES
  ('mod-1-base', 'Módulo 1 · Tu Base y Capital', 'Configura tu punto de partida, entiende cómo funciona Geny Lab y ordena tu capital antes de operar.', 1, ARRAY[]::TEXT[]),
  ('mod-2-mentalidad', 'Módulo 2 · Mentalidad y Reglas', 'Construye disciplina emocional, define tu riesgo máximo y evita operar por impulso.', 2, ARRAY[]::TEXT[]),
  ('mod-3-mercado', 'Módulo 3 · Lectura de Mercado', 'Aprende a identificar tendencia, volatilidad y oportunidades con criterio.', 3, ARRAY[]::TEXT[]),
  ('mod-4-estrategias', 'Módulo 4 · Estrategias y Ejecución', 'Calcula riesgo/beneficio y documenta tus operaciones como un trader profesional.', 4, ARRAY['core','pro']::TEXT[]),
  ('mod-5-pedem', 'Módulo 5 · Método Diario (PEDEM y Reto)', 'Integra tu rutina de cierre diario para pasar con solidez a la Interfaz Avanzada.', 5, ARRAY['core','pro']::TEXT[])
ON CONFLICT (slug) DO NOTHING;

DO $$
DECLARE
  m1 UUID; m2 UUID; m3 UUID; m4 UUID; m5 UUID;
BEGIN
  SELECT id INTO m1 FROM public.roadmap_modules WHERE slug = 'mod-1-base';
  SELECT id INTO m2 FROM public.roadmap_modules WHERE slug = 'mod-2-mentalidad';
  SELECT id INTO m3 FROM public.roadmap_modules WHERE slug = 'mod-3-mercado';
  SELECT id INTO m4 FROM public.roadmap_modules WHERE slug = 'mod-4-estrategias';
  SELECT id INTO m5 FROM public.roadmap_modules WHERE slug = 'mod-5-pedem';

  IF m1 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.roadmap_lessons WHERE module_id = m1) THEN
    INSERT INTO public.roadmap_lessons (module_id, title, summary, video_provider, duration_minutes, simulator_type, simulator_config, sort_order) VALUES
    (m1, 'Cómo funciona Geny Lab y tu ruta diaria', 'Conoce cómo se conectan tu capital, tu mentalidad y tus operaciones en un solo lugar.', 'ghl', 4, 'quiz',
      '{"question":"¿Cuál es el objetivo principal de seguir el Mapa de Ruta antes de operar fuerte?","options":["Adivinar el precio exacto de mañana","Construir base, disciplina y proceso repetible antes de arriesgar capital","Operar la mayor cantidad de veces al día"],"correctIndex":1,"explanation":"La consistencia nace de un proceso repetible: primero entiendes tu riesgo y reglas, luego ejecutas con calma."}'::jsonb, 1),
    (m1, 'Tu capital base y regla de supervivencia', 'Aprende a separar tus gastos de vida del capital destinado a trading.', 'ghl', 5, 'tool_mission',
      '{"tool":"dinero","instruction":"Registra al menos tu ingreso principal o capital disponible en Mi Dinero y vuelve aquí para validar la misión.","checkLabel":"Ya registré mi capital base en Mi Dinero"}'::jsonb, 2);
  END IF;

  IF m2 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.roadmap_lessons WHERE module_id = m2) THEN
    INSERT INTO public.roadmap_lessons (module_id, title, summary, video_provider, duration_minutes, simulator_type, simulator_config, sort_order) VALUES
    (m2, 'El chequeo emocional antes de abrir mercado', 'Identifica en 1 minuto si estás en estado óptimo o en riesgo de FOMO/revancha.', 'ghl', 4, 'tool_mission',
      '{"tool":"mentalidad","instruction":"Abre Mentalidad y realiza tu chequeo diario de ánimo, energía y control emocional.","checkLabel":"Ya completé mi chequeo de mentalidad"}'::jsonb, 1),
    (m2, 'Escenario práctico: Gestión de riesgo por operación', 'Decide cuánto arriesgar correctamente tras una pérdida para proteger tu cuenta.', 'ghl', 5, 'scenario',
      '{"question":"Tienes una cuenta de $2,000 USD y acabas de perder 1 trade. En tu siguiente setup válido, ¿cuál es la decisión correcta?","options":["Duplicar el tamaño para recuperar rápido","Mantener tu riesgo fijo (ej. 1%–2% = $20–$40) y seguir tu plan","Entrar sin stop loss porque ya bajó demasiado"],"correctIndex":1,"explanation":"Nunca se persiguen pérdidas aumentando riesgo. Mantener un riesgo fijo protege tu cuenta y tu claridad mental."}'::jsonb, 2);
  END IF;

  IF m3 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.roadmap_lessons WHERE module_id = m3) THEN
    INSERT INTO public.roadmap_lessons (module_id, title, summary, video_provider, duration_minutes, simulator_type, simulator_config, sort_order) VALUES
    (m3, 'Cómo leer tendencia y volatilidad sin ruido', 'Distingue si el mercado favorece movimientos alcistas, bajistas o laterales.', 'ghl', 6, 'quiz',
      '{"question":"¿Qué ventaja te da revisar la tendencia en marco diario y semanal antes de operar?","options":["Te asegura ganar el 100% de los trades","Te ayuda a operar a favor del impulso principal y evitar entradas en contra","Elimina la necesidad de usar stop loss"],"correctIndex":1,"explanation":"Alinear marcos temporales aumenta la probabilidad estadística y reduce señales falsas."}'::jsonb, 1),
    (m3, 'Práctica guiada en el Radar de Mercado', 'Realiza tu primer escaneo para filtrar oportunidades de alta liquidez.', 'ghl', 5, 'tool_mission',
      '{"tool":"radar","instruction":"Entra a Radar de Mercado, elige un universo disponible y presiona Escanear para ver las oportunidades del día.","checkLabel":"Ya realicé mi primer escaneo en el Radar"}'::jsonb, 2);
  END IF;

  IF m4 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.roadmap_lessons WHERE module_id = m4) THEN
    INSERT INTO public.roadmap_lessons (module_id, title, summary, video_provider, duration_minutes, simulator_type, simulator_config, sort_order) VALUES
    (m4, 'Visualiza tu ganancia y riesgo antes de entrar', 'Usa el simulador para conocer tu pérdida máxima y punto de equilibrio antes de abrir una posición.', 'ghl', 6, 'tool_mission',
      '{"tool":"opciones","instruction":"Abre el Simulador de Opciones y revisa el gráfico de riesgo/beneficio de una estrategia.","checkLabel":"Ya probé una estrategia en el Simulador"}'::jsonb, 1),
    (m4, 'Documentación profesional en tu Bitácora', 'Anota setup, apego al plan y emoción para descubrir tus patrones reales.', 'ghl', 5, 'tool_mission',
      '{"tool":"trading","instruction":"Abre Bitácora y registra una operación (real o de simulador) incluyendo si seguiste tu plan y tu emoción.","checkLabel":"Ya documenté una operación en mi Bitácora"}'::jsonb, 2);
  END IF;

  IF m5 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.roadmap_lessons WHERE module_id = m5) THEN
    INSERT INTO public.roadmap_lessons (module_id, title, summary, video_provider, duration_minutes, simulator_type, simulator_config, sort_order) VALUES
    (m5, 'Tu ciclo semanal PEDEM', 'Planear, Ejecutar, Documentar, Evaluar y Mejorar cada semana sin improvisar.', 'ghl', 5, 'quiz',
      '{"question":"¿Qué paso del ciclo PEDEM suele saltarse la mayoría de los traders perdedores?","options":["Ejecutar órdenes","Documentar y Evaluar objetivamente sus resultados","Mirar gráficos en redes sociales"],"correctIndex":1,"explanation":"Sin documentar ni evaluar tus datos, repites los mismos errores emocionales semana tras semana."}'::jsonb, 1),
    (m5, 'Tu primera misión en el Reto 1K - 10K', 'Conecta todo lo aprendido con tu rutina de 21 días y gradúate a la Interfaz Avanzada.', 'ghl', 4, 'tool_mission',
      '{"tool":"reto21","instruction":"Entra al Reto 1K - 10K y revisa tu misión y formulario diario.","checkLabel":"Ya abrí y revisé el Reto 1K - 10K"}'::jsonb, 2);
  END IF;
END $$;
