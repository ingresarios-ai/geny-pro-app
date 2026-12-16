'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Award,
  BarChart3,
  Download,
  ExternalLink,
  Layers,
  PieChart as PieChartIcon,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { GENY_TOOLS, getToolDef, type ToolKey } from '@/lib/tools';

export interface ToolAnalyticsStateMetrics {
  isDemo: boolean;
  updatedAt: string;
  diagCompleted: boolean;
  reto21ClosedDays: number;
  tradesCount: number;
  movementsCount: number;
  goalsCount: number;
  checkinsCount: number;
  mindsetSessionsCount: number;
  savedStrategiesCount: number;
  radarScansCount: number;
  ideasBuiltCount: number;
  genyMessagesCount: number;
}

export interface ToolAnalyticsUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  stage: string;
  planTier: 'core' | 'pro';
  planLabel: string;
  effectiveStatus: string;
  lastActiveAt: string | null;
  lastModule: string | null;
  stateMetrics: ToolAnalyticsStateMetrics | null;
}

export interface ToolAnalyticsEvent {
  userId: string;
  toolKey: string;
  eventType: 'visit' | 'action';
  createdAt: string;
}

type PeriodFilter = '7d' | '30d' | '90d' | 'all';
type PlanFilter = 'all' | 'pro' | 'core';
type ToolSortBy = 'users' | 'interactions';
type UserSortBy = 'uses' | 'recent' | 'name';
type SecondaryPieMode = 'area' | 'adoption' | 'plan';

interface PieSliceDatum {
  key: string;
  name: string;
  value: number;
  color: string;
  sharePct: number;
}

const CATEGORY_COLORS: Record<string, string> = {
  'Inteligencia Artificial': '#8CFF2E',
  Disciplina: '#F7B731',
  Trading: '#2B9AFF',
  Finanzas: '#10E88A',
  'Psicología': '#19D3F3',
  Seguimiento: '#F472B6',
  Base: '#94A3B8',
  'Interno / Admin': '#FBBF24',
};

const PIE_TOOLTIP_STYLE = {
  backgroundColor: '#0E151E',
  border: '1px solid #2A3846',
  borderRadius: '10px',
  color: '#E6EEF6',
  fontSize: '12.5px',
};

function renderPiePercentLabel({
  cx,
  cy,
  midAngle,
  innerRadius,
  outerRadius,
  percent,
  payload,
}: {
  cx?: number;
  cy?: number;
  midAngle?: number;
  innerRadius?: number;
  outerRadius?: number;
  percent?: number;
  payload?: { key?: string; color?: string };
}) {
  if (
    cx == null ||
    cy == null ||
    midAngle == null ||
    innerRadius == null ||
    outerRadius == null ||
    percent == null ||
    percent < 0.06
  ) {
    return null;
  }
  const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
  const x = cx + radius * Math.cos(-midAngle * (Math.PI / 180));
  const y = cy + radius * Math.sin(-midAngle * (Math.PI / 180));
  const isDarkSlice = payload?.key === 'inactive' || payload?.color === '#334155';
  return (
    <text
      x={x}
      y={y}
      fill={isDarkSlice ? '#F8FAFC' : '#070A0E'}
      fontWeight={700}
      fontSize={11.5}
      textAnchor="middle"
      dominantBaseline="central"
      pointerEvents="none"
    >
      {`${Math.round(percent * 100)}%`}
    </text>
  );
}

interface ToolUserStat {
  user: ToolAnalyticsUser;
  usesCount: number;
  visitsCount: number;
  actionsCount: number;
  lastUsedAt: string | null;
  activitySummary: string;
}

interface ToolSummaryRow {
  tool: (typeof GENY_TOOLS)[number];
  uniqueUsers: number;
  totalInteractions: number;
  adoptionPct: number;
  lastUsedAt: string | null;
  userRows: ToolUserStat[];
}

