'use client';

import { useState } from 'react';
import { Check, Plus, Save, Trash2 } from 'lucide-react';
import type { MembershipPlanRow } from '@/lib/database.types';
import { GENY_TOOLS } from '@/lib/tools';
import { RADAR_UNIVERSE_OPTIONS } from '@/lib/plans';

type EditablePlan = {
  id?: string;
  slug: string;
  name: string;
  description: string;
  price_monthly: number;
  price_annual: number;
  ghl_tag: string;
  ai_daily_limit: number;
  reto21_max_cycles: string; // 'unlimited' | '0' | '1' | '2' | ...
  allowed_tools: string[];
  radar_universes: string[];
  is_active: boolean;
  sort_order: number;
};

function toEditable(p: MembershipPlanRow): EditablePlan {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description || '',
    price_monthly: Number(p.price_monthly || 0),
    price_annual: Number(p.price_annual || 0),
    ghl_tag: p.ghl_tag || '',
    ai_daily_limit: Number(p.ai_daily_limit || 30),
    reto21_max_cycles: p.reto21_max_cycles === null ? 'unlimited' : String(p.reto21_max_cycles),
    allowed_tools: Array.isArray(p.allowed_tools) ? p.allowed_tools : [],
    radar_universes: Array.isArray(p.radar_universes) ? p.radar_universes : [],
    is_active: p.is_active !== false,
    sort_order: Number(p.sort_order || 0),
  };
}

function emptyPlan(): EditablePlan {
  return {
    slug: '',
    name: '',
    description: '',
    price_monthly: 49,
    price_annual: 490,
    ghl_tag: '',
    ai_daily_limit: 30,
    reto21_max_cycles: '1',
    allowed_tools: ['inicio', 'ruta', 'trading', 'dinero', 'metas', 'mentalidad', 'progreso', 'geny'],
    radar_universes: ['top10', 'etf'],
    is_active: true,
    sort_order: 10,
  };
}

