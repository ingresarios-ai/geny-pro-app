'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  Trophy,
  TrendingUp,
  Flame,
  DollarSign,
  BarChart3,
  Users,
  Download,
  Lock,
  Unlock,
  Search,
  Sparkles,
  Plus,
  Trash2,
  Edit3,
  FileSpreadsheet,
  ExternalLink,
  X,
} from 'lucide-react';
import {
  AccountType,
  computeSingleTraderStats,
  formatCurrencyUsd,
  formatProfitFactor,
  isPositiveProfitFactor,
  maskEmail,
  processGoogleFormsCsv,
  rankTraders,
  type ProcessedReto21Data,
  type RankedTrader,
  type Reto21EntryDTO,
} from '@/lib/reto21';
const Reto21Charts = dynamic(
  () => import('@/components/reto21/Reto21Charts').then((m) => m.Reto21Charts),
  {
    ssr: false,
    loading: () => (
      <div className="empty" style={{ padding: 36 }}>
        Cargando gráficas…
      </div>
    ),
  }
);
import { Reto21RankingTable } from '@/components/reto21/Reto21RankingTable';
import { Reto21ReportModal } from '@/components/reto21/Reto21ReportModal';
import { Reto21DailyForm } from '@/components/reto21/Reto21DailyForm';

interface CycleSummary {
  cycleNumber: number;
  participations: number;
  diasOperados: number;
  totalTrades: number;
  positiveTrades: number;
  negativeTrades: number;
  netProfit: number;
  profitFactor: number;
  battingAverage: number;
  score: number;
  startDate: string | null;
  endDate: string | null;
}

interface Reto21ClientProps {
  userId: string;
  email: string;
  firstName: string;
  role: string;
  planTier: 'core' | 'pro';
  planLabel: string;
  initialActiveCycle: number;
  upgradeUrl: string;
}

const CATEGORY_TABS: string[] = [
  'General',
  AccountType.REAL_PA,
  AccountType.FUNDING_TEST,
  AccountType.DEMO,
];

function todayIso(): string {
  return new Date().toLocaleDateString('en-CA');
}

function formatMoney(num: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
}

