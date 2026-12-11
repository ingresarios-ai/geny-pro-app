'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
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
import { Reto21Charts } from '@/components/reto21/Reto21Charts';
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

  const [mainTab, setMainTab] = useState<'my' | 'dashboard'>('my');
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
        `Reporte de Rendimiento - Reto 21 (${effectiveMode === 'tribu' ? 'Modo Tribu' : 'Modo Admin'})`,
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

  const daySlots = useMemo(() => {
    const arr = Array.from({ length: 21 }, (_, idx) => cycleEntries[idx] || null);
    return arr;
  }, [cycleEntries]);

  return (
    <div className="r21v2-shell">
      <header className="r21v2-top">
        <div className="r21v2-brand">
          <Link href="/" className="btn sm ghost">
            <ArrowLeft size={15} /> Volver a Geny Lab
          </Link>
          <div>
            <div className="inline" style={{ gap: 8 }}>
              <h1 style={{ fontSize: 22, margin: 0 }}>Reto 21 · Ingresarios</h1>
              <span className={`plan-pill ${isPro ? 'pro' : 'core'}`}>{planLabel}</span>
              <span className="tag num">
                {isPro ? `Ciclo #${viewingCycle}` : 'Ciclo 1 de 1 · Core'}
              </span>
            </div>
            <p className="muted" style={{ fontSize: 12.5, margin: '2px 0 0' }}>
              Registro diario de disciplina, rendimiento cuantitativo y Ranking de la Tribu
            </p>
          </div>
        </div>

        <div className="r21v2-actions">
          {isPro ? (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setNewCycleModalOpen(true)}
            >
              <Plus size={14} /> Nuevo ciclo
            </button>
          ) : (
            <button
              type="button"
              className="btn sm ghost is-pro-locked"
              onClick={() => setProModalOpen(true)}
            >
              <Plus size={14} /> Nuevo ciclo
              <span className="pro-badge">
                <Lock size={11} /> Solo en Pro
              </span>
            </button>
          )}
        </div>
      </header>

      <div className="r21v2-main-tabs" role="tablist" aria-label="Vistas Reto 21">
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'my'}
          onClick={() => setMainTab('my')}
        >
          <Flame size={16} /> Mi Reto 21 ({cycleEntries.length}/21)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'dashboard'}
          onClick={() => setMainTab('dashboard')}
        >
          <Trophy size={16} /> Dashboard y Ranking Tribu
        </button>
      </div>

      {mainTab === 'my' ? (
        <div>
          {isPro && cycleSummaries.length > 1 ? (
            <div className="panel" style={{ marginBottom: 16 }}>
              <div className="inline" style={{ justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>Historial de ciclos</span>
                <div className="tfs">
                  {cycleSummaries.map((c) => (
                    <button
                      key={c.cycleNumber}
                      type="button"
                      aria-pressed={viewingCycle === c.cycleNumber}
                      onClick={() => setViewingCycle(c.cycleNumber)}
                    >
                      Ciclo #{c.cycleNumber} ({c.participations}/21)
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          <div className="r21v2-kpis">
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Días del Reto <Flame size={15} style={{ color: 'var(--lime)' }} />
              </span>
              <span className="r21v2-kpi-val">{cycleEntries.length}/21</span>
              <span className="r21v2-kpi-sub">
                {myCycleStats?.diasOperados ?? 0} días operados
              </span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Tu Score Oficial <Trophy size={15} style={{ color: 'var(--cyan)' }} />
              </span>
              <span className="r21v2-kpi-val" style={{ color: 'var(--cyan)' }}>
                {myCycleStats ? `${(myCycleStats.score * 100).toFixed(2)}%` : '0.00%'}
              </span>
              <span className="r21v2-kpi-sub">
                {viewingCycle === activeCycle && myCommunityTrader
                  ? `Rank #${myCommunityTrader.rank} en General`
                  : 'Eficiencia × (días/21)²'}
              </span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Beneficio Neto <DollarSign size={15} style={{ color: 'var(--profit)' }} />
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
                Profit Factor <TrendingUp size={15} />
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
                Avg. Bateo <BarChart3 size={15} />
              </span>
              <span className="r21v2-kpi-val">
                {myCycleStats ? `${(myCycleStats.battingAverage * 100).toFixed(1)}%` : '0.0%'}
              </span>
              <span className="r21v2-kpi-sub">
                +{myCycleStats?.positiveTrades ?? 0} / -{myCycleStats?.negativeTrades ?? 0}
              </span>
            </div>
            <div className="r21v2-kpi">
              <span className="r21v2-kpi-hd">
                Diagnóstico IA <Sparkles size={15} style={{ color: 'var(--lime)' }} />
              </span>
              <button
                type="button"
                className="btn sm"
                disabled={!myCycleStats}
                onClick={() => myCycleStats && setFoundTrader(myCycleStats)}
                style={{ justifySelf: 'start', marginTop: 2 }}
              >
                Ver mi reporte
              </button>
              <span className="r21v2-kpi-sub">Coaching personalizado</span>
            </div>
          </div>

          {cycleEntries.length >= 21 ? (
            <div className="mission" style={{ marginBottom: 18 }}>
              <h3>
                {isPro
                  ? `¡Completaste el Ciclo #${viewingCycle} del Reto 21! 🏆`
                  : '¡Completaste tu Reto 21! 🏆'}
              </h3>
              <p>
                {isPro
                  ? 'Terminaste los 21 reportes de este ciclo. Puedes revisar tu reporte con IA o abrir un nuevo ciclo cuando estés listo.'
                  : 'Terminaste el ciclo único incluido en Geny Lab Core. Conservas tus métricas y lugar en el ranking; pasa a Geny Lab Pro para abrir nuevos ciclos ilimitados.'}
              </p>
              {isPro ? (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setNewCycleModalOpen(true)}
                >
                  Iniciar Ciclo #{activeCycle + 1}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn sm is-pro-locked"
                  onClick={() => setProModalOpen(true)}
                >
                  Desbloquear ciclos ilimitados
                  <span className="pro-badge">
                    <Lock size={11} /> Exclusivo Pro
                  </span>
                </button>
              )}
            </div>
          ) : null}

          <div className="panel" style={{ marginBottom: 18 }}>
            <div className="ph">
              <h2>Tu progreso de 21 días (Ciclo #{viewingCycle})</h2>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setSelectedDate(todayIso())}
              >
                Ir a hoy ({todayIso()})
              </button>
            </div>
            <div className="r21v2-days">
              {daySlots.map((slot, idx) => {
                const pnl = slot ? slot.totalGains - slot.totalLosses : 0;
                const active = Boolean(slot && slot.entryDate === selectedDate);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!slot}
                    className={`r21v2-day ${
                      slot
                        ? `done ${!slot.didTrade ? 'notrade' : pnl < 0 ? 'loss' : ''}`
                        : ''
                    } ${active ? 'active' : ''}`}
                    onClick={() => slot && setSelectedDate(slot.entryDate)}
                  >
                    <div className="r21v2-day-num">
                      <span>Día {idx + 1}</span>
                      <span>{slot ? slot.entryDate.slice(5) : '—'}</span>
                    </div>
                    <div
                      className={`r21v2-day-pnl ${
                        !slot
                          ? 'muted'
                          : !slot.didTrade
                            ? ''
                            : pnl >= 0
                              ? 'up'
                              : 'down'
                      }`}
                    >
                      {!slot
                        ? 'Pendiente'
                        : !slot.didTrade
                          ? 'Sin operar'
                          : formatMoney(pnl)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="r21v2-split">
            <Reto21DailyForm
              cycleNumber={viewingCycle}
              selectedDate={selectedDate}
              existingEntry={existingForSelectedDate}
              isCycleFullForNewDate={cycleEntries.length >= 21}
              isPro={isPro}
              onDateChange={setSelectedDate}
              onSaved={handleSavedEntry}
              onCancelEdit={() => setSelectedDate(todayIso())}
              onOpenProModal={() => setProModalOpen(true)}
            />

            <div className="panel">
              <div className="ph">
                <h2>Días registrados ({cycleEntries.length})</h2>
                {loadingPersonal ? <span className="muted" style={{ fontSize: 12 }}>Cargando…</span> : null}
              </div>

              {cycleEntries.length === 0 ? (
                <div className="empty" style={{ padding: 28 }}>
                  Aún no tienes reportes en el Ciclo #{viewingCycle}. Llena el formulario del día para aparecer en el Ranking de la Tribu.
                </div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Cuenta</th>
                        <th className="n">Ops</th>
                        <th className="n">P&amp;L</th>
                        <th>Capturas</th>
                        <th className="n">Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...cycleEntries].reverse().map((e) => {
                        const pnl = e.totalGains - e.totalLosses;
                        return (
                          <tr key={e.id}>
                            <td className="num">
                              <b>{e.entryDate}</b>
                              <div className="muted" style={{ fontSize: 11 }}>
                                {e.didTrade ? e.market || 'Operó' : 'No operó'}
                              </div>
                            </td>
                            <td>
                              <span className="tag">{e.accountType}</span>
                            </td>
                            <td className="n num">
                              {e.didTrade ? `+${e.positiveTrades}/-${e.negativeTrades}` : '0'}
                            </td>
                            <td className={`n num ${pnl >= 0 ? 'up' : 'down'}`}>
                              {e.didTrade ? formatMoney(pnl) : '—'}
                            </td>
                            <td>
                              <div className="inline" style={{ gap: 4 }}>
                                {e.accountScreenshotUrl ? (
                                  <a
                                    href={e.accountScreenshotUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tag"
                                    title="Captura de cuenta"
                                  >
                                    Cuenta <ExternalLink size={10} />
                                  </a>
                                ) : null}
                                {e.playbookScreenshotUrl ? (
                                  <a
                                    href={e.playbookScreenshotUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tag"
                                    title="Captura de Playbook"
                                  >
                                    Playbook <ExternalLink size={10} />
                                  </a>
                                ) : null}
                              </div>
                            </td>
                            <td className="n">
                              <div className="inline" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap', gap: 4 }}>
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
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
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
                    style={{ background: 'none', border: 0, color: 'var(--loss)', cursor: 'pointer', marginLeft: 4 }}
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
                <div style={{ fontWeight: 600 }}>Selecciona un archivo CSV del formulario Reto 21</div>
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

          <div className="r21v2-cat-tabs" role="tablist" aria-label="Categorías por tipo de cuenta">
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
              accountTypeDistribution={effectiveDashboard?.overallStats.accountTypeDistribution || []}
              showPieChart={activeCatTab === 'General'}
              sentimentData={sentimentData}
              participationData={participationData}
            />
          </div>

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
              {searchMessage ? <p className="hint" style={{ marginTop: 8 }}>{searchMessage}</p> : null}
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
                {loadingDash ? 'Actualizando…' : 'Haz clic en tu fila para abrir tu reporte con IA'}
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
              <h2>¿Iniciar Ciclo #{activeCycle + 1} del Reto 21?</h2>
              <button type="button" className="x" onClick={() => setNewCycleModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ color: '#D0DAE3', fontSize: 14, lineHeight: 1.5 }}>
              Conservaremos todos los reportes del Ciclo #{activeCycle} en tu historial para que puedas compararlos cuando quieras, y empezarás un nuevo ciclo de 21 días en blanco.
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
                {cycleBusy ? 'Creando ciclo…' : `Sí, iniciar Ciclo #${activeCycle + 1}`}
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
                <h2>Ciclos ilimitados del Reto 21</h2>
              </div>
              <button type="button" className="x" onClick={() => setProModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ color: '#D0DAE3', fontSize: 14, lineHeight: 1.5 }}>
              En <b>Geny Lab Core</b> cuentas con 1 ciclo completo de 21 días. Actualiza a <b>Geny Lab Pro</b> para repetir ciclos todas las veces que necesites y comparar tu progreso entre cohortes.
            </p>
            <ul className="pro-modal-list">
              <li>
                <span>✓</span>
                <span><b>Reto 21 ilimitado:</b> abre nuevos ciclos con historial completo en todas tus categorías.</span>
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
