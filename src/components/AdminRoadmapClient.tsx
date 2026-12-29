'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { NativeDialog } from '@/components/NativeDialog';
import {
  Award,
  BookOpen,
  ExternalLink,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import type { RoadmapLessonRow, RoadmapModuleRow } from '@/lib/database.types';

interface StudentProgressItem {
  id: string;
  fullName: string;
  email: string;
  planName: string;
  learningPath: string | null;
  lastLessonTitle: string;
  completedLessons: number;
  xp: number;
  isGraduated: boolean;
  lastAccessedAt: string | null;
}

interface LessonDraft {
  id?: string;
  module_id: string;
  title: string;
  summary: string;
  video_url: string;
  video_provider: string;
  duration_minutes: number;
  simulator_type: 'quiz' | 'scenario' | 'tool_mission';
  sort_order: number;
  is_published: boolean;
  // Simulator config helpers
  question: string;
  optionsText: string;
  correctIndex: number;
  explanation: string;
  tool: string;
  instruction: string;
  checkLabel: string;
}

function buildDraftFromLesson(l: RoadmapLessonRow): LessonDraft {
  const cfg = (l.simulator_config && typeof l.simulator_config === 'object' ? l.simulator_config : {}) as Record<
    string,
    unknown
  >;
  const opts = Array.isArray(cfg.options) ? cfg.options.map(String) : [];
  return {
    id: l.id,
    module_id: l.module_id,
    title: l.title,
    summary: l.summary || '',
    video_url: l.video_url || '',
    video_provider: l.video_provider || 'ghl',
    duration_minutes: l.duration_minutes || 5,
    simulator_type: (l.simulator_type === 'scenario' || l.simulator_type === 'tool_mission'
      ? l.simulator_type
      : 'quiz'),
    sort_order: l.sort_order || 1,
    is_published: l.is_published !== false,
    question: String(cfg.question || ''),
    optionsText: opts.join('\n'),
    correctIndex: Number(cfg.correctIndex || 0),
    explanation: String(cfg.explanation || ''),
    tool: String(cfg.tool || 'trading'),
    instruction: String(cfg.instruction || ''),
    checkLabel: String(cfg.checkLabel || 'Ya completé esta práctica'),
  };
}

function newLessonDraft(moduleId: string, nextOrder: number): LessonDraft {
  return {
    module_id: moduleId,
    title: '',
    summary: '',
    video_url: '',
    video_provider: 'ghl',
    duration_minutes: 5,
    simulator_type: 'quiz',
    sort_order: nextOrder,
    is_published: true,
    question: '',
    optionsText: 'Opción A\nOpción B\nOpción C',
    correctIndex: 1,
    explanation: '',
    tool: 'trading',
    instruction: '',
    checkLabel: 'Ya completé esta práctica en la herramienta',
  };
}

export function AdminRoadmapClient({
  isAdmin,
  initialModules,
  initialLessons,
  plans,
  studentProgress,
}: {
  isAdmin: boolean;
  initialModules: RoadmapModuleRow[];
  initialLessons: RoadmapLessonRow[];
  plans: Array<{ slug: string; name: string }>;
  studentProgress: StudentProgressItem[];
}) {
  const [tab, setTab] = useState<'content' | 'tracking'>('content');
  const [modules, setModules] = useState<RoadmapModuleRow[]>(initialModules);
  const [lessons, setLessons] = useState<RoadmapLessonRow[]>(initialLessons);
  const [lessonDraft, setLessonDraft] = useState<LessonDraft | null>(null);
  const [modDraft, setModDraft] = useState<{
    id?: string;
    title: string;
    description: string;
    sort_order: number;
    allowed_plan_slugs: string[];
    is_published: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [msg, setMsg] = useState<string>('');
  const [modalError, setModalError] = useState<string>('');
  const [search, setSearch] = useState('');

  const closeModModal = useCallback(() => {
    setModDraft(null);
    setModalError('');
  }, []);

  const closeLessonModal = useCallback(() => {
    setLessonDraft(null);
    setModalError('');
  }, []);

  async function handleSimulateStudent() {
    if (simulating) return;
    setSimulating(true);
    setMsg('');
    try {
      const res = await fetch('/api/roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_preview' }),
      });
      if (!res.ok) {
        const errJ = (await res.json().catch(() => ({}))) as { error?: string };
        setMsg(errJ.error || 'No se pudo reiniciar la vista de prueba.');
        setSimulating(false);
        return;
      }
      window.location.href = '/?preview=v3#inicio';
    } catch {
      setMsg('Error de conexión al preparar la simulación.');
      setSimulating(false);
    }
  }

  const totalPublishedLessons = lessons.filter((l) => l.is_published).length;

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return studentProgress;
    return studentProgress.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.lastLessonTitle.toLowerCase().includes(q)
    );
  }, [studentProgress, search]);

  const inRoadmapCount = studentProgress.filter((s) => s.learningPath === 'roadmap').length;
  const graduatedCount = studentProgress.filter((s) => s.isGraduated).length;
  const startedCount = studentProgress.filter((s) => s.completedLessons > 0).length;

  async function saveModule(e: React.FormEvent) {
    e.preventDefault();
    if (!modDraft) return;
    setSaving(true);
    setMsg('');
    setModalError('');
    try {
      const res = await fetch('/api/admin/roadmap', {
        method: modDraft.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'module', ...modDraft }),
      });
      const json = (await res.json().catch(() => ({}))) as { module?: RoadmapModuleRow; error?: string };
      if (!res.ok || !json.module) {
        setModalError(json.error || 'Error guardando módulo.');
        return;
      }
      setModules((prev) => {
        const next = modDraft.id
          ? prev.map((m) => (m.id === json.module!.id ? json.module! : m))
          : [...prev, json.module!];
        return [...next].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      });
      closeModModal();
      setMsg('Módulo guardado correctamente.');
    } catch {
      setModalError('Error de conexión al guardar el módulo.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteModule(id: string, title: string) {
    if (!window.confirm(`¿Eliminar "${title}" y todas sus misiones?`)) return;
    setMsg('');
    try {
      const res = await fetch(`/api/admin/roadmap?entity=module&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setMsg(json.error || 'No se pudo eliminar el módulo.');
        return;
      }
      setModules((prev) => prev.filter((m) => m.id !== id));
      setLessons((prev) => prev.filter((l) => l.module_id !== id));
      setMsg('Módulo eliminado.');
    } catch {
      setMsg('Error de conexión al eliminar el módulo.');
    }
  }

  async function saveLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!lessonDraft) return;
    setSaving(true);
    setMsg('');
    setModalError('');
    try {
      const simConfig =
        lessonDraft.simulator_type === 'tool_mission'
          ? {
              tool: lessonDraft.tool,
              instruction: lessonDraft.instruction,
              checkLabel: lessonDraft.checkLabel,
            }
          : {
              question: lessonDraft.question,
              options: lessonDraft.optionsText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
              correctIndex: lessonDraft.correctIndex,
              explanation: lessonDraft.explanation,
            };

      const res = await fetch('/api/admin/roadmap', {
        method: lessonDraft.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'lesson',
          id: lessonDraft.id,
          module_id: lessonDraft.module_id,
          title: lessonDraft.title,
          summary: lessonDraft.summary,
          video_url: lessonDraft.video_url,
          video_provider: lessonDraft.video_provider,
          duration_minutes: lessonDraft.duration_minutes,
          simulator_type: lessonDraft.simulator_type,
          simulator_config: simConfig,
          sort_order: lessonDraft.sort_order,
          is_published: lessonDraft.is_published,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { lesson?: RoadmapLessonRow; error?: string };
      if (!res.ok || !json.lesson) {
        setModalError(json.error || 'Error guardando lección.');
        return;
      }
      setLessons((prev) => {
        const next = lessonDraft.id
          ? prev.map((l) => (l.id === json.lesson!.id ? json.lesson! : l))
          : [...prev, json.lesson!];
        return [...next].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      });
      closeLessonModal();
      setMsg('Misión guardada correctamente.');
    } catch {
      setModalError('Error de conexión al guardar la misión.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteLesson(id: string, title: string) {
    if (!window.confirm(`¿Eliminar la misión "${title}"?`)) return;
    setMsg('');
    try {
      const res = await fetch(`/api/admin/roadmap?entity=lesson&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setMsg(json.error || 'No se pudo eliminar la misión.');
        return;
      }
      setLessons((prev) => prev.filter((l) => l.id !== id));
      setMsg('Misión eliminada.');
    } catch {
      setMsg('Error de conexión al eliminar la misión.');
    }
  }

  return (
    <div>
      <div className="vhead" style={{ marginTop: 0 }}>
        <div>
          <h1>Mapa de Ruta y Consumo</h1>
          <p>
            Administra los módulos, videos alojados en GHL u otra plataforma, simuladores y revisa exactamente en qué lección se quedó cada alumno.
          </p>
        </div>
        <div className="inline">
          <button
            type="button"
            className={`btn sm ${tab === 'content' ? '' : 'ghost'}`}
            onClick={() => setTab('content')}
          >
            <BookOpen size={14} /> Módulos y Lecciones
          </button>
          <button
            type="button"
            className={`btn sm ${tab === 'tracking' ? '' : 'ghost'}`}
            onClick={() => setTab('tracking')}
          >
            <Users size={14} /> Progreso de Alumnos
          </button>
          <button
            type="button"
            className="btn sm ghost"
            style={{ borderColor: 'rgba(140,255,46,0.45)', color: 'var(--lime)' }}
            onClick={handleSimulateStudent}
            disabled={simulating}
            title="Reinicia solo tu vista de prueba (no afecta a alumnos) para simular la elección de Novato vs Avanzado"
          >
            <RotateCcw size={14} /> {simulating ? 'Preparando…' : 'Simular alumno nuevo'}
          </button>
        </div>
      </div>

      <div className="adm-kpis">
        <div className="adm-kpi">
          <span className="lbl">Módulos / Misiones <BookOpen size={15} color="var(--lime)" /></span>
          <span className="val">{modules.length} / {totalPublishedLessons}</span>
          <span className="sub">Publicados en el Mapa de Ruta</span>
        </div>
        <div className="adm-kpi">
          <span className="lbl">Eligieron Ruta Aprendizaje <Users size={15} color="var(--cyan)" /></span>
          <span className="val" style={{ color: 'var(--cyan)' }}>{inRoadmapCount}</span>
          <span className="sub">De {studentProgress.length} alumnos totales</span>
        </div>
        <div className="adm-kpi">
          <span className="lbl">Con lecciones completadas <Video size={15} color="var(--amber)" /></span>
          <span className="val" style={{ color: 'var(--amber)' }}>{startedCount}</span>
          <span className="sub">Consumo activo registrado</span>
        </div>
        <div className="adm-kpi">
          <span className="lbl">Graduados <Award size={15} color="var(--profit)" /></span>
          <span className="val up">{graduatedCount}</span>
          <span className="sub">Completaron todo su Mapa</span>
        </div>
      </div>

      {msg ? (
        <div className="banner" style={{ marginBottom: 16, borderStyle: 'solid' }}>
          <span>{msg}</span>
          <button type="button" className="btn sm ghost" onClick={() => setMsg('')}>Cerrar</button>
        </div>
      ) : null}

      {tab === 'content' ? (
        <div style={{ display: 'grid', gap: 16 }}>
          {isAdmin ? (
            <div className="inline">
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setModalError('');
                  setLessonDraft(null);
                  setModDraft({
                    title: '',
                    description: '',
                    sort_order: modules.length + 1,
                    allowed_plan_slugs: [],
                    is_published: true,
                  });
                }}
              >
                <Plus size={15} /> Nuevo módulo
              </button>
            </div>
          ) : null}

          {modules.map((mod) => {
            const modLessons = lessons.filter((l) => l.module_id === mod.id);
            return (
              <div className="panel" key={mod.id} style={{ display: 'grid', gap: 12 }}>
                <div className="ph" style={{ marginBottom: 0, flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {mod.title}
                      <span className="badge paused">
                        {mod.allowed_plan_slugs?.length
                          ? `Planes: ${mod.allowed_plan_slugs.join(', ')}`
                          : 'Todos los planes'}
                      </span>
                      {mod.is_published === false ? (
                        <span className="badge past_due">Oculto</span>
                      ) : null}
                    </h2>
                    <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>{mod.description}</p>
                  </div>
                  {isAdmin ? (
                    <div className="inline">
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => {
                          setModalError('');
                          setLessonDraft(null);
                          setModDraft({
                            id: mod.id,
                            title: mod.title || '',
                            description: mod.description || '',
                            sort_order: Number(mod.sort_order) || 1,
                            allowed_plan_slugs: Array.isArray(mod.allowed_plan_slugs) ? mod.allowed_plan_slugs : [],
                            is_published: mod.is_published !== false,
                          });
                        }}
                      >
                        Editar módulo
                      </button>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          setModalError('');
                          setModDraft(null);
                          setLessonDraft(newLessonDraft(mod.id, modLessons.length + 1));
                        }}
                      >
                        <Plus size={14} /> Misión
                      </button>
                      <button type="button" className="btn sm ghost" onClick={() => deleteModule(mod.id, mod.title)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ) : null}
                </div>

                <div style={{ display: 'grid', gap: 8 }}>
                  {modLessons.length === 0 ? (
                    <div className="empty">Aún no hay misiones en este módulo.</div>
                  ) : (
                    modLessons.map((l) => (
                      <div
                        key={l.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: '1px solid var(--line)',
                          background: 'var(--bg)',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <strong>{l.sort_order}. {l.title}</strong>
                          {l.is_published === false ? (
                            <span className="badge past_due" style={{ marginLeft: 8 }}>Oculta</span>
                          ) : null}
                          <div className="muted" style={{ fontSize: 12 }}>
                            {l.duration_minutes} min · Video: {l.video_url ? `${l.video_provider.toUpperCase()} cargado` : 'Pendiente URL'} · Práctica: {l.simulator_type === 'tool_mission' ? 'Herramienta guiada' : l.simulator_type === 'scenario' ? 'Escenario' : 'Quiz'}
                          </div>
                        </div>
                        {isAdmin ? (
                          <div className="inline">
                            <button
                              type="button"
                              className="btn sm ghost"
                              onClick={() => {
                                setModalError('');
                                setModDraft(null);
                                setLessonDraft(buildDraftFromLesson(l));
                              }}
                            >
                              Editar
                            </button>
                            <button type="button" className="btn sm ghost" onClick={() => deleteLesson(l.id, l.title)}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="panel">
          <div className="ph" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h2>Consumo de Lecciones por Alumno</h2>
            <div className="adm-search-box">
              <Search size={14} />
              <input
                type="search"
                placeholder="Buscar alumno o lección..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrapper" tabIndex={0}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Alumno</th>
                  <th>Plan</th>
                  <th>Perfil elegido</th>
                  <th>Última lección (donde se quedó)</th>
                  <th className="num">XP</th>
                  <th className="num">Progreso</th>
                  <th>Ficha</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s) => {
                  const pct = totalPublishedLessons > 0 ? Math.round((s.completedLessons / totalPublishedLessons) * 100) : 0;
                  return (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.fullName || 'Sin nombre'}</strong>
                        <div className="muted" style={{ fontSize: 12 }}>{s.email}</div>
                      </td>
                      <td><span className="badge paused">{s.planName}</span></td>
                      <td>
                        {s.learningPath === 'roadmap' ? (
                          <span className="badge active">Aprendizaje</span>
                        ) : s.learningPath === 'advanced' ? (
                          <span className="badge paused">Avanzada</span>
                        ) : (
                          <span className="muted" style={{ fontSize: 12 }}>Sin elegir</span>
                        )}
                      </td>
                      <td>{s.lastLessonTitle}</td>
                      <td className="num"><strong style={{ color: 'var(--lime)' }}>{s.xp} XP</strong></td>
                      <td className="num">
                        <strong>{s.completedLessons}/{totalPublishedLessons}</strong>
                        <span className="muted" style={{ fontSize: 11.5 }}> ({pct}%)</span>
                      </td>
                      <td>
                        <Link href={`/admin/alumnos/${s.id}`} className="btn sm ghost">
                          Ver <ExternalLink size={13} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <NativeDialog
        open={Boolean(modDraft)}
        onClose={closeModModal}
        title={modDraft?.id ? 'Editar módulo' : 'Crear nuevo módulo'}
      >
        {modDraft ? (
          <form onSubmit={saveModule} style={{ display: 'grid', gap: 12 }}>
            {modalError ? (
              <p className="r21alert" style={{ margin: 0 }}>
                {modalError}
              </p>
            ) : null}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
              <label className="f">
                Título
                <input required value={modDraft.title} onChange={(e) => setModDraft({ ...modDraft, title: e.target.value })} />
              </label>
              <label className="f">
                Orden
                <input type="number" min={1} value={modDraft.sort_order} onChange={(e) => setModDraft({ ...modDraft, sort_order: Number(e.target.value) })} />
              </label>
            </div>
            <label className="f">
              Descripción
              <input value={modDraft.description} onChange={(e) => setModDraft({ ...modDraft, description: e.target.value })} />
            </label>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                Planes con acceso (si no marcas ninguno, todos los planes pueden verlo)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {plans.map((p) => {
                  const checked = modDraft.allowed_plan_slugs.includes(p.slug);
                  return (
                    <label key={p.slug} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setModDraft({
                            ...modDraft,
                            allowed_plan_slugs: checked
                              ? modDraft.allowed_plan_slugs.filter((s) => s !== p.slug)
                              : [...modDraft.allowed_plan_slugs, p.slug],
                          })
                        }
                      />
                      {p.name}
                    </label>
                  );
                })}
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={modDraft.is_published}
                onChange={(e) => setModDraft({ ...modDraft, is_published: e.target.checked })}
              />
              Módulo publicado (visible para alumnos)
            </label>
            <div className="inline" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn sm ghost" onClick={closeModModal}>
                Cancelar
              </button>
              <button type="submit" className="btn sm" disabled={saving}>
                <Save size={14} /> {saving ? 'Guardando...' : 'Guardar módulo'}
              </button>
            </div>
          </form>
        ) : null}
      </NativeDialog>

      <NativeDialog
        open={Boolean(lessonDraft)}
        onClose={closeLessonModal}
        title={lessonDraft?.id ? 'Editar misión' : 'Nueva misión (Video + Simulador)'}
        wide
      >
        {lessonDraft ? (
          <form onSubmit={saveLesson} style={{ display: 'grid', gap: 12 }}>
            {modalError ? (
              <p className="r21alert" style={{ margin: 0 }}>
                {modalError}
              </p>
            ) : null}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 12 }}>
              <label className="f">
                Título de la lección
                <input required value={lessonDraft.title} onChange={(e) => setLessonDraft({ ...lessonDraft, title: e.target.value })} />
              </label>
              <label className="f">
                Duración (min)
                <input type="number" min={1} max={180} value={lessonDraft.duration_minutes} onChange={(e) => setLessonDraft({ ...lessonDraft, duration_minutes: Number(e.target.value) })} />
              </label>
              <label className="f">
                Orden
                <input type="number" min={1} value={lessonDraft.sort_order} onChange={(e) => setLessonDraft({ ...lessonDraft, sort_order: Number(e.target.value) })} />
              </label>
            </div>
            <label className="f">
              Resumen breve
              <input value={lessonDraft.summary} onChange={(e) => setLessonDraft({ ...lessonDraft, summary: e.target.value })} />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
              <label className="f">
                URL del video (GHL, Vimeo, YouTube, Loom o MP4)
                <input
                  value={lessonDraft.video_url}
                  onChange={(e) => setLessonDraft({ ...lessonDraft, video_url: e.target.value })}
                  placeholder="https://..."
                />
              </label>
              <label className="f">
                Proveedor
                <select value={lessonDraft.video_provider} onChange={(e) => setLessonDraft({ ...lessonDraft, video_provider: e.target.value })}>
                  <option value="ghl">GoHighLevel (GHL)</option>
                  <option value="vimeo">Vimeo</option>
                  <option value="youtube">YouTube</option>
                  <option value="loom">Loom</option>
                  <option value="mp4">MP4 directo</option>
                </select>
              </label>
            </div>
            <label className="f">
              Tipo de simulador de práctica
              <select
                value={lessonDraft.simulator_type}
                onChange={(e) =>
                  setLessonDraft({
                    ...lessonDraft,
                    simulator_type: e.target.value as 'quiz' | 'scenario' | 'tool_mission',
                  })
                }
              >
                <option value="quiz">Quiz rápido</option>
                <option value="scenario">Escenario de decisión</option>
                <option value="tool_mission">Misión en herramienta de Geny Lab</option>
              </select>
            </label>

            {lessonDraft.simulator_type === 'tool_mission' ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <label className="f">
                  Herramienta destino
                  <select value={lessonDraft.tool} onChange={(e) => setLessonDraft({ ...lessonDraft, tool: e.target.value })}>
                    <option value="dinero">Mi Dinero</option>
                    <option value="mentalidad">Mentalidad</option>
                    <option value="radar">Radar de Mercado</option>
                    <option value="opciones">Simulador de Opciones</option>
                    <option value="trading">Bitácora de Operaciones</option>
                    <option value="replay">Market Replay</option>
                    <option value="reto21">Reto 1K - 10K</option>
                  </select>
                </label>
                <label className="f">
                  Instrucción para el alumno
                  <input value={lessonDraft.instruction} onChange={(e) => setLessonDraft({ ...lessonDraft, instruction: e.target.value })} />
                </label>
                <label className="f">
                  Texto del botón de validación
                  <input value={lessonDraft.checkLabel} onChange={(e) => setLessonDraft({ ...lessonDraft, checkLabel: e.target.value })} />
                </label>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                <label className="f">
                  Pregunta o escenario
                  <textarea value={lessonDraft.question} onChange={(e) => setLessonDraft({ ...lessonDraft, question: e.target.value })} rows={2} />
                </label>
                <label className="f">
                  Opciones (una por línea)
                  <textarea value={lessonDraft.optionsText} onChange={(e) => setLessonDraft({ ...lessonDraft, optionsText: e.target.value })} rows={3} />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
                  <label className="f">
                    Índice correcto (0 = primera)
                    <input type="number" min={0} value={lessonDraft.correctIndex} onChange={(e) => setLessonDraft({ ...lessonDraft, correctIndex: Number(e.target.value) })} />
                  </label>
                  <label className="f">
                    Explicación al responder
                    <input value={lessonDraft.explanation} onChange={(e) => setLessonDraft({ ...lessonDraft, explanation: e.target.value })} />
                  </label>
                </div>
              </div>
            )}

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={lessonDraft.is_published}
                onChange={(e) => setLessonDraft({ ...lessonDraft, is_published: e.target.checked })}
              />
              Misión publicada (visible para alumnos)
            </label>

            <div className="inline" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn sm ghost" onClick={closeLessonModal}>
                Cancelar
              </button>
              <button type="submit" className="btn sm" disabled={saving}>
                <Save size={14} /> {saving ? 'Guardando...' : 'Guardar misión'}
              </button>
            </div>
          </form>
        ) : null}
      </NativeDialog>
    </div>
  );
}