export function Reto21Client({
  userId,
  email,
  firstName,
  role,
  planTier,
  planLabel,
  initialActiveCycle,
  upgradeUrl,
}: Reto21ClientProps) {
  const isStaff = role === 'admin' || role === 'mentor';
  const isPro = planTier === 'pro' || isStaff;

  const [mainTab, setMainTab] = useState<'today' | 'ranking' | 'analytics'>('today');
  const [activeCycle, setActiveCycle] = useState(initialActiveCycle);
  const [viewingCycle, setViewingCycle] = useState(initialActiveCycle);
  const [entries, setEntries] = useState<Reto21EntryDTO[]>([]);
  const [cycleSummaries, setCycleSummaries] = useState<CycleSummary[]>([]);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [loadingPersonal, setLoadingPersonal] = useState(true);

  const [dashboardData, setDashboardData] = useState<ProcessedReto21Data | null>(null);
  const [myCommunityTrader, setMyCommunityTrader] = useState<RankedTrader | null>(null);
  const [csvOverrideData, setCsvOverrideData] = useState<ProcessedReto21Data | null>(null);
  const [csvFileName, setCsvFileName] = useState('');
  const [loadingDash, setLoadingDash] = useState(true);
  const [dashErr, setDashErr] = useState('');

  const [activeCatTab, setActiveCatTab] = useState<string>('General');
  const [viewMode, setViewMode] = useState<'tribu' | 'admin'>('tribu');
  const [searchEmail, setSearchEmail] = useState('');
  const [searchResults, setSearchResults] = useState<RankedTrader[]>([]);
  const [searchMessage, setSearchMessage] = useState('');
  const [foundTrader, setFoundTrader] = useState<RankedTrader | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const [proModalOpen, setProModalOpen] = useState(false);
  const [newCycleModalOpen, setNewCycleModalOpen] = useState(false);
  const [cycleBusy, setCycleBusy] = useState(false);
  const [csvUploadOpen, setCsvUploadOpen] = useState(false);

  const chartsRef = useRef<HTMLDivElement>(null);
  const trackedRef = useRef(false);

  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'reto21', eventType: 'visit' }),
      keepalive: true,
    }).catch(() => {});
  }, []);

  const loadAll = useCallback(async () => {
    setLoadingPersonal(true);
    setLoadingDash(true);
    setDashErr('');
    try {
      const [entriesRes, dashRes] = await Promise.all([
        fetch('/api/reto21/entries', { cache: 'no-store' }),
        fetch('/api/reto21/dashboard', { cache: 'no-store' }),
      ]);

      if (entriesRes.ok) {
        const eJson = (await entriesRes.json()) as {
          activeCycle: number;
          entries: Reto21EntryDTO[];
          cycleSummaries: CycleSummary[];
        };
        setActiveCycle(eJson.activeCycle);
        setViewingCycle((prev) => prev || eJson.activeCycle);
        setEntries(eJson.entries || []);
        setCycleSummaries(eJson.cycleSummaries || []);
      }

      if (dashRes.ok) {
        const dJson = (await dashRes.json()) as {
          data: ProcessedReto21Data;
          myTrader?: RankedTrader | null;
        };
        setDashboardData(dJson.data);
        setMyCommunityTrader(dJson.myTrader || null);
      } else {
        const errJ = (await dashRes.json().catch(() => ({}))) as { error?: string };
        setDashErr(errJ.error || 'No se pudo cargar el dashboard de la Tribu.');
      }
    } finally {
      setLoadingPersonal(false);
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const cycleEntries = useMemo(
    () =>
      entries
        .filter((e) => e.cycleNumber === viewingCycle)
        .sort((a, b) => a.entryDate.localeCompare(b.entryDate)),
    [entries, viewingCycle]
  );

  const existingForSelectedDate = useMemo(
    () => cycleEntries.find((e) => e.entryDate === selectedDate) || null,
    [cycleEntries, selectedDate]
  );

  const myCycleStats = useMemo(() => {
    if (viewingCycle === activeCycle && myCommunityTrader) {
      return myCommunityTrader;
    }
    const raw = computeSingleTraderStats(cycleEntries, {
      userId,
      email,
      displayName: firstName,
      cycleNumber: viewingCycle,
      isCurrentUser: true,
    });
    if (!raw) return null;
    return rankTraders([raw])[0] || null;
  }, [viewingCycle, activeCycle, myCommunityTrader, cycleEntries, userId, email, firstName]);

  const effectiveDashboard = csvOverrideData || dashboardData;

  const activeTraders = useMemo(() => {
    if (!effectiveDashboard) return [];
    return activeCatTab === 'General'
      ? effectiveDashboard.traderStatsList
      : effectiveDashboard[activeCatTab as AccountType] || [];
  }, [effectiveDashboard, activeCatTab]);

  const { stats, sentimentData, participationData } = useMemo(() => {
    const totalGains = activeTraders.reduce((acc, t) => acc + t.totalGains, 0);
    const totalLosses = activeTraders.reduce((acc, t) => acc + t.totalLosses, 0);
    const totalPositive = activeTraders.reduce((acc, t) => acc + t.positiveTrades, 0);
    const totalNegative = activeTraders.reduce((acc, t) => acc + t.negativeTrades, 0);
    const totalTrades = activeTraders.reduce((acc, t) => acc + t.totalTrades, 0);
    const totalTraders = activeTraders.length;
    const netProfit = totalGains - totalLosses;
    const profitFactor =
      totalLosses > 0 ? totalGains / totalLosses : totalGains > 0 ? Infinity : 0;
    const battingAverage = totalTrades > 0 ? totalPositive / totalTrades : 0;
    const avgPL = totalTrades > 0 ? netProfit / totalTrades : 0;

    const sentDist: Record<string, number> = {};
    for (const trader of activeTraders) {
      Object.entries(trader.sentiments || {}).forEach(([s, c]) => {
        sentDist[s] = (sentDist[s] || 0) + c;
      });
    }
    const sentimentData = Object.entries(sentDist)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    const partDist: Record<number, number> = {};
    for (const trader of activeTraders) {
      const days = trader.participations;
      partDist[days] = (partDist[days] || 0) + 1;
    }
    const participationData = Object.entries(partDist)
      .map(([days, traders]) => ({
        days: `${days} día${parseInt(days, 10) === 1 ? '' : 's'}`,
        traders,
      }))
      .sort((a, b) => parseInt(b.days, 10) - parseInt(a.days, 10));

    return {
      stats: {
        totalGains,
        totalLosses,
        totalPositive,
        totalNegative,
        totalTrades,
        totalTraders,
        netProfit,
        profitFactor,
        battingAverage,
        avgPL,
      },
      sentimentData,
      participationData,
    };
  }, [activeTraders]);

  function handleSavedEntry(saved: Reto21EntryDTO) {
    setEntries((prev) => {
      const filtered = prev.filter(
        (x) => !(x.cycleNumber === saved.cycleNumber && x.entryDate === saved.entryDate)
      );
      return [...filtered, saved];
    });
    void loadAll();
  }

  async function handleDeleteEntry(id: string, entryDate: string) {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`¿Eliminar el reporte del ${entryDate}? Esta acción no se puede deshacer.`)
    ) {
      return;
    }
    const res = await fetch(`/api/reto21/entries?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await loadAll();
    }
  }

  async function handleStartNewCycle() {
    if (!isPro) {
      setProModalOpen(true);
      return;
    }
    setCycleBusy(true);
    try {
      const res = await fetch('/api/reto21/cycles', { method: 'POST' });
      const json = (await res.json()) as { ok?: boolean; activeCycle?: number; error?: string };
      if (res.ok && json.activeCycle) {
        setActiveCycle(json.activeCycle);
        setViewingCycle(json.activeCycle);
        setSelectedDate(todayIso());
        setNewCycleModalOpen(false);
        await loadAll();
      } else {
        setDashErr(json.error || 'No se pudo iniciar un nuevo ciclo.');
      }
    } finally {
      setCycleBusy(false);
    }
  }

  function handleSearchTrader() {
    if (!effectiveDashboard) return;
    const q = searchEmail.trim().toLowerCase();
    if (!q) {
      setSearchMessage('Ingresa un correo o parte del correo para buscar.');
      setSearchResults([]);
      return;
    }
    const matched = effectiveDashboard.traderStatsList.filter((t) =>
      t.email.toLowerCase().includes(q)
    );
    if (matched.length === 0) {
      setSearchResults([]);
      setSearchMessage('Trader no encontrado en este corte.');
    } else if (matched.length === 1) {
      setFoundTrader(matched[0]);
      setSearchResults([]);
      setSearchMessage('');
    } else {
      setSearchResults(matched);
      setSearchMessage(`Se encontraron ${matched.length} coincidencias:`);
    }
  }

  function handleCsvFile(file: File) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = String(ev.target?.result || '');
        const parsed = processGoogleFormsCsv(text);
        setCsvOverrideData(parsed);
        setCsvFileName(file.name);
        setCsvUploadOpen(false);
        setDashErr('');
      } catch (err) {
        setDashErr(err instanceof Error ? err.message : 'No se pudo leer el archivo CSV.');
      }
    };
    reader.readAsText(file);
  }

  async function handleDownloadPdf() {
    if (!effectiveDashboard) return;
    setIsDownloadingPdf(true);
    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');
      const { default: html2canvas } = await import('html2canvas');

      const effectiveMode = isStaff ? viewMode : 'tribu';
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });
      const pageHeight = doc.internal.pageSize.getHeight();
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 15;
      let yPos = 18;

      doc.setFontSize(18);
      doc.text(
        `Reporte de Rendimiento - Reto 1K - 10K (${effectiveMode === 'tribu' ? 'Modo Tribu' : 'Modo Admin'})`,
        margin,
        yPos
      );
      yPos += 10;

      doc.setFontSize(10.5);
      doc.text(
        `Fuente: ${csvFileName || 'Plataforma Geny Lab en vivo'} · Categoría: ${activeCatTab}`,
        margin,
        yPos
      );
      yPos += 8;
      doc.text(
        `Traders: ${stats.totalTraders}  |  Trades: ${stats.totalTrades.toLocaleString()}  |  Profit Factor: ${formatProfitFactor(
          stats.profitFactor,
          stats.totalGains,
          stats.totalLosses
        )}`,
        margin,
        yPos
      );
      yPos += 10;

      let finalY = yPos;
      if (chartsRef.current) {
        const canvas = await html2canvas(chartsRef.current, {
          backgroundColor: '#070A0E',
          scale: 2,
        });
        const imgData = canvas.toDataURL('image/png');
        const imgWidth = pageWidth - margin * 2;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        if (yPos + imgHeight > pageHeight - margin) {
          doc.addPage();
          yPos = margin;
        }
        doc.addImage(imgData, 'PNG', margin, yPos, imgWidth, imgHeight);
        finalY = yPos + imgHeight + 10;
      }

      const tableData = activeTraders.map((t) => [
        t.rank,
        effectiveMode === 'tribu' ? t.maskedEmail || maskEmail(t.email) : t.email,
        t.accountType || 'Desconocido',
        `${(t.score * 100).toFixed(2)}%`,
        t.diasOperados,
        t.totalTrades,
        formatProfitFactor(t.profitFactor, t.totalGains, t.totalLosses),
        `${(t.battingAverage * 100).toFixed(1)}%`,
        formatCurrencyUsd(t.avgPL),
      ]);

      autoTable(doc, {
        head: [
          [
            'Rank',
            'Trader',
            'Categoría',
            'Score',
            'Días Operados',
            'Trades',
            'Profit Factor',
            'Avg. Bateo',
            'P/G Promedio',
          ],
        ],
        body: tableData,
        startY: finalY,
        margin: { left: margin, right: margin },
        headStyles: { fillColor: [22, 163, 74] },
      });

      doc.save(`Reporte-Reto21-${activeCatTab}-${effectiveMode}.pdf`);
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  function handleDownloadCsv() {
    const effectiveMode = isStaff ? viewMode : 'tribu';
    const headers = [
      'Rank',
      'Trader/Email',
      'Categoria',
      'Score',
      'Dias Operados',
      'Reportes Totales',
      'Trades Totales',
      'Trades Positivos',
      'Trades Negativos',
      'Profit Factor',
      'Avg. Bateo (%)',
      'P/G Promedio (USD)',
      'Ganancias Totales (USD)',
      'Perdidas Totales (USD)',
    ];

    const rows = activeTraders.map((t) => [
      t.rank,
      effectiveMode === 'tribu' ? t.maskedEmail || maskEmail(t.email) : t.email,
      t.accountType || 'Desconocido',
      `${(t.score * 100).toFixed(2)}%`,
      t.diasOperados,
      t.participations,
      t.totalTrades,
      t.positiveTrades,
      t.negativeTrades,
      t.profitFactor !== null && Number.isFinite(t.profitFactor)
        ? t.profitFactor.toFixed(4)
        : t.totalGains > 0 && t.totalLosses === 0
          ? 'Infinity'
          : '0.0000',
      (t.battingAverage * 100).toFixed(2),
      t.avgPL.toFixed(2),
      t.totalGains.toFixed(2),
      t.totalLosses.toFixed(2),
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((r) =>
        r
          .map((val) => {
            const s = String(val);
            return s.includes(',') || s.includes('"') || s.includes('\n')
              ? `"${s.replace(/"/g, '""')}"`
              : s;
          })
          .join(',')
      ),
    ].join('\n');

    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte-Reto21-${activeCatTab}-${effectiveMode}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const retoNetPnl = (myCycleStats?.totalGains || 0) - (myCycleStats?.totalLosses || 0);
  const retoCapital = 1000 + retoNetPnl;
  const retoCapitalPct = Math.max(0, Math.min(100, ((retoCapital - 1000) / 9000) * 100));
  const capitalMilestones = [
    { label: '$1K', value: 1000 },
    { label: '$2.5K', value: 2500 },
    { label: '$5K', value: 5000 },
    { label: '$7.5K', value: 7500 },
    { label: '$10K', value: 10000 },
  ];

  return (
    <div className="r21v2-shell">
      <header className="r21v2-top">
        <div className="r21v2-brand">
          <Link href="/" className="btn sm ghost r21v2-back-btn">
            <ArrowLeft size={15} /> Volver a Geny Lab
          </Link>
          <div>
            <div className="inline" style={{ gap: 8 }}>
              <h1 style={{ fontSize: 22, margin: 0 }}>Reto 1K - 10K · Ingresarios</h1>
              <span className={`plan-pill ${isPro ? 'pro' : 'core'}`}>{planLabel}</span>
              <span className="tag num">
                {isPro ? `Reto #${viewingCycle}` : 'Reto continuo · Core'}
              </span>
            </div>
            <p className="muted" style={{ fontSize: 12.5, margin: '2px 0 0' }}>
              Reto continuo a tu propio ritmo: cada sesión suma hacia tu meta de $10,000
            </p>
          </div>
        </div>

        <div className="r21v2-actions">
          {isPro && cycleSummaries.length > 1 ? (
            <select
              aria-label="Seleccionar reto"
              className="r21v2-cycle-select"
              value={viewingCycle}
              onChange={(e) => setViewingCycle(Number(e.target.value))}
            >
              {cycleSummaries.map((c) => (
                <option key={c.cycleNumber} value={c.cycleNumber}>
                  Reto #{c.cycleNumber} ({c.participations}{' '}
                  {c.participations === 1 ? 'sesión' : 'sesiones'})
                </option>
              ))}
            </select>
          ) : null}
          {isPro ? (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setNewCycleModalOpen(true)}
            >
              <Plus size={14} /> Nuevo reto
            </button>
          ) : (
            <button
              type="button"
              className="btn sm ghost is-pro-locked"
              onClick={() => setProModalOpen(true)}
            >
              <Plus size={14} /> Nuevo reto
              <span className="pro-badge">
                <Lock size={11} /> Solo en Pro
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Continuous Reto 1K - 10K capital & session progress strip */}
      <section className="r21v2-strip" aria-label="Progreso del Reto 1K - 10K">
        <div className="r21v2-strip-left">
          <div className="r21v2-strip-meta">
            <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--fg)' }}>
              Reto continuo #{viewingCycle}:{' '}
              <span className="num" style={{ color: 'var(--lime)' }}>
                {cycleEntries.length} {cycleEntries.length === 1 ? 'sesión' : 'sesiones'}
              </span>
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {myCycleStats?.diasOperados ?? 0} operadas · Capital estimado:{' '}
              <b className="num" style={{ color: 'var(--fg)' }}>
                {formatMoney(retoCapital)}
              </b>{' '}
              / $10,000 ({retoCapitalPct.toFixed(0)}%)
            </span>
          </div>

          <div className="r21v2-cap-wrap">
            <div className="r21v2-cap-track" aria-hidden="true">
              <div className="r21v2-cap-fill" style={{ width: `${retoCapitalPct}%` }} />
            </div>
            <div className="r21v2-cap-milestones">
              {capitalMilestones.map((ms) => (
                <span
                  key={ms.label}
                  className={`r21v2-cap-ms${retoCapital >= ms.value ? ' reached' : ''}`}
                >
                  {ms.label}
                </span>
              ))}
            </div>
          </div>

          {cycleEntries.length > 0 ? (
            <div className="r21v2-streak">
              {cycleEntries.map((slot, idx) => {
                const pnl = slot.totalGains - slot.totalLosses;
                const statusCls = !slot.didTrade
                  ? 'notrade'
                  : pnl >= 0
                    ? 'win'
                    : 'loss';
                const activeCls = slot.entryDate === selectedDate ? 'active' : '';
                return (
                  <button
                    key={slot.id || slot.entryDate}
                    type="button"
                    className={`r21v2-seg ${statusCls} ${activeCls}`}
                    onClick={() => {
                      setSelectedDate(slot.entryDate);
                      setMainTab('today');
                    }}
                    title={`Sesión ${idx + 1} (${slot.entryDate}) · ${
                      slot.didTrade ? formatMoney(pnl) : 'Sin operar'
                    }`}
                    aria-label={`Sesión ${idx + 1}`}
                  />
                );
              })}
            </div>
          ) : (
            <span className="muted" style={{ fontSize: 12 }}>
              Registra tu primera sesión para comenzar tu historial continuo.
            </span>
          )}
        </div>

        <div className="r21v2-strip-right">
          <div className="r21v2-strip-stat">
            <span>Score Oficial</span>
            <b style={{ color: 'var(--cyan)' }}>
              {myCycleStats ? `${(myCycleStats.score * 100).toFixed(2)}%` : '0.00%'}
            </b>
          </div>
          <div className="r21v2-strip-stat" style={{ borderRight: 0, paddingRight: 0 }}>
            <span>Tu Rank</span>
            <b>
              {viewingCycle === activeCycle && myCommunityTrader
                ? `#${myCommunityTrader.rank}`
                : '—'}
            </b>
          </div>
          <button
            type="button"
            className="btn sm"
            disabled={!myCycleStats}
            onClick={() => myCycleStats && setFoundTrader(myCycleStats)}
          >
            <Sparkles size={14} /> Reporte IA
          </button>
        </div>
      </section>

      {retoCapital >= 10000 ? (
        <div className="mission" style={{ marginBottom: 18 }}>
          <h3>
            {isPro
              ? `¡Alcanzaste los $10,000 en tu Reto #${viewingCycle}! 🏆`
              : '¡Alcanzaste los $10,000 en el Reto 1K - 10K! 🏆'}
          </h3>
          <p>
            {isPro
              ? 'Superaste la meta de capital de este reto continuo. Puedes seguir registrando sesiones aquí o abrir un nuevo reto cuando quieras.'
              : 'Alcanzaste la meta de $10,000 en tu Reto 1K - 10K. Puedes seguir registrando tu historial o pasar a Geny Lab Pro para abrir múltiples retos en paralelo.'}
          </p>
          {isPro ? (
            <button
              type="button"
              className="btn sm"
              onClick={() => setNewCycleModalOpen(true)}
            >
              Iniciar Reto #{activeCycle + 1}
            </button>
          ) : (
            <button
              type="button"
              className="btn sm is-pro-locked"
              onClick={() => setProModalOpen(true)}
            >
              Desbloquear retos ilimitados
              <span className="pro-badge">
                <Lock size={11} /> Exclusivo Pro
              </span>
            </button>
          )}
        </div>
      ) : null}

      <div className="r21v2-main-tabs" role="tablist" aria-label="Vistas Reto 1K - 10K">
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'today'}
          onClick={() => setMainTab('today')}
        >
          <Flame size={16} /> Registrar hoy ({cycleEntries.length}{' '}
          {cycleEntries.length === 1 ? 'sesión' : 'sesiones'})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'ranking'}
          onClick={() => setMainTab('ranking')}
        >
          <Trophy size={16} /> Ranking Tribu
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'analytics'}
          onClick={() => setMainTab('analytics')}
        >
          <BarChart3 size={16} /> Analítica y Exportar
        </button>
      </div>

      {mainTab === 'today' ? (
        <div className="r21v2-grid-today">
          <Reto21DailyForm
            cycleNumber={viewingCycle}
            selectedDate={selectedDate}
            existingEntry={existingForSelectedDate}
            isCycleFullForNewDate={false}
            isPro={isPro}
            onDateChange={setSelectedDate}
            onSaved={handleSavedEntry}
            onCancelEdit={() => setSelectedDate(todayIso())}
            onOpenProModal={() => setProModalOpen(true)}
          />

          <div style={{ display: 'grid', gap: 16 }}>
            <div className="panel">
              <div className="ph">
                <h2>Resumen Ciclo #{viewingCycle}</h2>
                <button
                  type="button"
                  className="btn sm ghost"
                  disabled={!myCycleStats}
                  onClick={() => myCycleStats && setFoundTrader(myCycleStats)}
                >
                  <Sparkles size={13} /> Coaching IA
                </button>
              </div>

              <div className="r21v2-kpis-4">
                <div className="r21v2-kpi">
                  <span className="r21v2-kpi-hd">
                    Score Oficial <Trophy size={14} style={{ color: 'var(--cyan)' }} />
                  </span>
                  <span className="r21v2-kpi-val" style={{ color: 'var(--cyan)' }}>
                    {myCycleStats ? `${(myCycleStats.score * 100).toFixed(2)}%` : '0.00%'}
                  </span>
                  <span className="r21v2-kpi-sub">
                    {viewingCycle === activeCycle && myCommunityTrader
                      ? `Rank #${myCommunityTrader.rank} en General`
                      : 'Eficiencia × constancia'}
                  </span>
                </div>

                <div className="r21v2-kpi">
                  <span className="r21v2-kpi-hd">
                    Beneficio Neto <DollarSign size={14} style={{ color: 'var(--profit)' }} />
                  </span>
                  <span
                    className={`r21v2-kpi-val ${
                      (myCycleStats ? myCycleStats.totalGains - myCycleStats.totalLosses : 0) >= 0
                        ? 'up'
                        : 'down'
                    }`}
                  >
                    {formatMoney(
                      myCycleStats ? myCycleStats.totalGains - myCycleStats.totalLosses : 0
                    )}
                  </span>
                  <span className="r21v2-kpi-sub">
                    {myCycleStats?.totalTrades ?? 0} operaciones
                  </span>
                </div>

                <div className="r21v2-kpi">
                  <span className="r21v2-kpi-hd">
                    Profit Factor <TrendingUp size={14} />
                  </span>
                  <span className="r21v2-kpi-val">
                    {myCycleStats
                      ? formatProfitFactor(
                          myCycleStats.profitFactor,
                          myCycleStats.totalGains,
                          myCycleStats.totalLosses
                        )
                      : '0.00'}
                  </span>
                  <span className="r21v2-kpi-sub">Ganancias / Pérdidas</span>
                </div>

                <div className="r21v2-kpi">
                  <span className="r21v2-kpi-hd">
                    Avg. Bateo <BarChart3 size={14} />
                  </span>
                  <span className="r21v2-kpi-val">
                    {myCycleStats ? `${(myCycleStats.battingAverage * 100).toFixed(1)}%` : '0.0%'}
                  </span>
                  <span className="r21v2-kpi-sub">
                    +{myCycleStats?.positiveTrades ?? 0} / -{myCycleStats?.negativeTrades ?? 0}
                  </span>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="ph">
                <h2>Historial de sesiones ({cycleEntries.length})</h2>
                {loadingPersonal ? (
                  <span className="muted" style={{ fontSize: 12 }}>
                    Cargando…
                  </span>
                ) : null}
              </div>

              {cycleEntries.length === 0 ? (
                <div className="empty" style={{ padding: 24 }}>
                  Aún no tienes reportes en el Reto #{viewingCycle}. Completa los 3 pasos de la izquierda para empezar.
                </div>
              ) : (
                <div className="r21v2-day-list">
                  {[...cycleEntries].reverse().map((e) => {
                    const pnl = e.totalGains - e.totalLosses;
                    const isSelected = e.entryDate === selectedDate;
                    return (
                      <div
                        key={e.id}
                        className={`r21v2-day-item ${isSelected ? 'active' : ''}`}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div className="inline" style={{ gap: 6 }}>
                            <b className="num" style={{ fontSize: 13.5 }}>
                              {e.entryDate}
                            </b>
                            <span className="tag">{e.accountType}</span>
                            {e.accountScreenshotUrl || e.playbookScreenshotUrl ? (
                              <span className="muted" style={{ fontSize: 11.5 }}>
                                · Con captura
                              </span>
                            ) : null}
                          </div>
                          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                            {e.didTrade
                              ? `+${e.positiveTrades}/-${e.negativeTrades} ops · `
                              : 'Sin operar · '}
                            <span
                              className={
                                !e.didTrade ? '' : pnl >= 0 ? 'up num' : 'down num'
                              }
                              style={{ fontWeight: 700 }}
                            >
                              {e.didTrade ? formatMoney(pnl) : 'Disciplina'}
                            </span>
                          </div>
                        </div>

                        <div className="inline" style={{ gap: 4, flexWrap: 'nowrap' }}>
                          {e.accountScreenshotUrl ? (
                            <a
                              href={e.accountScreenshotUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn sm ghost"
                              title="Ver captura de cuenta"
                            >
                              <ExternalLink size={12} />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            className="btn sm ghost"
                            onClick={() => setSelectedDate(e.entryDate)}
                            title="Editar reporte"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn sm ghost"
                            style={{ color: 'var(--loss)' }}
                            onClick={() => handleDeleteEntry(e.id, e.entryDate)}
                            title="Eliminar reporte"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : mainTab === 'ranking' ? (
        <div>
          <div className="r21v2-toolbar">
            <div className="inline" style={{ gap: 10 }}>
              {isStaff ? (
                <div className="tfs" role="group" aria-label="Modo de privacidad">
                  <button
                    type="button"
                    aria-pressed={viewMode === 'tribu'}
                    onClick={() => setViewMode('tribu')}
                  >
                    <Lock size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                    Modo Tribu
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'admin'}
                    onClick={() => setViewMode('admin')}
                  >
                    <Unlock size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                    Modo Admin
                  </button>
                </div>
              ) : (
                <span className="badge active">
                  <Lock size={13} /> Modo Tribu (correos protegidos)
                </span>
              )}

              {csvFileName ? (
                <span className="tag">
                  CSV cargado: {csvFileName}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setCsvOverrideData(null);
                      setCsvFileName('');
                    }}
                    style={{
                      background: 'none',
                      border: 0,
                      color: 'var(--loss)',
                      cursor: 'pointer',
                      marginLeft: 4,
                    }}
                  >
                    ✕ Volver a en vivo
                  </button>
                </span>
              ) : null}
            </div>

            <div className="inline">
              {isStaff ? (
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => setCsvUploadOpen((v) => !v)}
                >
                  <FileSpreadsheet size={14} /> Importar CSV (Google Forms)
                </button>
              ) : null}
              <button
                type="button"
                className="btn sm ghost"
                disabled={!effectiveDashboard}
                onClick={handleDownloadCsv}
              >
                <Download size={14} /> Exportar CSV
              </button>
            </div>
          </div>

          {isStaff && csvUploadOpen ? (
            <div className="panel" style={{ marginBottom: 18 }}>
              <div className="ph">
                <h3>Analizar archivo CSV de Google Forms (Modo Admin)</h3>
                <button type="button" className="x" onClick={() => setCsvUploadOpen(false)}>
                  ✕
                </button>
              </div>
              <label className="r21v2-dropzone" style={{ display: 'block' }}>
                <FileSpreadsheet size={24} style={{ color: 'var(--lime)', marginBottom: 6 }} />
                <div style={{ fontWeight: 600 }}>
                  Selecciona un archivo CSV del formulario Reto 1K - 10K
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Procesamiento instantáneo para cohortes históricas sin afectar la base de datos
                </div>
                <input
                  type="file"
                  accept=".csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCsvFile(f);
                  }}
                />
              </label>
            </div>
          ) : null}

          {dashErr ? <p className="r21alert">{dashErr}</p> : null}

          <div
            className="r21v2-cat-tabs"
            role="tablist"
            aria-label="Categorías por tipo de cuenta"
          >
            {CATEGORY_TABS.map((tab) => {
              const count = !effectiveDashboard
                ? 0
                : tab === 'General'
                  ? effectiveDashboard.traderStatsList.length
                  : effectiveDashboard[tab as AccountType]?.length ?? 0;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeCatTab === tab}
                  onClick={() => setActiveCatTab(tab)}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>

          {activeTraders.length > 0 ? (
            <div className="r21v2-podium">
              {activeTraders.slice(0, 3).map((t, i) => {
                const canOpen = isStaff || Boolean(t.isCurrentUser);
                const shown =
                  viewMode === 'admin' && isStaff
                    ? t.email
                    : t.maskedEmail || maskEmail(t.email);
                const net = t.totalGains - t.totalLosses;
                return (
                  <button
                    key={`${t.userId || t.email}-pod-${i}`}
                    type="button"
                    className={`r21v2-podium-card r${i + 1} ${canOpen ? 'clickable' : ''}`}
                    onClick={() => canOpen && setFoundTrader(t)}
                    disabled={!canOpen}
                    style={{ textAlign: 'left', opacity: 1 }}
                  >
                    <div className="inline" style={{ justifyContent: 'space-between', width: '100%' }}>
                      <span
                        className="tag num"
                        style={{
                          fontWeight: 700,
                          color: i === 0 ? 'var(--amber)' : 'var(--fg)',
                          borderColor:
                            i === 0 ? 'rgba(255,194,26,.6)' : 'var(--line)',
                        }}
                      >
                        {i === 0 ? '🥇 #1' : i === 1 ? '🥈 #2' : '🥉 #3'}
                      </span>
                      <span className="num" style={{ color: 'var(--cyan)', fontWeight: 700 }}>
                        {(t.score * 100).toFixed(2)}%
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      {shown}{' '}
                      {t.isCurrentUser ? <span className="plan-pill pro">Tú</span> : null}
                    </div>
                    <div className="muted num" style={{ fontSize: 12 }}>
                      {t.diasOperados} {t.diasOperados === 1 ? 'sesión' : 'sesiones'} · PF{' '}
                      {formatProfitFactor(t.profitFactor, t.totalGains, t.totalLosses)} · Neto{' '}
                      <b className={net >= 0 ? 'up' : 'down'}>{formatMoney(net)}</b>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}

          {isStaff ? (
            <div className="panel" style={{ marginBottom: 18 }}>
              <div className="ph">
                <h3>Buscar Trader para Reporte IA</h3>
              </div>
              <div className="inline">
                <input
                  type="text"
                  value={searchEmail}
                  onChange={(e) => setSearchEmail(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearchTrader()}
                  placeholder="Buscar por correo o parte del correo…"
                  style={{ flex: '1 1 260px' }}
                />
                <button type="button" className="btn sm" onClick={handleSearchTrader}>
                  <Search size={14} /> Buscar Trader
                </button>
              </div>
              {searchMessage ? (
                <p className="hint" style={{ marginTop: 8 }}>
                  {searchMessage}
                </p>
              ) : null}
              {searchResults.length > 0 ? (
                <div className="inline" style={{ marginTop: 10 }}>
                  {searchResults.map((t, i) => (
                    <button
                      key={`${t.email}-${i}`}
                      type="button"
                      className="btn sm ghost"
                      onClick={() => setFoundTrader(t)}
                    >
                      {viewMode === 'admin' ? t.email : t.maskedEmail || maskEmail(t.email)} ·{' '}
                      {(t.score * 100).toFixed(1)}%
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="panel">
            <div className="ph">
              <h2>Ranking Oficial ({activeCatTab})</h2>
              <span className="muted" style={{ fontSize: 12.5 }}>
                {loadingDash
                  ? 'Actualizando…'
                  : 'Haz clic en tu fila para abrir tu reporte con IA'}
              </span>
            </div>
            <Reto21RankingTable
              traders={activeTraders}
              viewMode={isStaff ? viewMode : 'tribu'}
              isStaff={isStaff}
              onSelectTrader={(t) => setFoundTrader(t)}
            />
          </div>
        </div>
      ) : (
        <div>
          <div className="r21v2-toolbar">
            <div className="inline" style={{ gap: 10 }}>
              {isStaff ? (
                <div className="tfs" role="group" aria-label="Modo de privacidad">
                  <button
                    type="button"
                    aria-pressed={viewMode === 'tribu'}
                    onClick={() => setViewMode('tribu')}
                  >
                    <Lock size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                    Modo Tribu
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'admin'}
                    onClick={() => setViewMode('admin')}
                  >
                    <Unlock size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                    Modo Admin
                  </button>
                </div>
              ) : (
                <span className="badge active">
                  <Lock size={13} /> Analítica de la Tribu en vivo
                </span>
              )}

              {csvFileName ? (
                <span className="tag">
                  CSV cargado: {csvFileName}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setCsvOverrideData(null);
                      setCsvFileName('');
                    }}
                    style={{
                      background: 'none',
                      border: 0,
                      color: 'var(--loss)',
                      cursor: 'pointer',
                      marginLeft: 4,
                    }}
                  >
                    ✕ Volver a en vivo
                  </button>
                </span>
              ) : null}
            </div>

            <div className="inline">
              {isStaff ? (
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => setCsvUploadOpen((v) => !v)}
                >
                  <FileSpreadsheet size={14} /> Importar CSV (Google Forms)
                </button>
              ) : null}
              <button
                type="button"
                className="btn sm"
                disabled={isDownloadingPdf || !effectiveDashboard}
                onClick={handleDownloadPdf}
              >
                <Download size={14} /> {isDownloadingPdf ? 'Generando PDF…' : 'Descargar PDF'}
              </button>
              <button
                type="button"
                className="btn sm ghost"
                disabled={!effectiveDashboard}
                onClick={handleDownloadCsv}
              >
                <Download size={14} /> Descargar CSV
              </button>
            </div>
          </div>

          {isStaff && csvUploadOpen ? (
            <div className="panel" style={{ marginBottom: 18 }}>
              <div className="ph">
                <h3>Analizar archivo CSV de Google Forms (Modo Admin)</h3>
                <button type="button" className="x" onClick={() => setCsvUploadOpen(false)}>
                  ✕
                </button>
              </div>
              <label className="r21v2-dropzone" style={{ display: 'block' }}>
                <FileSpreadsheet size={24} style={{ color: 'var(--lime)', marginBottom: 6 }} />
                <div style={{ fontWeight: 600 }}>
                  Selecciona un archivo CSV del formulario Reto 1K - 10K
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Procesamiento instantáneo para cohortes históricas sin afectar la base de datos
                </div>
                <input
                  type="file"
                  accept=".csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCsvFile(f);
                  }}
                />
              </label>
            </div>
          ) : null}

          {dashErr ? <p className="r21alert">{dashErr}</p> : null}

          <div
            className="r21v2-cat-tabs"
            role="tablist"
            aria-label="Categorías por tipo de cuenta"
          >
            {CATEGORY_TABS.map((tab) => {
              const count = !effectiveDashboard
                ? 0
                : tab === 'General'
                  ? effectiveDashboard.traderStatsList.length
                  : effectiveDashboard[tab as AccountType]?.length ?? 0;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeCatTab === tab}
                  onClick={() => setActiveCatTab(tab)}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>

          <div className="r21v2-kpis">
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Beneficio Neto <DollarSign size={15} />
              </span>
              <span className={`r21v2-kpi-val ${stats.netProfit >= 0 ? 'up' : 'down'}`}>
                {formatMoney(stats.netProfit)}
              </span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Profit Factor <Flame size={15} />
              </span>
              <span
                className={`r21v2-kpi-val ${
                  isPositiveProfitFactor(
                    stats.profitFactor,
                    stats.totalGains,
                    stats.totalLosses
                  )
                    ? 'up'
                    : 'down'
                }`}
              >
                {formatProfitFactor(
                  stats.profitFactor,
                  stats.totalGains,
                  stats.totalLosses
                )}
              </span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Avg. Bateo <TrendingUp size={15} />
              </span>
              <span className="r21v2-kpi-val">{(stats.battingAverage * 100).toFixed(1)}%</span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                P/G Promedio <BarChart3 size={15} />
              </span>
              <span className={`r21v2-kpi-val ${stats.avgPL >= 0 ? 'up' : 'down'}`}>
                {formatMoney(stats.avgPL)}
              </span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Total Traders <Trophy size={15} />
              </span>
              <span className="r21v2-kpi-val">{stats.totalTraders}</span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Total Trades <Users size={15} />
              </span>
              <span className="r21v2-kpi-val">{stats.totalTrades.toLocaleString()}</span>
            </div>
          </div>

          <div ref={chartsRef}>
            <Reto21Charts
              tradePerformanceData={[
                {
                  name: 'Trades',
                  Positivas: stats.totalPositive,
                  Negativas: stats.totalNegative,
                },
              ]}
              accountTypeDistribution={
                effectiveDashboard?.overallStats.accountTypeDistribution || []
              }
              showPieChart={activeCatTab === 'General'}
              sentimentData={sentimentData}
              participationData={participationData}
            />
          </div>
        </div>
      )}

      <Reto21ReportModal
        trader={foundTrader}
        onClose={() => setFoundTrader(null)}
        viewMode={isStaff ? viewMode : 'tribu'}
        isStaff={isStaff}
      />

      {newCycleModalOpen ? (
        <div
          className="r21v2-modal-bg"
          onClick={() => setNewCycleModalOpen(false)}
          role="presentation"
        >
          <div className="r21v2-modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="ph">
              <h2>¿Iniciar Reto #{activeCycle + 1} del Reto 1K - 10K?</h2>
              <button type="button" className="x" onClick={() => setNewCycleModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: 14, lineHeight: 1.5 }}>
              Conservaremos todas las sesiones del Reto #{activeCycle} en tu historial para que puedas compararlas cuando quieras, y abrirás un nuevo reto continuo desde $1,000.
            </p>
            <div className="inline" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setNewCycleModalOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={cycleBusy}
                onClick={handleStartNewCycle}
              >
                {cycleBusy ? 'Creando reto…' : `Sí, iniciar Reto #${activeCycle + 1}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {proModalOpen ? (
        <div
          className="r21v2-modal-bg"
          onClick={() => setProModalOpen(false)}
          role="presentation"
        >
          <div className="r21v2-modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="ph">
              <div className="pro-modal-head">
                <span className="g-eyebrow">EXCLUSIVO EN PRO</span>
                <h2>Retos continuos ilimitados</h2>
              </div>
              <button type="button" className="x" onClick={() => setProModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: 14, lineHeight: 1.5 }}>
              En <b>Geny Lab Core</b> cuentas con tu Reto 1K - 10K continuo. Actualiza a <b>Geny Lab Pro</b> para abrir múltiples retos en paralelo y comparar tu progreso entre periodos.
            </p>
            <ul className="pro-modal-list">
              <li>
                <span>✓</span>
                <span><b>Reto 1K - 10K ilimitado:</b> abre nuevos retos continuos con historial completo en todas tus categorías.</span>
              </li>
              <li>
                <span>✓</span>
                <span><b>Radar completo:</b> acceso a Las 30 y 60 más líquidas más tu lista personalizada.</span>
              </li>
              <li>
                <span>✓</span>
                <span><b>Acceso total Geny Lab:</b> toda la plataforma desbloqueada sin restricciones.</span>
              </li>
            </ul>
            <div className="inline" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setProModalOpen(false)}
              >
                {upgradeUrl ? 'Seguir en Core' : 'Entendido'}
              </button>
              {upgradeUrl ? (
                <a
                  href={upgradeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn sm"
                >
                  Pasar a Geny Lab Pro
                </a>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