function formatDateTimeEs(iso: string | null): string {
  if (!iso) return 'Sin fecha';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sin fecha';
  return d.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function csvCell(val: string | number): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getHistoricalStateMetric(
  toolKey: ToolKey,
  st: ToolAnalyticsStateMetrics | null
): { count: number; label: string } {
  if (!st) return { count: 0, label: 'Solo visitas' };

  switch (toolKey) {
    case 'geny': {
      const n = st.genyMessagesCount;
      return { count: n, label: n > 0 ? `${n} mensaje${n === 1 ? '' : 's'} IA` : 'Sin mensajes aún' };
    }
    case 'reto21': {
      const n = st.reto21ClosedDays;
      return { count: n, label: n > 0 ? `${n} día${n === 1 ? '' : 's'} Reto` : 'Sin días cerrados' };
    }
    case 'trading': {
      const n = st.isDemo ? 0 : st.tradesCount;
      return { count: n, label: n > 0 ? `${n} op${n === 1 ? '' : 's'} registradas` : 'Sin ops propias' };
    }
    case 'radar': {
      const n = st.radarScansCount;
      return { count: n, label: n > 0 ? `${n} escaneo${n === 1 ? '' : 's'}` : 'Sin escaneos' };
    }
    case 'opciones': {
      const n = st.savedStrategiesCount + st.ideasBuiltCount;
      return {
        count: n,
        label: n > 0 ? `${st.ideasBuiltCount} ideas · ${st.savedStrategiesCount} guardadas` : 'Solo consultas',
      };
    }
    case 'replay':
      return { count: 0, label: 'Sesiones de práctica' };
    case 'dinero': {
      const n = st.isDemo ? 0 : st.movementsCount;
      return { count: n, label: n > 0 ? `${n} mov${n === 1 ? '' : 's'} propios` : 'Sin movs propios' };
    }
    case 'metas': {
      const n = st.isDemo ? 0 : st.goalsCount;
      return { count: n, label: n > 0 ? `${n} meta${n === 1 ? '' : 's'}` : 'Sin metas propias' };
    }
    case 'mentalidad': {
      const c = st.isDemo ? 0 : st.checkinsCount;
      const m = st.isDemo ? 0 : st.mindsetSessionsCount;
      const n = c + m;
      return { count: n, label: n > 0 ? `${c} check-ins · ${m} sesiones` : 'Sin check-ins propios' };
    }
    case 'progreso':
      return { count: 0, label: 'Consultas de métricas' };
    case 'inicio':
      return {
        count: st.diagCompleted ? 1 : 0,
        label: st.diagCompleted ? 'Diagnóstico completado' : 'Sin diagnóstico',
      };
    case 'genychart':
      return { count: 0, label: 'Sesiones GenyChart' };
    default:
      return { count: 0, label: 'Actividad' };
  }
}

export function AdminToolUsageClient({
  users,
  events,
}: {
  users: ToolAnalyticsUser[];
  events: ToolAnalyticsEvent[];
}) {
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');
  const [sortToolsBy, setSortToolsBy] = useState<ToolSortBy>('users');
  const [includeStaff, setIncludeStaff] = useState(false);
  const [selectedToolKey, setSelectedToolKey] = useState<ToolKey | null>(null);
  const [secondaryPieMode, setSecondaryPieMode] = useState<SecondaryPieMode>('area');
  const [userSearch, setUserSearch] = useState('');
  const [userSortBy, setUserSortBy] = useState<UserSortBy>('uses');

  const detailCardRef = useRef<HTMLDivElement>(null);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const isStaff = u.role === 'admin' || u.role === 'mentor';
      if (!includeStaff && isStaff) return false;
      if (planFilter === 'pro' && u.planTier !== 'pro') return false;
      if (planFilter === 'core' && u.planTier !== 'core') return false;
      return true;
    });
  }, [users, includeStaff, planFilter]);

  const userMap = useMemo(() => new Map(filteredUsers.map((u) => [u.id, u])), [filteredUsers]);

  const cutoffMs = useMemo(() => {
    if (period === 'all') return 0;
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
    return Date.now() - days * 86400000;
  }, [period]);

  const {
    toolRows,
    activeUsersTotal,
    totalInteractionsAll,
    avgToolsPerActiveUser,
    topTool,
  } = useMemo(() => {
    // Map<toolKey, Map<userId, { visits, actions, lastMs }>>
    const agg = new Map<
      string,
      Map<string, { visits: number; actions: number; lastMs: number; lastIso: string | null }>
    >();

    for (const tool of GENY_TOOLS) {
      agg.set(tool.key, new Map());
    }

    for (const ev of events) {
      if (!userMap.has(ev.userId)) continue;
      const evMs = Date.parse(ev.createdAt);
      if (Number.isNaN(evMs)) continue;
      if (cutoffMs > 0 && evMs < cutoffMs) continue;

      const toolBucket = agg.get(ev.toolKey);
      if (!toolBucket) continue;

      const cur = toolBucket.get(ev.userId) || {
        visits: 0,
        actions: 0,
        lastMs: 0,
        lastIso: null,
      };
      if (ev.eventType === 'visit') cur.visits += 1;
      else cur.actions += 1;

      if (evMs > cur.lastMs) {
        cur.lastMs = evMs;
        cur.lastIso = ev.createdAt;
      }
      toolBucket.set(ev.userId, cur);
    }

    // Historical state backfill when viewing "Todo el historial"
    if (period === 'all') {
      for (const u of filteredUsers) {
        for (const tool of GENY_TOOLS) {
          const hist = getHistoricalStateMetric(tool.key, u.stateMetrics);
          if (hist.count <= 0) continue;
          const toolBucket = agg.get(tool.key);
          if (!toolBucket || toolBucket.has(u.id)) continue;

          const fallbackIso = u.stateMetrics?.updatedAt || u.lastActiveAt || null;
          const fallbackMs = fallbackIso ? Date.parse(fallbackIso) : 0;
          toolBucket.set(u.id, {
            visits: 0,
            actions: hist.count,
            lastMs: Number.isNaN(fallbackMs) ? 0 : fallbackMs,
            lastIso: fallbackIso,
          });
        }
      }
    }

    const totalBaseUsers = Math.max(1, filteredUsers.length);
    const activeSet = new Set<string>();
    const userToolCount = new Map<string, number>();

    const rows: ToolSummaryRow[] = [];

    for (const tool of GENY_TOOLS) {
      const toolBucket = agg.get(tool.key)!;
      const userRows: ToolUserStat[] = [];
      let totalInteractions = 0;
      let latestMs = 0;
      let latestIso: string | null = null;

      for (const [userId, stats] of toolBucket.entries()) {
        const u = userMap.get(userId);
        if (!u) continue;
        const usesCount = stats.visits + stats.actions;
        if (usesCount <= 0) continue;

        totalInteractions += usesCount;
        activeSet.add(userId);
        userToolCount.set(userId, (userToolCount.get(userId) || 0) + 1);

        if (stats.lastMs > latestMs) {
          latestMs = stats.lastMs;
          latestIso = stats.lastIso;
        }

        const hist = getHistoricalStateMetric(tool.key, u.stateMetrics);
        const activitySummary =
          hist.count > 0
            ? hist.label
            : `${stats.visits} visita${stats.visits === 1 ? '' : 's'}${stats.actions > 0 ? ` · ${stats.actions} acc.` : ''}`;

        userRows.push({
          user: u,
          usesCount,
          visitsCount: stats.visits,
          actionsCount: stats.actions,
          lastUsedAt: stats.lastIso,
          activitySummary,
        });
      }

      if (tool.adminOnly && !includeStaff && userRows.length === 0) {
        continue;
      }

      rows.push({
        tool,
        uniqueUsers: userRows.length,
        totalInteractions,
        adoptionPct: filteredUsers.length > 0 ? Math.round((userRows.length / totalBaseUsers) * 100) : 0,
        lastUsedAt: latestIso,
        userRows,
      });
    }

    rows.sort((a, b) => {
      if (sortToolsBy === 'interactions') {
        return b.totalInteractions - a.totalInteractions || b.uniqueUsers - a.uniqueUsers;
      }
      return b.uniqueUsers - a.uniqueUsers || b.totalInteractions - a.totalInteractions;
    });

    const totalIntSum = rows.reduce((acc, r) => acc + r.totalInteractions, 0);
    const totalDistinctToolPairs = Array.from(userToolCount.values()).reduce((acc, n) => acc + n, 0);
    const avgTools = activeSet.size > 0 ? totalDistinctToolPairs / activeSet.size : 0;
    const functionalTop =
      rows.find((r) => r.uniqueUsers > 0 && r.tool.key !== 'inicio') ||
      rows.find((r) => r.uniqueUsers > 0) ||
      rows[0] ||
      null;

    return {
      toolRows: rows,
      activeUsersTotal: activeSet.size,
      totalInteractionsAll: totalIntSum,
      avgToolsPerActiveUser: avgTools,
      topTool: functionalTop,
    };
  }, [events, userMap, cutoffMs, period, filteredUsers, includeStaff, sortToolsBy]);

  const effectiveSelectedRow = useMemo(() => {
    if (selectedToolKey) {
      const explicit = toolRows.find((r) => r.tool.key === selectedToolKey);
      if (explicit) return explicit;
    }
    return topTool || toolRows[0] || null;
  }, [toolRows, selectedToolKey, topTool]);

  const maxBarValue = useMemo(() => {
    if (!toolRows.length) return 1;
    const vals = toolRows.map((r) =>
      sortToolsBy === 'interactions' ? r.totalInteractions : r.uniqueUsers
    );
    return Math.max(1, ...vals);
  }, [toolRows, sortToolsBy]);

  const { toolPieData, areaPieData, adoptionPieData, planPieData } = useMemo(() => {
    const rawTools = toolRows
      .map((r) => ({
        key: r.tool.key,
        name: r.tool.label,
        value: sortToolsBy === 'interactions' ? r.totalInteractions : r.uniqueUsers,
        color: r.tool.color,
      }))
      .filter((d) => d.value > 0);

    const toolTotal = Math.max(1, rawTools.reduce((acc, d) => acc + d.value, 0));
    const toolPie: PieSliceDatum[] = rawTools.map((d) => ({
      ...d,
      sharePct: Math.round((d.value / toolTotal) * 100),
    }));

    // By area/category
    const catUsersMap = new Map<string, Set<string>>();
    const catInteractionsMap = new Map<string, number>();
    for (const r of toolRows) {
      if (r.uniqueUsers <= 0) continue;
      const cat = r.tool.category;
      let set = catUsersMap.get(cat);
      if (!set) {
        set = new Set<string>();
        catUsersMap.set(cat, set);
      }
      for (const uRow of r.userRows) {
        set.add(uRow.user.id);
      }
      catInteractionsMap.set(cat, (catInteractionsMap.get(cat) || 0) + r.totalInteractions);
    }

    const rawAreas = Array.from(catUsersMap.entries())
      .map(([cat, userSet]) => ({
        key: cat,
        name: cat,
        value:
          sortToolsBy === 'interactions'
            ? catInteractionsMap.get(cat) || 0
            : userSet.size,
        color: CATEGORY_COLORS[cat] || '#64748B',
      }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);

    const areaTotal = Math.max(1, rawAreas.reduce((acc, d) => acc + d.value, 0));
    const areaPie: PieSliceDatum[] = rawAreas.map((d) => ({
      ...d,
      sharePct: Math.round((d.value / areaTotal) * 100),
    }));

    // Adoption
    const inactiveCount = Math.max(0, filteredUsers.length - activeUsersTotal);
    const adoptionBase = Math.max(1, activeUsersTotal + inactiveCount);
    const adoptionPie: PieSliceDatum[] =
      filteredUsers.length > 0
        ? [
            {
              key: 'active',
              name: 'Con actividad',
              value: activeUsersTotal,
              color: '#8CFF2E',
              sharePct: Math.round((activeUsersTotal / adoptionBase) * 100),
            },
            {
              key: 'inactive',
              name: 'Sin actividad aún',
              value: inactiveCount,
              color: '#334155',
              sharePct: Math.round((inactiveCount / adoptionBase) * 100),
            },
          ].filter((d) => d.value > 0)
        : [];

    // Pro vs Core across active activity
    const proUsers = new Set<string>();
    const coreUsers = new Set<string>();
    let proInteractions = 0;
    let coreInteractions = 0;
    for (const r of toolRows) {
      for (const uRow of r.userRows) {
        if (uRow.user.planTier === 'core') {
          coreUsers.add(uRow.user.id);
          coreInteractions += uRow.usesCount;
        } else {
          proUsers.add(uRow.user.id);
          proInteractions += uRow.usesCount;
        }
      }
    }
    const proVal = sortToolsBy === 'interactions' ? proInteractions : proUsers.size;
    const coreVal = sortToolsBy === 'interactions' ? coreInteractions : coreUsers.size;
    const planTotal = Math.max(1, proVal + coreVal);
    const planPie: PieSliceDatum[] = [
      {
        key: 'pro',
        name: 'Geny Lab Pro',
        value: proVal,
        color: '#8CFF2E',
        sharePct: Math.round((proVal / planTotal) * 100),
      },
      {
        key: 'core',
        name: 'Geny Lab Core',
        value: coreVal,
        color: '#00D2FF',
        sharePct: Math.round((coreVal / planTotal) * 100),
      },
    ].filter((d) => d.value > 0);

    return {
      toolPieData: toolPie,
      areaPieData: areaPie,
      adoptionPieData: adoptionPie,
      planPieData: planPie,
    };
  }, [toolRows, sortToolsBy, filteredUsers.length, activeUsersTotal]);

  const activeSecondaryPieData =
    secondaryPieMode === 'area'
      ? areaPieData
      : secondaryPieMode === 'adoption'
        ? adoptionPieData
        : planPieData;

  const secondaryPieUnit =
    secondaryPieMode === 'adoption'
      ? 'usuarios'
      : sortToolsBy === 'interactions'
        ? 'interacciones'
        : 'usuarios';

  const filteredDetailUsers = useMemo(() => {
    if (!effectiveSelectedRow) return [];
    const q = userSearch.trim().toLowerCase();
    const list = effectiveSelectedRow.userRows.filter((row) => {
      if (!q) return true;
      return (
        row.user.fullName.toLowerCase().includes(q) ||
        row.user.email.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (userSortBy === 'recent') {
        const am = a.lastUsedAt ? Date.parse(a.lastUsedAt) : 0;
        const bm = b.lastUsedAt ? Date.parse(b.lastUsedAt) : 0;
        return bm - am || b.usesCount - a.usesCount;
      }
      if (userSortBy === 'name') {
        const an = (a.user.fullName || a.user.email).toLowerCase();
        const bn = (b.user.fullName || b.user.email).toLowerCase();
        return an.localeCompare(bn, 'es');
      }
      return b.usesCount - a.usesCount || (b.lastUsedAt || '').localeCompare(a.lastUsedAt || '');
    });

    return list;
  }, [effectiveSelectedRow, userSearch, userSortBy]);

  function handleSelectTool(key: ToolKey) {
    setSelectedToolKey(key);
    if (detailCardRef.current) {
      detailCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function handleExportSummaryCsv() {
    downloadCsv(
      `geny-lab-uso-herramientas-${period}.csv`,
      ['Herramienta', 'Categoría', 'Usuarios únicos', 'Adopción %', 'Interacciones totales', 'Último uso'],
      toolRows.map((r) => [
        r.tool.label,
        r.tool.category,
        r.uniqueUsers,
        `${r.adoptionPct}%`,
        r.totalInteractions,
        r.lastUsedAt ? formatDateTimeEs(r.lastUsedAt) : 'Sin actividad',
      ])
    );
  }

  function handleExportDetailCsv() {
    if (!effectiveSelectedRow) return;
    downloadCsv(
      `geny-lab-usuarios-${effectiveSelectedRow.tool.key}-${period}.csv`,
      ['Nombre', 'Email', 'Rol', 'Plan', 'Usos en periodo', 'Visitas', 'Acciones', 'Actividad acumulada', 'Último uso'],
      filteredDetailUsers.map((r) => [
        r.user.fullName || 'Sin nombre',
        r.user.email,
        r.user.role,
        r.user.planLabel,
        r.usesCount,
        r.visitsCount,
        r.actionsCount,
        r.activitySummary,
        r.lastUsedAt ? formatDateTimeEs(r.lastUsedAt) : 'Sin fecha',
      ])
    );
  }

  const adoptionGlobalPct =
    filteredUsers.length > 0 ? Math.round((activeUsersTotal / filteredUsers.length) * 100) : 0;

  return (
    <div>
      <div className="vhead" style={{ marginTop: 0 }}>
        <div>
          <h1>Uso de Herramientas</h1>
          <p>
            Ranking general de módulos más utilizados en Geny Lab y desglose exacto de qué usuarios utilizan cada herramienta.
          </p>
        </div>

        <div className="inline">
          <button
            type="button"
            className="btn sm ghost"
            onClick={handleExportSummaryCsv}
            disabled={toolRows.length === 0}
          >
            <Download size={15} /> Exportar resumen CSV
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="panel adm-filter-bar" style={{ marginBottom: 18 }}>
        <div className="adm-filter-group">
          <span className="adm-filter-lbl">Periodo:</span>
          <div className="adm-seg">
            {(
              [
                ['7d', '7 días'],
                ['30d', '30 días'],
                ['90d', '90 días'],
                ['all', 'Todo el historial'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className={period === val ? 'active' : ''}
                onClick={() => setPeriod(val)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="adm-filter-group">
          <span className="adm-filter-lbl">Plan:</span>
          <div className="adm-seg">
            {(
              [
                ['all', 'Todos'],
                ['pro', 'Pro'],
                ['core', 'Core'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className={planFilter === val ? 'active' : ''}
                onClick={() => setPlanFilter(val)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="adm-filter-group">
          <span className="adm-filter-lbl">Ordenar por:</span>
          <div className="adm-seg">
            <button
              type="button"
              className={sortToolsBy === 'users' ? 'active' : ''}
              onClick={() => setSortToolsBy('users')}
            >
              Usuarios únicos
            </button>
            <button
              type="button"
              className={sortToolsBy === 'interactions' ? 'active' : ''}
              onClick={() => setSortToolsBy('interactions')}
            >
              Interacciones
            </button>
          </div>
        </div>

        <label className="adm-staff-toggle">
          <input
            type="checkbox"
            checked={includeStaff}
            onChange={(e) => setIncludeStaff(e.target.checked)}
          />
          <span>Incluir Admins y Mentores</span>
        </label>
      </div>

      {/* KPI Strip */}
      <div className="adm-kpis">
        <div className="adm-kpi">
          <span className="lbl">
            Herramienta #1 más usada <Award size={16} color="var(--lime)" />
          </span>
          <span className="val" style={{ fontSize: 20, color: 'var(--lime)' }}>
            {topTool && topTool.uniqueUsers > 0 ? topTool.tool.label : 'Sin datos aún'}
          </span>
          <span className="sub">
            {topTool && topTool.uniqueUsers > 0
              ? `${topTool.uniqueUsers} usuarios (${topTool.adoptionPct}% del filtro) · ${topTool.totalInteractions} usos`
              : 'Se irá llenando conforme entren los usuarios'}
          </span>
        </div>

        <div className="adm-kpi">
          <span className="lbl">
            Usuarios activos en herramientas <Users size={16} color="var(--cyan)" />
          </span>
          <span className="val" style={{ color: 'var(--cyan)' }}>
            {activeUsersTotal}
            <span className="muted" style={{ fontSize: 15 }}> / {filteredUsers.length}</span>
          </span>
          <span className="sub">{adoptionGlobalPct}% de adopción en este periodo</span>
        </div>

        <div className="adm-kpi">
          <span className="lbl">
            Interacciones registradas <Activity size={16} color="var(--profit)" />
          </span>
          <span className="val up">{totalInteractionsAll}</span>
          <span className="sub">Visitas y acciones en los módulos de Geny Lab</span>
        </div>

        <div className="adm-kpi">
          <span className="lbl">
            Herramientas / usuario activo <Layers size={16} color="var(--violet)" />
          </span>
          <span className="val" style={{ color: 'var(--violet)' }}>
            {avgToolsPerActiveUser.toFixed(1)}
          </span>
          <span className="sub">Promedio de módulos distintos por usuario</span>
        </div>
      </div>

      {/* Pie Charts Overview */}
      <div className="adm-pies-grid" style={{ marginBottom: 20 }}>
        <div className="panel">
          <div className="ph" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h2>
                <PieChartIcon size={16} style={{ verticalAlign: '-3px', marginRight: 6, color: 'var(--lime)' }} />
                Uso por Herramienta
              </h2>
              <p className="muted" style={{ fontSize: 12.5, margin: '4px 0 0' }}>
                Haz clic en cualquier porción o leyenda para ver quiénes la usan.
              </p>
            </div>
            <span className="badge paused">
              {sortToolsBy === 'interactions' ? 'Por interacciones' : 'Por usuarios únicos'}
            </span>
          </div>

          {toolPieData.length === 0 ? (
            <div className="empty" style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
              <span>Aún no hay uso registrado en este periodo.</span>
              {period !== 'all' ? (
                <button type="button" className="btn sm" onClick={() => setPeriod('all')}>
                  <Sparkles size={14} /> Ver Todo el historial
                </button>
              ) : null}
            </div>
          ) : (
            <div className="adm-pie-body">
              <div className="adm-pie-chart-wrap">
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={toolPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={88}
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                      labelLine={false}
                      label={renderPiePercentLabel}
                      onClick={(_data, idx) => {
                        const slice = toolPieData[idx];
                        if (slice) handleSelectTool(slice.key as ToolKey);
                      }}
                    >
                      {toolPieData.map((entry) => {
                        const isSel = effectiveSelectedRow?.tool.key === entry.key;
                        return (
                          <Cell
                            key={entry.key}
                            fill={entry.color}
                            stroke={isSel ? '#FFFFFF' : '#0B1117'}
                            strokeWidth={isSel ? 2.5 : 1.5}
                            style={{ cursor: 'pointer', outline: 'none' }}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip
                      contentStyle={PIE_TOOLTIP_STYLE}
                      itemStyle={{ color: '#E6EEF6' }}
                      formatter={(value, name) => [
                        `${value ?? 0} ${sortToolsBy === 'interactions' ? 'interacciones' : 'usuarios'}`,
                        String(name ?? ''),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="adm-pie-center" aria-hidden="true">
                  <strong>
                    {sortToolsBy === 'interactions' ? totalInteractionsAll : toolPieData.length}
                  </strong>
                  <span>{sortToolsBy === 'interactions' ? 'usos' : 'módulos'}</span>
                </div>
              </div>

              <div className="adm-pie-legend" aria-label="Leyenda por herramienta">
                {toolPieData.map((slice) => {
                  const isSel = effectiveSelectedRow?.tool.key === slice.key;
                  return (
                    <button
                      key={slice.key}
                      type="button"
                      className={`adm-pie-legend-item${isSel ? ' active' : ''}`}
                      onClick={() => handleSelectTool(slice.key as ToolKey)}
                    >
                      <span
                        className="adm-pie-dot"
                        style={{ background: slice.color }}
                        aria-hidden="true"
                      />
                      <span className="adm-pie-name">{slice.name}</span>
                      <span className="adm-pie-val num">
                        {slice.value} ({slice.sharePct}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="ph" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h2>Panorama Rápido</h2>
              <p className="muted" style={{ fontSize: 12.5, margin: '4px 0 0' }}>
                {secondaryPieMode === 'area'
                  ? 'Distribución del uso por área de Geny Lab.'
                  : secondaryPieMode === 'adoption'
                    ? 'Usuarios con actividad frente a usuarios sin uso.'
                    : 'Participación entre membresía Pro y Core.'}
              </p>
            </div>
            <div className="adm-seg">
              <button
                type="button"
                className={secondaryPieMode === 'area' ? 'active' : ''}
                onClick={() => setSecondaryPieMode('area')}
              >
                Por área
              </button>
              <button
                type="button"
                className={secondaryPieMode === 'adoption' ? 'active' : ''}
                onClick={() => setSecondaryPieMode('adoption')}
              >
                Adopción
              </button>
              <button
                type="button"
                className={secondaryPieMode === 'plan' ? 'active' : ''}
                onClick={() => setSecondaryPieMode('plan')}
              >
                Pro vs Core
              </button>
            </div>
          </div>

          {activeSecondaryPieData.length === 0 ? (
            <div className="empty">No hay datos suficientes para esta vista en el filtro actual.</div>
          ) : (
            <div className="adm-pie-body">
              <div className="adm-pie-chart-wrap">
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={activeSecondaryPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={88}
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                      labelLine={false}
                      label={renderPiePercentLabel}
                    >
                      {activeSecondaryPieData.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={entry.color}
                          stroke="#0B1117"
                          strokeWidth={1.5}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={PIE_TOOLTIP_STYLE}
                      itemStyle={{ color: '#E6EEF6' }}
                      formatter={(value, name) => [`${value ?? 0} ${secondaryPieUnit}`, String(name ?? '')]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="adm-pie-center" aria-hidden="true">
                  <strong>
                    {secondaryPieMode === 'adoption'
                      ? `${adoptionGlobalPct}%`
                      : secondaryPieMode === 'area'
                        ? areaPieData.length
                        : sortToolsBy === 'interactions'
                          ? totalInteractionsAll
                          : activeUsersTotal}
                  </strong>
                  <span>
                    {secondaryPieMode === 'adoption'
                      ? 'activos'
                      : secondaryPieMode === 'area'
                        ? 'áreas'
                        : sortToolsBy === 'interactions'
                          ? 'usos'
                          : 'activos'}
                  </span>
                </div>
              </div>

              <div className="adm-pie-legend" aria-label="Leyenda del panorama rápido">
                {activeSecondaryPieData.map((slice) => (
                  <div key={slice.key} className="adm-pie-legend-item static">
                    <span
                      className="adm-pie-dot"
                      style={{ background: slice.color }}
                      aria-hidden="true"
                    />
                    <span className="adm-pie-name">{slice.name}</span>
                    <span className="adm-pie-val num">
                      {slice.value} ({slice.sharePct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* General Ranking */}
      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="ph">
          <div>
            <h2>Ranking General de Herramientas</h2>
            <p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>
              Haz clic en cualquier herramienta para ver el listado completo de usuarios que la utilizan.
            </p>
          </div>
          <span className="badge paused">
            <BarChart3 size={13} /> {toolRows.length} módulos
          </span>
        </div>

        <div className="adm-tool-list">
          {toolRows.map((row, idx) => {
            const isSelected = effectiveSelectedRow?.tool.key === row.tool.key;
            const barValue =
              sortToolsBy === 'interactions' ? row.totalInteractions : row.uniqueUsers;
            const barPct = barValue > 0 ? Math.max(4, Math.round((barValue / maxBarValue) * 100)) : 0;

            return (
              <button
                key={row.tool.key}
                type="button"
                className={`adm-tool-row${isSelected ? ' selected' : ''}`}
                onClick={() => handleSelectTool(row.tool.key)}
              >
                <div className="adm-tool-head">
                  <div className="adm-tool-title-wrap">
                    <span className="adm-tool-rank">#{idx + 1}</span>
                    <div>
                      <div className="adm-tool-title">
                        <span>{row.tool.label}</span>
                        <span className="adm-cat-pill">{row.tool.category}</span>
                        {row.tool.key === 'inicio' ? (
                          <span className="adm-cat-pill">Portada</span>
                        ) : null}
                        {row.tool.adminOnly ? (
                          <span className="badge past_due">Solo Admin</span>
                        ) : null}
                      </div>
                      <div className="adm-tool-desc">{row.tool.description}</div>
                    </div>
                  </div>

                  <div className="adm-tool-metrics">
                    <div className="adm-tool-metric">
                      <strong className="num">{row.uniqueUsers}</strong>
                      <span>usuarios ({row.adoptionPct}%)</span>
                    </div>
                    <div className="adm-tool-metric">
                      <strong className="num">{row.totalInteractions}</strong>
                      <span>interacciones</span>
                    </div>
                    <div className="adm-tool-metric adm-tool-last">
                      <strong>{row.lastUsedAt ? formatDateTimeEs(row.lastUsedAt) : '—'}</strong>
                      <span>último uso</span>
                    </div>
                    <span className="adm-tool-cta">
                      {isSelected ? 'Viendo usuarios' : 'Ver usuarios →'}
                    </span>
                  </div>
                </div>

                <div className="adm-tool-bar-track">
                  <div
                    className="adm-tool-bar-fill"
                    style={{
                      width: `${barPct}%`,
                      background: row.tool.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Detailed Users Table for Selected Tool */}
      {effectiveSelectedRow ? (
        <div className="panel" ref={detailCardRef}>
          <div className="ph" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 99,
                    background: effectiveSelectedRow.tool.color,
                    display: 'inline-block',
                  }}
                />
                <h2>Usuarios que usan: {effectiveSelectedRow.tool.label}</h2>
                <span className="badge active">
                  {effectiveSelectedRow.uniqueUsers} usuario
                  {effectiveSelectedRow.uniqueUsers === 1 ? '' : 's'}
                </span>
                <span className="badge paused">
                  {effectiveSelectedRow.totalInteractions} uso
                  {effectiveSelectedRow.totalInteractions === 1 ? '' : 's'}
                </span>
              </div>
              <p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>
                {effectiveSelectedRow.tool.description} · Adopción del {effectiveSelectedRow.adoptionPct}% sobre {filteredUsers.length} usuarios filtrados.
              </p>
            </div>

            <div className="inline" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div className="adm-search-box">
                <Search size={14} />
                <input
                  type="search"
                  placeholder="Buscar nombre o email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  aria-label="Buscar usuario en herramienta"
                />
              </div>

              <select
                className="adm-select"
                value={userSortBy}
                onChange={(e) => setUserSortBy(e.target.value as UserSortBy)}
                aria-label="Ordenar usuarios"
              >
                <option value="uses">Más usos primero</option>
                <option value="recent">Más reciente primero</option>
                <option value="name">Nombre A-Z</option>
              </select>

              <button
                type="button"
                className="btn sm ghost"
                onClick={handleExportDetailCsv}
                disabled={filteredDetailUsers.length === 0}
              >
                <Download size={14} /> Exportar usuarios CSV
              </button>
            </div>
          </div>

          {filteredDetailUsers.length === 0 ? (
            <div className="empty" style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
              <span>
                {userSearch
                  ? `No se encontraron usuarios que coincidan con "${userSearch}" en ${getToolDef(effectiveSelectedRow.tool.key)?.label || effectiveSelectedRow.tool.label}.`
                  : `Aún no hay actividad registrada para ${effectiveSelectedRow.tool.label} en este periodo.`}
              </span>
              {period !== 'all' && !userSearch ? (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setPeriod('all')}
                >
                  <Sparkles size={14} /> Ver Todo el historial
                </button>
              ) : null}
            </div>
          ) : (
            <div
              className="table-wrapper"
              tabIndex={0}
              role="region"
              aria-label={`Usuarios de ${effectiveSelectedRow.tool.label}`}
            >
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Plan</th>
                    <th className="num">Usos en periodo</th>
                    <th>Actividad acumulada</th>
                    <th>Último uso</th>
                    <th style={{ textAlign: 'right' }}>Expediente</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDetailUsers.map((row) => (
                    <tr key={row.user.id}>
                      <td>
                        <div style={{ display: 'grid', gap: 2 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong>{row.user.fullName || 'Sin nombre'}</strong>
                            {row.user.role !== 'student' ? (
                              <span className="badge paused">
                                {row.user.role === 'admin' ? 'Admin' : 'Mentor'}
                              </span>
                            ) : null}
                          </div>
                          <span className="muted" style={{ fontSize: 12 }}>
                            {row.user.email}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            row.user.planTier === 'pro' ? 'active' : 'paused'
                          }`}
                        >
                          {row.user.planLabel}
                        </span>
                      </td>
                      <td className="num">
                        <strong>{row.usesCount}</strong>
                        <div className="muted" style={{ fontSize: 11 }}>
                          {row.visitsCount} vis. · {row.actionsCount} acc.
                        </div>
                      </td>
                      <td>{row.activitySummary}</td>
                      <td className="muted" style={{ fontSize: 13 }}>
                        {formatDateTimeEs(row.lastUsedAt)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          href={`/admin/alumnos/${row.user.id}`}
                          className="btn sm ghost"
                        >
                          Ver ficha <ExternalLink size={13} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      <p className="muted" style={{ fontSize: 12.5, marginTop: 14 }}>
        Las visitas por módulo (Radar, Estrategias, Replay, Reto 1K - 10K, etc.) se registran automáticamente con deduplicación cada 10 minutos por herramienta y se combinan con el historial previo guardado en Supabase.
      </p>
    </div>
  );
}