export function AdminPlansClient({ initialPlans }: { initialPlans: MembershipPlanRow[] }) {
  const [plans, setPlans] = useState<MembershipPlanRow[]>(initialPlans);
  const [editing, setEditing] = useState<EditablePlan | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  function toggleTool(key: string) {
    if (!editing) return;
    const has = editing.allowed_tools.includes(key);
    setEditing({
      ...editing,
      allowed_tools: has
        ? editing.allowed_tools.filter((k) => k !== key)
        : [...editing.allowed_tools, key],
    });
  }

  function toggleUniverse(key: string) {
    if (!editing) return;
    const has = editing.radar_universes.includes(key);
    setEditing({
      ...editing,
      radar_universes: has
        ? editing.radar_universes.filter((k) => k !== key)
        : [...editing.radar_universes, key],
    });
  }

  async function savePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFeedback(null);
    try {
      const method = editing.id ? 'PATCH' : 'POST';
      const payload = {
        ...editing,
        reto21_max_cycles:
          editing.reto21_max_cycles === 'unlimited' ? null : Number(editing.reto21_max_cycles),
      };
      const res = await fetch('/api/admin/plans', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { plan?: MembershipPlanRow; error?: string };
      if (!res.ok || !json.plan) {
        setFeedback({ type: 'err', msg: json.error || 'No se pudo guardar el plan.' });
        return;
      }
      if (editing.id) {
        setPlans((prev) => prev.map((p) => (p.id === json.plan!.id ? json.plan! : p)));
      } else {
        setPlans((prev) => [...prev, json.plan!]);
      }
      setEditing(null);
      setFeedback({ type: 'ok', msg: `Plan "${json.plan.name}" guardado correctamente.` });
    } finally {
      setSaving(false);
    }
  }

  async function deletePlan(plan: MembershipPlanRow) {
    if (!window.confirm(`¿Eliminar el plan "${plan.name}"?`)) return;
    setFeedback(null);
    const res = await fetch(`/api/admin/plans?id=${encodeURIComponent(plan.id)}`, { method: 'DELETE' });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFeedback({ type: 'err', msg: json.error || 'No se pudo eliminar el plan.' });
      return;
    }
    setPlans((prev) => prev.filter((p) => p.id !== plan.id));
    setFeedback({ type: 'ok', msg: `Plan "${plan.name}" eliminado.` });
  }

  const assignableTools = GENY_TOOLS.filter((t) => t.key !== 'genychart');

  return (
    <div>
      <div className="vhead" style={{ marginTop: 0 }}>
        <div>
          <h1>Planes y Permisos</h1>
          <p>
            Crea o edita los planes de Geny Lab y define exactamente qué herramientas, universos de Radar, ciclos del Reto y cuota de IA incluye cada uno.
          </p>
        </div>
        <button type="button" className="btn sm" onClick={() => { setFeedback(null); setEditing(emptyPlan()); }}>
          <Plus size={15} /> Crear nuevo plan
        </button>
      </div>

      {feedback ? (
        <div
          className={`banner ${feedback.type === 'err' ? 'danger-banner' : ''}`}
          style={{ marginBottom: 16, borderStyle: 'solid' }}
        >
          <span>{feedback.msg}</span>
          <button type="button" className="btn sm ghost" onClick={() => setFeedback(null)}>
            Cerrar
          </button>
        </div>
      ) : null}

      {editing ? (
        <form className="panel" onSubmit={savePlan} style={{ marginBottom: 20, display: 'grid', gap: 16 }}>
          <div className="ph" style={{ marginBottom: 0 }}>
            <h2>{editing.id ? `Editar plan: ${editing.name}` : 'Nuevo plan de membresía'}</h2>
            <button type="button" className="btn sm ghost" onClick={() => setEditing(null)}>
              Cancelar
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <label className="f">
              Nombre del plan
              <input
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Ej. Geny Lab Pioneros"
              />
            </label>
            <label className="f">
              Identificador (slug)
              <input
                disabled={Boolean(editing.id)}
                value={editing.slug}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                placeholder="se-genera-solo"
              />
            </label>
            <label className="f">
              Precio mensual (USD)
              <input
                type="number"
                min={0}
                step="1"
                value={editing.price_monthly}
                onChange={(e) => setEditing({ ...editing, price_monthly: Number(e.target.value) })}
              />
            </label>
            <label className="f">
              Precio anual (USD)
              <input
                type="number"
                min={0}
                step="1"
                value={editing.price_annual}
                onChange={(e) => setEditing({ ...editing, price_annual: Number(e.target.value) })}
              />
            </label>
            <label className="f">
              Tag en GoHighLevel
              <input
                value={editing.ghl_tag}
                onChange={(e) => setEditing({ ...editing, ghl_tag: e.target.value })}
                placeholder="activa genylab core"
              />
            </label>
            <label className="f">
              Mensajes Geny IA / día
              <input
                type="number"
                min={0}
                max={5000}
                value={editing.ai_daily_limit}
                onChange={(e) => setEditing({ ...editing, ai_daily_limit: Number(e.target.value) })}
              />
            </label>
            <label className="f">
              Ciclos Reto 1K - 10K
              <select
                value={editing.reto21_max_cycles}
                onChange={(e) => setEditing({ ...editing, reto21_max_cycles: e.target.value })}
              >
                <option value="unlimited">Ilimitados</option>
                <option value="1">1 ciclo</option>
                <option value="2">2 ciclos</option>
                <option value="0">Bloqueado (no incluido)</option>
              </select>
            </label>
            <label className="f">
              Orden de visualización
              <input
                type="number"
                min={0}
                value={editing.sort_order}
                onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
              />
            </label>
          </div>

          <label className="f">
            Descripción comercial corta
            <input
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Resumen de qué incluye este plan..."
            />
          </label>

          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>
              Herramientas incluidas en este plan
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
              {assignableTools.map((tool) => {
                const checked = editing.allowed_tools.includes(tool.key);
                return (
                  <label
                    key={tool.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '9px 11px',
                      borderRadius: 10,
                      border: `1px solid ${checked ? 'rgba(140,255,46,0.5)' : 'var(--line)'}`,
                      background: checked ? 'rgba(140,255,46,0.07)' : 'var(--bg)',
                      cursor: 'pointer',
                      fontSize: 13,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTool(tool.key)}
                      style={{ accentColor: 'var(--lime)' }}
                    />
                    <span>
                      <strong>{tool.label}</strong>
                      <span className="muted" style={{ display: 'block', fontSize: 11.5 }}>
                        {tool.category}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>
              Universos de Radar permitidos
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {RADAR_UNIVERSE_OPTIONS.map((u) => {
                const checked = editing.radar_universes.includes(u.key);
                return (
                  <label
                    key={u.key}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '7px 11px',
                      borderRadius: 999,
                      border: `1px solid ${checked ? 'rgba(140,255,46,0.5)' : 'var(--line)'}`,
                      background: checked ? 'rgba(140,255,46,0.08)' : 'var(--bg)',
                      cursor: 'pointer',
                      fontSize: 12.5,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleUniverse(u.key)}
                      style={{ accentColor: 'var(--lime)' }}
                    />
                    <span>{u.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={editing.is_active}
              onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
              style={{ accentColor: 'var(--lime)' }}
            />
            <span>Plan activo (visible para asignación y reglas de acceso)</span>
          </label>

          <div className="inline" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn sm ghost" onClick={() => setEditing(null)}>
              Cancelar
            </button>
            <button type="submit" className="btn sm" disabled={saving}>
              <Save size={15} /> {saving ? 'Guardando...' : 'Guardar plan'}
            </button>
          </div>
        </form>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 16 }}>
        {plans.map((p) => {
          const isBase = p.slug === 'core' || p.slug === 'pro';
          const toolsSet = new Set(p.allowed_tools || []);
          return (
            <div className="panel" key={p.id} style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
              <div className="ph" style={{ marginBottom: 0 }}>
                <div>
                  <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {p.name}
                    <span className={`badge ${p.is_active ? 'active' : 'inactive'}`}>
                      {p.is_active ? 'Activo' : 'Inactivo'}
                    </span>
                  </h2>
                  <span className="muted" style={{ fontSize: 12 }}>
                    slug: {p.slug} · Tag GHL: {p.ghl_tag || '—'}
                  </span>
                </div>
              </div>

              <div className="inline" style={{ gap: 16 }}>
                <div>
                  <strong className="num" style={{ fontSize: 22 }}>${p.price_monthly}</strong>
                  <span className="muted" style={{ fontSize: 12 }}> / mes</span>
                </div>
                <div>
                  <strong className="num" style={{ fontSize: 18, color: 'var(--lime)' }}>${p.price_annual}</strong>
                  <span className="muted" style={{ fontSize: 12 }}> / año</span>
                </div>
              </div>

              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {p.description || 'Sin descripción'}
              </p>

              <div style={{ fontSize: 12.5, display: 'grid', gap: 4 }}>
                <div>• Geny IA: <strong>{p.ai_daily_limit}</strong> mensajes/día</div>
                <div>
                  • Reto 1K - 10K:{' '}
                  <strong>
                    {p.reto21_max_cycles === null
                      ? 'Ilimitado'
                      : p.reto21_max_cycles === 0
                        ? 'No incluido'
                        : `${p.reto21_max_cycles} ciclo(s)`}
                  </strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {assignableTools.map((t) => {
                  const ok = toolsSet.has(t.key);
                  return (
                    <span
                      key={t.key}
                      className={`badge ${ok ? 'active' : 'paused'}`}
                      style={{ opacity: ok ? 1 : 0.38, fontSize: 11 }}
                    >
                      {ok ? <Check size={10} /> : null}
                      {t.label}
                    </span>
                  );
                })}
              </div>

              <div className="inline" style={{ justifyContent: 'space-between', marginTop: 4 }}>
                <button type="button" className="btn sm" onClick={() => setEditing(toEditable(p))}>
                  Editar permisos
                </button>
                {!isBase ? (
                  <button type="button" className="btn sm ghost" onClick={() => deletePlan(p)}>
                    <Trash2 size={14} /> Eliminar
                  </button>
                ) : (
                  <span className="muted" style={{ fontSize: 11.5 }}>Plan base</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
