'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import type { GenyChartBar } from '@/lib/genychart-shared';
import '@/app/genychart/genychart.css';

interface LcSeries {
  setData: (data: unknown[]) => void;
  setMarkers: (markers: unknown[]) => void;
  applyOptions: (opts: Record<string, unknown>) => void;
  priceToCoordinate: (price: number) => number | null;
  coordinateToPrice: (y: number) => number | null;
}

interface LcTimeScale {
  setVisibleLogicalRange: (range: { from: number; to: number }) => void;
  subscribeVisibleLogicalRangeChange: (cb: () => void) => void;
  timeToCoordinate: (time: number) => number | null;
}

interface LcChart {
  addCandlestickSeries: (opts: Record<string, unknown>) => LcSeries;
  addLineSeries: (opts: Record<string, unknown>) => LcSeries;
  priceScale: (id: string) => { applyOptions: (opts: Record<string, unknown>) => void };
  timeScale: () => LcTimeScale;
  applyOptions: (opts: Record<string, unknown>) => void;
  subscribeClick: (cb: (param: { point?: { x: number; y: number }; time?: number }) => void) => void;
  remove: () => void;
}

interface LightweightChartsGlobal {
  createChart: (el: HTMLElement, opts: Record<string, unknown>) => LcChart;
  CrosshairMode?: { Normal?: number };
}

declare global {
  interface Window {
    LightweightCharts?: LightweightChartsGlobal;
  }
}

export interface GenyChartClientProps {
  firstName: string;
  role: string;
  isAdmin: boolean;
}

interface SyncMeta {
  last_sync_at?: string | null;
  last_sync_source?: string;
  last_sync_status?: string;
  last_sync_error?: string;
  last_days_count?: number;
  last_bars_count?: number;
}

interface DemoTrade {
  id: string;
  num: number;
  asset: string;
  dir: 'LONG' | 'SHORT';
  qty: number;
  entry: number;
  exit: number;
  stop: number;
  reason: string;
  pnlUsd: number;
  entryTs: number;
  exitTs: number;
  tradeDate: string;
}

interface ActiveOrder {
  dir: 'LONG' | 'SHORT';
  entry: number;
  sl: number;
  initialSl: number;
  tp: number;
  initialTp: number;
  qty: number;
  placedIdx: number;
  status: 'PENDING' | 'OPEN' | 'WIN' | 'LOSS' | 'CLOSED';
  slTicks: number;
  tpTicks: number;
  riskUsd: number;
  rewardUsd: number;
  rr: string;
}

interface TradeMarker {
  time: number;
  position: 'belowBar' | 'aboveBar';
  color: string;
  shape: 'arrowUp' | 'arrowDown';
  text: string;
}

const SNIPER_COLORS: Record<string, { color: string; label: string; badgeStyle: string }> = {
  V: { color: '#00FF88', label: 'Verde', badgeStyle: 'background:rgba(16,232,138,.18);color:#00FF88;border-color:rgba(16,232,138,.45)' },
  R: { color: '#FF3B5C', label: 'Roja', badgeStyle: 'background:rgba(255,59,92,.18);color:#FF859B;border-color:rgba(255,59,92,.45)' },
  M: { color: '#FF00FF', label: 'MAGENTA', badgeStyle: 'background:rgba(255,0,255,.22);color:#F5D0FE;border-color:#E879F9' },
  B: { color: '#F8FAFC', label: 'Blanca', badgeStyle: 'background:rgba(248,250,252,.16);color:#F8FAFC;border-color:rgba(148,163,184,.45)' },
  G: { color: '#64748B', label: 'Gris', badgeStyle: 'background:rgba(100,116,139,.25);color:#CBD5E1;border-color:rgba(148,163,184,.4)' },
};

const TICK_VALUES_USD: Record<string, number> = {
  MNQ: 0.5,
  MES: 1.25,
  MYM: 0.5,
  M2K: 0.5,
  MGC: 1.0,
  MCL: 1.0,
  MBT: 0.5,
  ES: 12.5,
  NQ: 5.0,
  YM: 5.0,
  RTY: 5.0,
  GC: 10.0,
  CL: 10.0,
};

const POC_META = [
  { k: 'p30', idx: 25, label: '30', color: '#FF00FF', lw: 2, ls: 0 },
  { k: 'p60', idx: 26, label: '60', color: '#3B82F6', lw: 2, ls: 0 },
  { k: 'p120', idx: 27, label: '120', color: '#EF4444', lw: 1, ls: 0 },
  { k: 'p240', idx: 28, label: '240', color: '#A855F7', lw: 1, ls: 0 },
  { k: 'pD', idx: 29, label: 'D', color: '#22C55E', lw: 1, ls: 2 },
  { k: 'pW', idx: 30, label: 'W', color: '#F97316', lw: 1, ls: 2 },
] as const;

type PocKey = (typeof POC_META)[number]['k'];
type LayerKey = 'sniper' | 'geny' | 'genyHTF' | PocKey;

function getTickValueUsd(inst: string): number {
  const root = String(inst || '').split(' ')[0].toUpperCase();
  return TICK_VALUES_USD[root] || 1.0;
}

function pickDefaultAsset(instruments: string[]): string {
  if (!instruments.length) return '';
  return instruments.find((i) => i.toUpperCase().startsWith('MES')) || instruments[0];
}

function formatUnixUtc(ts: number): string {
  const d = new Date(ts * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function escHtml(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)
  );
}

function resampleBars(raw1m: GenyChartBar[], tfMin: number): GenyChartBar[] {
  if (!raw1m.length) return [];
  if (tfMin === 1) return raw1m;
  const buckets = new Map<number, GenyChartBar>();
  const step = tfMin * 60;
  for (const b of raw1m) {
    const key = Math.floor(b[0] / step) * step;
    const existing = buckets.get(key);
    if (!existing) {
      const copy = [...b] as GenyChartBar;
      copy[0] = key;
      buckets.set(key, copy);
    } else {
      existing[2] = Math.max(existing[2], b[2]);
      existing[3] = Math.min(existing[3], b[3]);
      existing[4] = b[4];
      existing[5] += b[5];
      for (let i = 6; i < b.length; i++) {
        (existing as unknown[])[i] = (b as unknown[])[i];
      }
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a[0] - b[0]);
}

function computePocSteps(bars: GenyChartBar[]): Array<Record<string, string>> {
  const tracker: Record<string, { prev: number; dir: string; count: number }> = {};
  for (const x of POC_META) tracker[x.k] = { prev: 0, dir: '', count: 0 };

  return bars.map((b) => {
    const snap: Record<string, string> = {};
    for (const x of POC_META) {
      const v = Number(b[x.idx]);
      const tr = tracker[x.k];
      if (v > 0) {
        if (tr.prev > 0 && Math.abs(v - tr.prev) > 1e-6) {
          const newDir = v > tr.prev ? 'HL' : 'LH';
          tr.count = tr.dir === newDir ? tr.count + 1 : 1;
          tr.dir = newDir;
        }
        tr.prev = v;
      }
      snap[x.k] = tr.count > 0 ? `${tr.count} ${tr.dir}` : 'Base';
    }
    return snap;
  });
}

function parseLocalCsvFiles(radarTexts: string[], pocTexts: string[]) {
  const pocByInst: Record<string, Array<{ ts: number; p30: number; p60: number; p120: number; p240: number; pD: number; pW: number }>> = {};
  for (const txt of pocTexts) {
    const lines = txt.split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const p = lines[i].split(',');
      if (p.length < 15 || !p[0].startsWith('202')) continue;
      const ts = Math.floor(Date.parse(p[0].replace(' ', 'T') + 'Z') / 1000);
      const inst = p[1]?.trim();
      if (!ts || !inst) continue;
      if (!pocByInst[inst]) pocByInst[inst] = [];
      pocByInst[inst].push({
        ts,
        p30: +p[9] || 0,
        p60: +p[10] || 0,
        p120: +p[11] || 0,
        p240: +p[12] || 0,
        pD: +p[13] || 0,
        pW: +p[14] || 0,
      });
    }
  }
  for (const inst of Object.keys(pocByInst)) {
    pocByInst[inst].sort((a, b) => a.ts - b.ts);
  }

  const data: Record<string, Record<string, GenyChartBar[]>> = {};
  const dateSet = new Set<string>();
  for (const txt of radarTexts) {
    const lines = txt.split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const p = lines[i].split(',');
      if (p.length < 38 || !p[0].startsWith('202')) continue;
      const day = p[0].slice(0, 10);
      const inst = p[1]?.trim();
      const ts = Math.floor(Date.parse(p[0].replace(' ', 'T') + 'Z') / 1000);
      if (!ts || !inst) continue;
      dateSet.add(day);
      if (!data[inst]) data[inst] = {};
      if (!data[inst][day]) data[inst][day] = [];

      let p30 = +p[31] || 0;
      let p60 = +p[32] || 0;
      let p120 = +p[33] || 0;
      let p240 = +p[34] || 0;
      let pD = +p[35] || 0;
      let pW = +p[36] || 0;
      if (p30 === 0 && pocByInst[inst]) {
        const arr = pocByInst[inst];
        for (let j = arr.length - 1; j >= 0; j--) {
          if (arr[j].ts <= ts) {
            p30 = arr[j].p30;
            p60 = arr[j].p60;
            p120 = arr[j].p120;
            p240 = arr[j].p240;
            pD = arr[j].pD;
            pW = arr[j].pW;
            break;
          }
        }
      }

      data[inst][day].push([
        ts,
        +p[3],
        +p[4],
        +p[5],
        +p[6],
        +p[7],
        +p[8],
        +p[9],
        +p[10],
        p[11],
        p[12],
        p[13],
        p[14],
        +p[15],
        (p[16] || '').slice(0, 1),
        (p[17] || '').slice(0, 1),
        +p[19],
        (p[20] || '').slice(0, 1),
        (p[21] || '').slice(0, 1),
        +p[23],
        (p[24] || '').slice(0, 1),
        (p[25] || '').slice(0, 1),
        +p[27],
        (p[28] || '').slice(0, 1),
        (p[29] || '').slice(0, 1),
        p30,
        p60,
        p120,
        p240,
        pD,
        pW,
        +p[2] || 0.25,
      ]);
    }
  }
  return {
    instruments: Object.keys(data).sort(),
    dates: Array.from(dateSet).sort(),
    data,
  };
}

export function GenyChartClient({ firstName, isAdmin }: GenyChartClientProps) {
  // React UI state (non-60fps metadata, controls, summary modal)
  const [lcReady, setLcReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [instruments, setInstruments] = useState<string[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const [asset, setAsset] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [tf, setTf] = useState<number>(3);
  const [autoSyncMs, setAutoSyncMs] = useState<number>(300000);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(600);
  const [inReplay, setInReplay] = useState(false);
  const [pickBannerText, setPickBannerText] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [syncMeta, setSyncMeta] = useState<SyncMeta | null>(null);
  const [dataSourceMode, setDataSourceMode] = useState<'supabase' | 'local'>('supabase');
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    sniper: true,
    geny: true,
    genyHTF: true,
    p30: true,
    p60: true,
    p120: true,
    p240: true,
    pD: true,
    pW: false,
  });

  // Simulator controls & stats
  const [maxRisk, setMaxRisk] = useState(100);
  const [slTicksInput, setSlTicksInput] = useState(50);
  const [tpTicksInput, setTpTicksInput] = useState(100);
  const [qtyInput, setQtyInput] = useState(4);
  const [demoTrades, setDemoTrades] = useState<DemoTrade[]>([]);
  const [demoBalance, setDemoBalance] = useState(0);
  const [demoWins, setDemoWins] = useState(0);
  const [orderBadge, setOrderBadge] = useState<{ label: string; style: React.CSSProperties }>({
    label: 'SIN ORDEN',
    style: {
      background: '#0d141f',
      color: '#8395a8',
      border: '1px solid rgba(148,163,184,0.16)',
    },
  });

  // Journal submission inside Replay Summary Modal
  const [journalBusy, setJournalBusy] = useState(false);
  const [journalFeedback, setJournalFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Imperative refs for high-frequency chart & overlay engine
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<LcChart | null>(null);
  const candleSeriesRef = useRef<LcSeries | null>(null);
  const genySeriesRef = useRef<LcSeries | null>(null);
  const genyHtfSeriesRef = useRef<LcSeries | null>(null);
  const pocSeriesRef = useRef<Record<string, LcSeries>>({});

  const pocLabelsRef = useRef<HTMLDivElement | null>(null);
  const pocPanelRef = useRef<HTMLDivElement | null>(null);
  const genyPanelRef = useRef<HTMLDivElement | null>(null);
  const hudSymRef = useRef<HTMLSpanElement | null>(null);
  const hudTimeRef = useRef<HTMLSpanElement | null>(null);
  const hudOhlcRef = useRef<HTMLSpanElement | null>(null);
  const hudBadgeRef = useRef<HTMLSpanElement | null>(null);
  const livePosHudRef = useRef<HTMLDivElement | null>(null);
  const livePosStateRef = useRef<HTMLSpanElement | null>(null);
  const livePosDetailRef = useRef<HTMLSpanElement | null>(null);
  const livePosPnlRef = useRef<HTMLSpanElement | null>(null);
  const posOverlayRef = useRef<HTMLDivElement | null>(null);
  const posBoxRef = useRef<HTMLDivElement | null>(null);
  const zoneTpRef = useRef<HTMLDivElement | null>(null);
  const zoneSlRef = useRef<HTMLDivElement | null>(null);
  const zoneLiveRef = useRef<HTMLDivElement | null>(null);
  const handleTpBarRef = useRef<HTMLDivElement | null>(null);
  const handleEntryBarRef = useRef<HTMLDivElement | null>(null);
  const handleSlBarRef = useRef<HTMLDivElement | null>(null);
  const lblTpTextRef = useRef<HTMLSpanElement | null>(null);
  const lblEntryTextRef = useRef<HTMLSpanElement | null>(null);
  const lblEntryBoxRef = useRef<HTMLDivElement | null>(null);
  const entryLineRef = useRef<HTMLDivElement | null>(null);
  const btnInlineCloseRef = useRef<HTMLButtonElement | null>(null);
  const lblSlBoxRef = useRef<HTMLDivElement | null>(null);
  const lblSlTextRef = useRef<HTMLSpanElement | null>(null);
  const dragGuideRef = useRef<HTMLDivElement | null>(null);
  const dragGuidePriceRef = useRef<HTMLSpanElement | null>(null);
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const barCounterRef = useRef<HTMLSpanElement | null>(null);
  const simRiskRef = useRef<HTMLDivElement | null>(null);
  const simRewardRef = useRef<HTMLDivElement | null>(null);
  const simRrRef = useRef<HTMLDivElement | null>(null);
  const summaryDialogRef = useRef<HTMLDialogElement | null>(null);

  // Mutable engine store
  const eng = useRef({
    datasetByInst: {} as Record<string, Record<string, GenyChartBar[]>>,
    asset: '',
    date: 'ALL',
    tf: 3,
    bars: [] as GenyChartBar[],
    pocStepsByBar: [] as Array<Record<string, string>>,
    cursor: 0,
    playing: false,
    playTimer: null as ReturnType<typeof setInterval> | null,
    autoSyncTimer: null as ReturnType<typeof setInterval> | null,
    inReplay: false,
    pickingMode: null as 'LONG' | 'SHORT' | 'REPLAY_CUT' | null,
    activeOrder: null as ActiveOrder | null,
    tradeMarkers: [] as TradeMarker[],
    demoTrades: [] as DemoTrade[],
    demoStats: { balance: 0, wins: 0, total: 0 },
    dragging: null as 'TP' | 'ENTRY' | 'SL' | null,
    manualQtyOverride: false,
    maxRisk: 100,
    slTicks: 50,
    tpTicks: 100,
    qty: 4,
    speedMs: 600,
    layers: {
      sniper: true,
      geny: true,
      genyHTF: true,
      p30: true,
      p60: true,
      p120: true,
      p240: true,
      pD: true,
      pW: false,
    } as Record<LayerKey, boolean>,
  });

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string, ms = 3600) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), ms);
  }, []);

  const updateOrderBadgeUi = useCallback(() => {
    const ord = eng.current.activeOrder;
    if (!ord) {
      setOrderBadge({
        label: 'SIN ORDEN',
        style: {
          background: '#0d141f',
          color: '#8395a8',
          border: '1px solid rgba(148,163,184,0.16)',
        },
      });
      return;
    }
    const map: Record<string, React.CSSProperties> = {
      PENDING: {
        background: 'rgba(247,183,49,.18)',
        color: '#F7B731',
        border: '1px solid rgba(247,183,49,.45)',
      },
      OPEN: {
        background: 'rgba(25,211,243,.18)',
        color: '#19D3F3',
        border: '1px solid rgba(25,211,243,.45)',
      },
      WIN: {
        background: 'rgba(16,232,138,.2)',
        color: '#10E88A',
        border: '1px solid rgba(16,232,138,.5)',
      },
      LOSS: {
        background: 'rgba(255,77,109,.2)',
        color: '#FF859B',
        border: '1px solid rgba(255,77,109,.5)',
      },
      CLOSED: {
        background: '#1e293b',
        color: '#f8fafc',
        border: '1px solid rgba(148,163,184,.4)',
      },
    };
    setOrderBadge({
      label: `${ord.dir} · ${ord.status}`,
      style: map[ord.status] || {},
    });
  }, []);

  const syncPocEndLabels = useCallback(() => {
    const box = pocLabelsRef.current;
    const container = containerRef.current;
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!box || !container || !chart || !candleSeries) return;

    const { bars, cursor, layers: curLayers } = eng.current;
    if (!bars.length || cursor < 1) {
      box.innerHTML = '';
      return;
    }
    const curBar = bars[cursor - 1];
    const xEnd = chart.timeScale().timeToCoordinate(curBar[0]);
    if (xEnd === null) {
      box.innerHTML = '';
      return;
    }

    const maxRight = container.clientWidth - 88;
    const labelX = Math.min(maxRight, xEnd + 14);
    const h = container.clientHeight - 28;
    let html = '';

    for (const m of POC_META) {
      if (!curLayers[m.k]) continue;
      const val = Number(curBar[m.idx]);
      if (!val || val <= 0) continue;
      const y = candleSeries.priceToCoordinate(val);
      if (y === null || y < 14 || y > h) continue;
      html += `<div class="gc-poc-float gc-mono" style="left:${labelX}px;top:${y - 8}px;color:${m.color}">${m.label}</div>`;
    }
    box.innerHTML = html;
  }, []);

  const syncPositionOverlay = useCallback(() => {
    const overlay = posOverlayRef.current;
    const box = posBoxRef.current;
    const container = containerRef.current;
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!overlay || !box || !container || !chart || !candleSeries) return;

    const { activeOrder: ord, bars, cursor, asset: curAsset } = eng.current;
    if (!ord || !bars.length) {
      overlay.hidden = true;
      return;
    }

    const yEntry = candleSeries.priceToCoordinate(ord.entry);
    const yTP = candleSeries.priceToCoordinate(ord.tp);
    const ySL = candleSeries.priceToCoordinate(ord.sl);
    const yInitTP = candleSeries.priceToCoordinate(ord.initialTp);
    const yInitSL = candleSeries.priceToCoordinate(ord.initialSl);
    if (yEntry === null || yTP === null || ySL === null) {
      overlay.hidden = true;
      return;
    }

    overlay.hidden = false;
    const barIdx = Math.max(0, Math.min(ord.placedIdx, cursor - 1));
    const xStart = chart.timeScale().timeToCoordinate(bars[barIdx][0]);
    const chartW = container.clientWidth - 82;
    const leftPx =
      xStart !== null && xStart > 20 && xStart < chartW - 140
        ? xStart
        : Math.max(40, chartW - 220);
    box.style.left = `${leftPx}px`;
    box.style.width = `${Math.min(220, Math.max(140, chartW - leftPx - 8))}px`;

    if (zoneTpRef.current) {
      const refYTP = ord.status === 'PENDING' ? yTP : yInitTP ?? yTP;
      zoneTpRef.current.style.top = `${Math.min(yEntry, refYTP)}px`;
      zoneTpRef.current.style.height = `${Math.max(2, Math.abs(refYTP - yEntry))}px`;
    }
    if (zoneSlRef.current) {
      const refYSL = ord.status === 'PENDING' ? ySL : yInitSL ?? ySL;
      zoneSlRef.current.style.top = `${Math.min(yEntry, refYSL)}px`;
      zoneSlRef.current.style.height = `${Math.max(2, Math.abs(refYSL - yEntry))}px`;
    }

    const curBar = bars[cursor - 1];
    const tick = curBar[31] || 0.25;
    const tv = getTickValueUsd(curAsset);
    const yCur = candleSeries.priceToCoordinate(curBar[4]);

    if (zoneLiveRef.current) {
      if (ord.status === 'OPEN' && yCur !== null) {
        const flTicks =
          (ord.dir === 'LONG' ? curBar[4] - ord.entry : ord.entry - curBar[4]) / tick;
        zoneLiveRef.current.hidden = false;
        zoneLiveRef.current.style.top = `${Math.min(yEntry, yCur)}px`;
        zoneLiveRef.current.style.height = `${Math.max(2, Math.abs(yCur - yEntry))}px`;
        zoneLiveRef.current.style.background =
          flTicks >= 0 ? 'rgba(0, 255, 136, 0.22)' : 'rgba(255, 59, 92, 0.24)';
      } else {
        zoneLiveRef.current.hidden = true;
      }
    }

    if (handleTpBarRef.current) handleTpBarRef.current.style.top = `${yTP}px`;
    if (handleEntryBarRef.current) handleEntryBarRef.current.style.top = `${yEntry}px`;
    if (handleSlBarRef.current) handleSlBarRef.current.style.top = `${ySL}px`;

    if (lblTpTextRef.current) {
      lblTpTextRef.current.textContent = `${ord.qty} | +$${ord.rewardUsd.toFixed(2)} USD (+${ord.tpTicks}t)`;
    }

    if (ord.status === 'OPEN') {
      const flTicks =
        (ord.dir === 'LONG' ? curBar[4] - ord.entry : ord.entry - curBar[4]) / tick;
      const flUsd = flTicks * tv * ord.qty;
      if (btnInlineCloseRef.current) btnInlineCloseRef.current.hidden = false;
      if (entryLineRef.current) {
        entryLineRef.current.style.borderTop = '2px solid #2962FF';
      }
      if (lblEntryBoxRef.current) lblEntryBoxRef.current.style.borderColor = '#2962FF';
      if (lblEntryTextRef.current) {
        const cls = flUsd >= 0 ? '#00FF88' : '#FF859B';
        lblEntryTextRef.current.innerHTML = `<span style="padding:1px 5px;border-radius:4px;background:#2962FF;color:#fff">${ord.qty}</span> <span style="color:${cls}">${flUsd >= 0 ? '+' : '-'}$${Math.abs(flUsd).toFixed(2)} USD</span>`;
      }
    } else {
      if (btnInlineCloseRef.current) btnInlineCloseRef.current.hidden = true;
      if (entryLineRef.current) {
        entryLineRef.current.style.borderTop = '1px dashed #2962FF';
      }
      if (lblEntryTextRef.current) {
        lblEntryTextRef.current.textContent = `${ord.dir} ${ord.qty} | ${ord.status === 'PENDING' ? 'Limitada' : ord.status} (R:R ${ord.rr})`;
      }
    }

    const slPnlTicks =
      (ord.dir === 'LONG' ? ord.sl - ord.entry : ord.entry - ord.sl) / tick;
    const slPnlUsd = slPnlTicks * tv * ord.qty;
    if (lblSlBoxRef.current && lblSlTextRef.current) {
      if (slPnlUsd >= 0) {
        lblSlBoxRef.current.style.borderColor = '#00FF88';
        lblSlBoxRef.current.style.color = '#00FF88';
        lblSlTextRef.current.textContent = `${ord.qty} | +$${slPnlUsd.toFixed(2)} USD (Trail)`;
      } else {
        lblSlBoxRef.current.style.borderColor = '#FF9800';
        lblSlBoxRef.current.style.color = '#FFB74D';
        lblSlTextRef.current.textContent = `${ord.qty} | -$${Math.abs(slPnlUsd).toFixed(2)} USD (-${ord.slTicks}t)`;
      }
    }
  }, []);

  const syncAllOverlays = useCallback(() => {
    syncPocEndLabels();
    syncPositionOverlay();
  }, [syncPocEndLabels, syncPositionOverlay]);

  const updateLivePosHud = useCallback(() => {
    const hud = livePosHudRef.current;
    if (!hud) return;
    const { activeOrder: ord, bars, cursor, asset: curAsset } = eng.current;
    if (!ord || !bars.length) {
      hud.hidden = true;
      return;
    }
    hud.hidden = false;
    const curBar = bars[cursor - 1];
    const tick = curBar[31] || 0.25;
    if (livePosDetailRef.current) {
      livePosDetailRef.current.textContent = `${ord.dir} ${ord.qty} cta @ ${ord.entry}`;
    }
    const stEl = livePosStateRef.current;
    const pnlEl = livePosPnlRef.current;
    if (!stEl || !pnlEl) return;

    if (ord.status === 'PENDING') {
      hud.style.borderColor = '#F7B731';
      stEl.textContent = '⏳ ORDEN LÍMITE';
      stEl.style.color = '#F7B731';
      pnlEl.textContent = 'Esperando toque...';
      pnlEl.style.color = '#FDE68A';
    } else if (ord.status === 'OPEN') {
      const flTicks =
        (ord.dir === 'LONG' ? curBar[4] - ord.entry : ord.entry - curBar[4]) / tick;
      const flUsd = flTicks * getTickValueUsd(curAsset) * ord.qty;
      const up = flUsd >= 0;
      hud.style.borderColor = up ? '#00FF88' : '#FF3B5C';
      stEl.textContent = '🟢 POSICIÓN ABIERTA';
      stEl.style.color = '#00FF88';
      pnlEl.textContent = `${up ? '+' : '-'}$${Math.abs(flUsd).toFixed(2)} (${flTicks >= 0 ? '+' : ''}${Math.round(flTicks)}t)`;
      pnlEl.style.color = up ? '#00FF88' : '#FF859B';
    } else if (ord.status === 'WIN') {
      hud.style.borderColor = '#00FF88';
      stEl.textContent = '✅ GANADA';
      stEl.style.color = '#00FF88';
      pnlEl.textContent = `+$${ord.rewardUsd.toFixed(2)}`;
      pnlEl.style.color = '#00FF88';
    } else if (ord.status === 'LOSS') {
      hud.style.borderColor = '#FF3B5C';
      stEl.textContent = '🛑 STOP LOSS';
      stEl.style.color = '#FF859B';
      pnlEl.textContent = `-$${ord.riskUsd.toFixed(2)}`;
      pnlEl.style.color = '#FF859B';
    } else {
      hud.style.borderColor = '#94A3B8';
      stEl.textContent = '⚡ CERRADA';
      stEl.style.color = '#E2E8F0';
    }
  }, []);

  const updateHUD = useCallback((b: GenyChartBar, stepMap: Record<string, string>) => {
    const tfCur = eng.current.tf;
    const code = tfCur === 1 ? b[9] : tfCur === 3 ? b[10] : tfCur === 5 ? b[11] : b[12];
    const sc = SNIPER_COLORS[code] || { label: code || '--', badgeStyle: 'background:#1e293b;color:#cbd5e1' };

    if (hudSymRef.current) hudSymRef.current.textContent = `${eng.current.asset} · ${tfCur}m`;
    if (hudTimeRef.current) hudTimeRef.current.textContent = formatUnixUtc(b[0]);
    if (hudOhlcRef.current) {
      hudOhlcRef.current.textContent = `O:${b[1]} H:${b[2]} L:${b[3]} C:${b[4]}`;
    }
    if (hudBadgeRef.current) {
      hudBadgeRef.current.textContent = sc.label;
      hudBadgeRef.current.setAttribute('style', sc.badgeStyle);
    }

    const tick = b[31] > 0 ? b[31] : 0.25;
    const price = b[4];

    if (pocPanelRef.current) {
      pocPanelRef.current.innerHTML = POC_META.map((p) => {
        const val = Number(b[p.idx]);
        const hasVal = val > 0;
        const dist = hasVal ? Math.round((val - price) / tick) : null;
        const step = stepMap[p.k] || 'Base';
        const stepStyle = step.includes('HL')
          ? 'background:rgba(16,232,138,.16);color:#10E88A;border-color:rgba(16,232,138,.4)'
          : step.includes('LH')
            ? 'background:rgba(255,77,109,.16);color:#FF859B;border-color:rgba(255,77,109,.4)'
            : 'background:#0c131d;color:#8395a8;border-color:rgba(148,163,184,.2)';

        let auctionHtml = `<span class="gc-badge" style="background:#0c131d;color:#64748b;border-color:rgba(148,163,184,.2)">--</span>`;
        if (hasVal) {
          if (price > val) {
            auctionHtml = `<span class="gc-badge" style="background:rgba(16,232,138,.18);color:#10E88A;border-color:rgba(16,232,138,.5)" title="Precio encima del POC: Compradores controlan">▲ B</span>`;
          } else if (price < val) {
            auctionHtml = `<span class="gc-badge" style="background:rgba(255,77,109,.18);color:#FF859B;border-color:rgba(255,77,109,.5)" title="Precio debajo del POC: Vendedores controlan">▼ S</span>`;
          } else {
            auctionHtml = `<span class="gc-badge" style="background:rgba(247,183,49,.16);color:#F7B731;border-color:rgba(247,183,49,.4)">━</span>`;
          }
        }

        const distColor = dist === null ? '#475569' : dist >= 0 ? '#10E88A' : '#FF859B';
        return `<div class="gc-data-row gc-poc-row">
          <span style="display:flex;align-items:center;gap:6px">
            <span class="gc-dot" style="background:${p.color}"></span>
            <strong style="color:#fff">${p.label}</strong>
          </span>
          <span style="text-align:center">${auctionHtml}</span>
          <span style="text-align:center"><span class="gc-badge" style="${stepStyle}">${escHtml(step)}</span></span>
          <span style="text-align:right;color:${distColor}">${dist === null ? '--' : `${dist >= 0 ? '+' : ''}${dist}t`}</span>
        </div>`;
      }).join('');
    }

    if (genyPanelRef.current) {
      const gTfs = [
        { name: '1m', g: b[13], d: b[14], s: b[15] },
        { name: '3m', g: b[16], d: b[17], s: b[18] },
        { name: '5m', g: b[19], d: b[20], s: b[21] },
        { name: '15m', g: b[22], d: b[23], s: b[24] },
      ];
      genyPanelRef.current.innerHTML = gTfs
        .map((x) => {
          const dirTxt = x.d === 'A' ? 'Alc' : x.d === 'B' ? 'Baj' : 'N/A';
          const dirCol = x.d === 'A' ? '#00E5FF' : '#FF3B5C';
          const slopeTxt = x.s === 'A' ? '▲ Alc' : x.s === 'B' ? '▼ Baj' : '━ Plana';
          const slopeStyle =
            x.s === 'A'
              ? 'background:rgba(16,232,138,.15);color:#10E88A;border-color:rgba(16,232,138,.35)'
              : x.s === 'B'
                ? 'background:rgba(255,77,109,.15);color:#FF859B;border-color:rgba(255,77,109,.35)'
                : 'background:#0c131d;color:#F7B731;border-color:rgba(148,163,184,.25)';
          const dist = x.g > 0 ? Math.round((price - x.g) / tick) : null;
          const distColor = dist === null ? '#475569' : dist >= 0 ? '#10E88A' : '#FF859B';
          return `<div class="gc-data-row gc-geny-row">
            <strong style="color:#e2e8f0">${x.name}</strong>
            <strong style="color:${dirCol}">${dirTxt}</strong>
            <span style="text-align:center"><span class="gc-badge" style="min-width:62px;text-align:center;${slopeStyle}">${slopeTxt}</span></span>
            <span style="text-align:right;color:${distColor}">${dist === null ? '--' : `${dist >= 0 ? '+' : ''}${dist}t`}</span>
          </div>`;
        })
        .join('');
    }
  }, []);

  const addTradeMarker = useCallback((timeSec: number, isBelow: boolean, text: string, color?: string) => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;
    eng.current.tradeMarkers.push({
      time: timeSec,
      position: isBelow ? 'belowBar' : 'aboveBar',
      color: color || (isBelow ? '#00FF88' : '#FF3B5C'),
      shape: isBelow ? 'arrowUp' : 'arrowDown',
      text,
    });
    eng.current.tradeMarkers.sort((a, b) => a.time - b.time);
    candleSeries.setMarkers(eng.current.tradeMarkers);
  }, []);

  const recordDemoTrade = useCallback(
    (ord: ActiveOrder, exitBar: GenyChartBar, exitPrice: number, reason: string, pnlUsd: number) => {
      const { bars, asset: curAsset, demoTrades: prevTrades } = eng.current;
      const entryTs = bars[ord.placedIdx]?.[0] || exitBar[0];
      const exitTs = exitBar[0];
      const tradeDate = new Date(exitTs * 1000).toISOString().slice(0, 10);
      const root = String(curAsset || '').split(' ')[0].toUpperCase();
      const id = `gc:${root}:${entryTs}:${exitTs}:${ord.dir.toLowerCase()}:${ord.entry}:${exitPrice}:${ord.qty}`;

      const nextTrade: DemoTrade = {
        id,
        num: prevTrades.length + 1,
        asset: curAsset,
        dir: ord.dir,
        qty: ord.qty,
        entry: ord.entry,
        exit: exitPrice,
        stop: ord.initialSl,
        reason,
        pnlUsd: Number(pnlUsd.toFixed(2)),
        entryTs,
        exitTs,
        tradeDate,
      };
      eng.current.demoTrades = [...prevTrades, nextTrade];
      eng.current.demoStats.balance += pnlUsd;
      if (pnlUsd >= 0) eng.current.demoStats.wins++;
      eng.current.demoStats.total++;

      setDemoTrades([...eng.current.demoTrades]);
      setDemoBalance(eng.current.demoStats.balance);
      setDemoWins(eng.current.demoStats.wins);
      setJournalFeedback(null);
      setInReplay(true);
      eng.current.inReplay = true;
    },
    []
  );

  const evaluateActiveOrderOnBar = useCallback(
    (b: GenyChartBar) => {
      const ord = eng.current.activeOrder;
      if (!ord) {
        updateLivePosHud();
        return;
      }
      if (ord.status === 'WIN' || ord.status === 'LOSS' || ord.status === 'CLOSED') {
        updateLivePosHud();
        return;
      }
      const barIdx = eng.current.cursor - 1;
      if (barIdx <= ord.placedIdx) {
        updateLivePosHud();
        return;
      }

      const h = b[2];
      const l = b[3];
      if (ord.status === 'PENDING') {
        if (l <= ord.entry && h >= ord.entry) {
          ord.status = 'OPEN';
          addTradeMarker(b[0], ord.dir === 'LONG', `LLENA ${ord.dir} (${ord.qty})`, '#00E5FF');
          showToast(`⚡ Orden ${ord.dir} (${ord.qty} ctas) LLENA en ${ord.entry}`);
          updateOrderBadgeUi();
        }
      }
      if (ord.status === 'OPEN') {
        const hitSL = ord.dir === 'LONG' ? l <= ord.sl : h >= ord.sl;
        const hitTP = ord.dir === 'LONG' ? h >= ord.tp : l <= ord.tp;
        if (hitSL) {
          const tick = b[31] || 0.25;
          const pnlTicks =
            (ord.dir === 'LONG' ? ord.sl - ord.entry : ord.entry - ord.sl) / tick;
          const pnlUsd = pnlTicks * getTickValueUsd(eng.current.asset) * ord.qty;
          ord.status = pnlUsd >= 0 ? 'WIN' : 'LOSS';
          recordDemoTrade(ord, b, ord.sl, pnlUsd >= 0 ? 'Stop Profit/BE' : 'Stop Loss', pnlUsd);
          addTradeMarker(
            b[0],
            ord.dir !== 'LONG',
            `SL ${pnlUsd >= 0 ? '+' : '-'}$${Math.abs(pnlUsd).toFixed(0)}`,
            pnlUsd >= 0 ? '#00FF88' : '#FF3B5C'
          );
          showToast(
            `${pnlUsd >= 0 ? '🛡️ Stop en Profit/BE' : '🛑 STOP LOSS'}: ${pnlUsd >= 0 ? '+' : '-'}$${Math.abs(pnlUsd).toFixed(2)}`
          );
          updateOrderBadgeUi();
        } else if (hitTP) {
          ord.status = 'WIN';
          recordDemoTrade(ord, b, ord.tp, 'Take Profit', ord.rewardUsd);
          addTradeMarker(b[0], ord.dir !== 'LONG', `TP +$${ord.rewardUsd.toFixed(0)}`, '#00FF88');
          showToast(`✅ TAKE PROFIT: +$${ord.rewardUsd.toFixed(2)}`);
          updateOrderBadgeUi();
        }
      }
      updateLivePosHud();
    },
    [addTradeMarker, recordDemoTrade, showToast, updateLivePosHud, updateOrderBadgeUi]
  );

  const applyComfortableZoom = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.priceScale('right').applyOptions({ autoScale: true });
    const n = eng.current.cursor;
    chart.timeScale().setVisibleLogicalRange({
      from: Math.max(0, n - 65),
      to: n + 6,
    });
    setTimeout(syncAllOverlays, 40);
  }, [syncAllOverlays]);

  const renderUpToCursor = useCallback(
    (resetZoom = false) => {
      const candleSeries = candleSeriesRef.current;
      const genySeries = genySeriesRef.current;
      const genyHtfSeries = genyHtfSeriesRef.current;
      if (!candleSeries || !genySeries || !genyHtfSeries) return;

      const { bars, cursor, tf: curTf, layers: curLayers, pocStepsByBar } = eng.current;
      const slice = bars.slice(0, cursor);
      const candles: unknown[] = [];
      const genyArr: unknown[] = [];
      const genyHtfArr: unknown[] = [];
      const pArrs: Record<string, unknown[]> = {
        p30: [],
        p60: [],
        p120: [],
        p240: [],
        pD: [],
        pW: [],
      };

      for (const b of slice) {
        const t = b[0];
        const code = curTf === 1 ? b[9] : curTf === 3 ? b[10] : curTf === 5 ? b[11] : b[12];
        const sc = SNIPER_COLORS[code];
        const col = curLayers.sniper && sc ? sc.color : b[4] >= b[1] ? '#00FF88' : '#FF3B5C';
        candles.push({
          time: t,
          open: b[1],
          high: b[2],
          low: b[3],
          close: b[4],
          color: col,
          wickColor: col,
          borderColor: col,
        });

        const g =
          curTf === 1
            ? { val: b[13], dir: b[14] }
            : curTf === 3
              ? { val: b[16], dir: b[17] }
              : curTf === 5
                ? { val: b[19], dir: b[20] }
                : { val: b[22], dir: b[23] };

        if (curLayers.geny && g.val > 0) {
          genyArr.push({
            time: t,
            value: g.val,
            color: g.dir === 'A' ? '#00E5FF' : '#FF3B5C',
          });
        }
        if (curLayers.genyHTF && b[22] > 0) {
          genyHtfArr.push({ time: t, value: b[22] });
        }
        for (const m of POC_META) {
          if (curLayers[m.k] && Number(b[m.idx]) > 0) {
            pArrs[m.k].push({ time: t, value: b[m.idx] });
          }
        }
      }

      candleSeries.setData(candles);
      genySeries.setData(genyArr);
      genyHtfSeries.setData(genyHtfArr);
      for (const m of POC_META) {
        pocSeriesRef.current[m.k]?.setData(pArrs[m.k]);
      }

      if (resetZoom && slice.length > 0) {
        applyComfortableZoom();
      }

      if (scrubberRef.current) {
        scrubberRef.current.max = String(Math.max(1, bars.length));
        scrubberRef.current.value = String(cursor);
        const pct = bars.length > 1 ? Math.round((cursor / bars.length) * 100) : 100;
        scrubberRef.current.style.setProperty('--gc-progress', `${pct}%`);
      }
      if (barCounterRef.current) {
        barCounterRef.current.textContent = `${cursor} / ${bars.length}`;
      }

      if (slice.length > 0) {
        const curBar = slice[slice.length - 1];
        evaluateActiveOrderOnBar(curBar);
        updateHUD(curBar, pocStepsByBar[cursor - 1] || {});
        syncAllOverlays();
      }
    },
    [applyComfortableZoom, evaluateActiveOrderOnBar, syncAllOverlays, updateHUD]
  );

  const stopPlay = useCallback(() => {
    eng.current.playing = false;
    if (eng.current.playTimer) {
      clearInterval(eng.current.playTimer);
      eng.current.playTimer = null;
    }
    setPlaying(false);
  }, []);

  const startPlay = useCallback(() => {
    if (!eng.current.bars.length) return;
    if (eng.current.cursor >= eng.current.bars.length) {
      eng.current.cursor = Math.min(40, eng.current.bars.length);
      if (eng.current.activeOrder) eng.current.activeOrder.placedIdx = eng.current.cursor - 1;
      applyComfortableZoom();
    }
    eng.current.playing = true;
    setPlaying(true);
    if (eng.current.playTimer) clearInterval(eng.current.playTimer);
    eng.current.playTimer = setInterval(() => {
      if (eng.current.cursor < eng.current.bars.length) {
        eng.current.cursor++;
        renderUpToCursor(false);
      } else {
        stopPlay();
      }
    }, eng.current.speedMs);
  }, [applyComfortableZoom, renderUpToCursor, stopPlay]);

  const computeAutoContracts = useCallback((slT: number) => {
    const tv = getTickValueUsd(eng.current.asset);
    const riskPerContract = Math.max(0.01, slT * tv);
    return Math.max(1, Math.floor(Math.max(1, eng.current.maxRisk) / riskPerContract));
  }, []);

  const recalcOrderMetrics = useCallback(
    (recalcQtyFromRisk = true) => {
      const ord = eng.current.activeOrder;
      if (!ord || !eng.current.bars.length) return;
      const tick = (eng.current.bars[eng.current.cursor - 1] || [])[31] || 0.25;
      const tv = getTickValueUsd(eng.current.asset);
      const slTicks = Math.max(0, Math.round(Math.abs(ord.entry - ord.sl) / tick));
      const tpTicks = Math.max(0, Math.round(Math.abs(ord.tp - ord.entry) / tick));

      if (recalcQtyFromRisk && !eng.current.manualQtyOverride && ord.status === 'PENDING' && slTicks > 0) {
        ord.qty = computeAutoContracts(slTicks);
        eng.current.qty = ord.qty;
        setQtyInput(ord.qty);
      }

      ord.slTicks = slTicks;
      ord.tpTicks = tpTicks;
      ord.riskUsd = slTicks * tv * ord.qty;
      ord.rewardUsd = tpTicks * tv * ord.qty;
      ord.rr = slTicks > 0 ? (tpTicks / slTicks).toFixed(2) : '∞';

      eng.current.slTicks = slTicks;
      eng.current.tpTicks = tpTicks;
      setSlTicksInput(slTicks);
      setTpTicksInput(tpTicks);

      if (simRiskRef.current) simRiskRef.current.textContent = `-$${ord.riskUsd.toFixed(0)}`;
      if (simRewardRef.current) simRewardRef.current.textContent = `+$${ord.rewardUsd.toFixed(0)}`;
      if (simRrRef.current) simRrRef.current.textContent = `1 : ${ord.rr}`;
    },
    [computeAutoContracts]
  );

  const recalcAutoQtyAndPreview = useCallback(
    (changedField?: 'risk' | 'qty' | 'sl' | 'tp') => {
      const slT = Math.max(1, eng.current.slTicks || 50);
      const tpT = Math.max(1, eng.current.tpTicks || 100);
      if (!eng.current.manualQtyOverride) {
        const nextQty = computeAutoContracts(slT);
        eng.current.qty = nextQty;
        setQtyInput(nextQty);
      }
      const qty = Math.max(1, eng.current.qty || 1);
      const tv = getTickValueUsd(eng.current.asset);
      if (simRiskRef.current) simRiskRef.current.textContent = `-$${(slT * tv * qty).toFixed(0)}`;
      if (simRewardRef.current) simRewardRef.current.textContent = `+$${(tpT * tv * qty).toFixed(0)}`;
      if (simRrRef.current) simRrRef.current.textContent = `1 : ${(tpT / slT).toFixed(2)}`;

      const ord = eng.current.activeOrder;
      if (ord && (ord.status === 'PENDING' || ord.status === 'OPEN') && eng.current.bars.length) {
        const tick = (eng.current.bars[eng.current.cursor - 1] || [])[31] || 0.25;
        const isLong = ord.dir === 'LONG';
        if (ord.status === 'PENDING') {
          ord.qty = qty;
          ord.sl = Number((isLong ? ord.entry - slT * tick : ord.entry + slT * tick).toFixed(4));
          ord.tp = Number((isLong ? ord.entry + tpT * tick : ord.entry - tpT * tick).toFixed(4));
          ord.initialSl = ord.sl;
          ord.initialTp = ord.tp;
        } else if (changedField === 'sl') {
          ord.sl = Number((isLong ? ord.entry - slT * tick : ord.entry + slT * tick).toFixed(4));
        } else if (changedField === 'tp') {
          ord.tp = Number((isLong ? ord.entry + tpT * tick : ord.entry - tpT * tick).toFixed(4));
        }
        recalcOrderMetrics(false);
        syncPositionOverlay();
      }
    },
    [computeAutoContracts, recalcOrderMetrics, syncPositionOverlay]
  );

  const loadActiveSeries = useCallback(
    (keepRatio = false, targetAsset?: string, targetDate?: string, targetTf?: number) => {
      stopPlay();
      eng.current.activeOrder = null;
      eng.current.manualQtyOverride = false;
      updateOrderBadgeUi();
      updateLivePosHud();

      const curAsset = targetAsset ?? eng.current.asset;
      const curDate = targetDate ?? eng.current.date;
      const curTf = targetTf ?? eng.current.tf;
      const instMap = eng.current.datasetByInst[curAsset] || {};
      const dateKeys = Object.keys(instMap).sort();

      let raw: GenyChartBar[] = [];
      if (curDate === 'ALL') {
        for (const d of dateKeys) {
          raw = raw.concat(instMap[d] || []);
        }
      } else {
        raw = instMap[curDate] || [];
      }

      const prevRatio =
        keepRatio && eng.current.bars.length > 0
          ? eng.current.cursor / eng.current.bars.length
          : 1;
      eng.current.bars = resampleBars(raw, curTf);
      eng.current.pocStepsByBar = computePocSteps(eng.current.bars);
      eng.current.cursor = eng.current.bars.length
        ? Math.max(1, Math.min(eng.current.bars.length, Math.round(prevRatio * eng.current.bars.length)))
        : 0;

      const tick = (eng.current.bars[0] || [])[31] || 0.25;
      candleSeriesRef.current?.applyOptions({
        priceFormat: { type: 'price', precision: 2, minMove: tick },
      });

      renderUpToCursor(true);
      recalcAutoQtyAndPreview();
    },
    [recalcAutoQtyAndPreview, renderUpToCursor, stopPlay, updateLivePosHud, updateOrderBadgeUi]
  );

  const createOrderAt = useCallback(
    (dir: 'LONG' | 'SHORT', entryPrice: number) => {
      if (!eng.current.bars.length) return;
      const curBar = eng.current.bars[eng.current.cursor - 1];
      const tick = curBar[31] || 0.25;
      const slT = Math.max(1, eng.current.slTicks || 50);
      const tpT = Math.max(1, eng.current.tpTicks || 100);
      if (!eng.current.manualQtyOverride) {
        eng.current.qty = computeAutoContracts(slT);
        setQtyInput(eng.current.qty);
      }
      const qty = Math.max(1, eng.current.qty || 1);
      const isLong = dir === 'LONG';
      const sl = Number((isLong ? entryPrice - slT * tick : entryPrice + slT * tick).toFixed(4));
      const tp = Number((isLong ? entryPrice + tpT * tick : entryPrice - tpT * tick).toFixed(4));
      const isImmediate = Math.abs(entryPrice - curBar[4]) <= tick * 2;

      eng.current.activeOrder = {
        dir,
        entry: entryPrice,
        sl,
        initialSl: sl,
        tp,
        initialTp: tp,
        qty,
        placedIdx: eng.current.cursor - 1,
        status: isImmediate ? 'OPEN' : 'PENDING',
        slTicks: slT,
        tpTicks: tpT,
        riskUsd: 0,
        rewardUsd: 0,
        rr: '2.00',
      };
      if (isImmediate) {
        addTradeMarker(curBar[0], dir === 'LONG', `ENTRADA ${dir} (${qty})`);
      }
      recalcOrderMetrics(false);
      updateOrderBadgeUi();
      syncPositionOverlay();
      updateLivePosHud();

      if (eng.current.cursor >= eng.current.bars.length) {
        showToast(
          '💡 Estás en la última vela. Retrocede con el slider o usa ⏪ Market Replay para simular.',
          4400
        );
      } else {
        showToast(
          `🎯 Orden ${dir === 'LONG' ? 'LARGA' : 'CORTA'} (${qty} ctas) lista — dale ▶ PLAY o +1 ▶`
        );
      }
    },
    [addTradeMarker, computeAutoContracts, recalcOrderMetrics, showToast, syncPositionOverlay, updateLivePosHud, updateOrderBadgeUi]
  );

  // Fetch data from Supabase backend API
  const fetchFromSupabase = useCallback(
    async (opts?: { instrument?: string; date?: string; noSync?: boolean; silent?: boolean }) => {
      const reqInst = opts?.instrument ?? eng.current.asset;
      const reqDate = opts?.date ?? eng.current.date ?? 'ALL';
      const params = new URLSearchParams();
      if (reqInst) params.set('instrument', reqInst);
      params.set('date', reqDate || 'ALL');
      params.set('maxDays', '14');
      if (opts?.noSync) params.set('noSync', '1');

      if (!opts?.silent) setLoading(true);
      try {
        const res = await fetch(`/api/genychart/data?${params.toString()}`, {
          cache: 'no-store',
        });
        if (res.status === 401) {
          window.location.href = '/login?next=/genychart';
          return;
        }
        if (res.status === 403) {
          window.location.href = '/renovar';
          return;
        }
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Error cargando datos de mercado');

        const instList: string[] = Array.isArray(json.instruments) ? json.instruments : [];
        const dateList: string[] = Array.isArray(json.dates) ? json.dates : [];
        const resolvedInst = json.instrument || pickDefaultAsset(instList);
        const resolvedDate = json.date || 'ALL';

        if (resolvedInst && json.days && typeof json.days === 'object') {
          eng.current.datasetByInst[resolvedInst] = {
            ...(eng.current.datasetByInst[resolvedInst] || {}),
            ...json.days,
          };
        }

        const wasAtEnd = eng.current.cursor >= eng.current.bars.length - 1;
        eng.current.asset = resolvedInst;
        eng.current.date = resolvedDate;

        setDataSourceMode('supabase');
        setInstruments(instList);
        setDates(dateList);
        setAsset(resolvedInst);
        setDateFilter(resolvedDate);
        if (json.sync) setSyncMeta(json.sync);
        if (json.syncWarning && !opts?.silent) {
          showToast(`⚠️ Aviso de sincronización: ${json.syncWarning}`, 4500);
        }

        if (
          opts?.silent &&
          eng.current.bars.length > 0 &&
          wasAtEnd &&
          !eng.current.inReplay &&
          !eng.current.playing &&
          !eng.current.activeOrder
        ) {
          const instMap = eng.current.datasetByInst[resolvedInst] || {};
          const keys = Object.keys(instMap).sort();
          const raw =
            resolvedDate === 'ALL'
              ? keys.flatMap((d) => instMap[d] || [])
              : instMap[resolvedDate] || [];
          eng.current.bars = resampleBars(raw, eng.current.tf);
          eng.current.pocStepsByBar = computePocSteps(eng.current.bars);
          eng.current.cursor = eng.current.bars.length;
          renderUpToCursor(false);
        } else if (chartRef.current) {
          loadActiveSeries(false, resolvedInst, resolvedDate, eng.current.tf);
        }
      } catch (err) {
        if (!opts?.silent) {
          showToast(
            `⚠️ ${err instanceof Error ? err.message : 'No se pudieron cargar los datos'}`,
            4800
          );
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [loadActiveSeries, renderUpToCursor, showToast]
  );

  const handleManualSync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/genychart/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ force: isAdmin }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Error al sincronizar');
      if (json.sync) setSyncMeta(json.sync);
      await fetchFromSupabase({ noSync: true, silent: true });
      if (json.skipped && json.reason === 'cooldown') {
        showToast('✅ Ingresarios Database ya tiene los datos más recientes');
      } else {
        showToast(`✅ Ingresarios Database actualizada (${json.barsProcessed || 0} velas procesadas)`);
      }
    } catch (err) {
      showToast(`⚠️ ${err instanceof Error ? err.message : 'Error sincronizando'}`, 4800);
    } finally {
      setSyncing(false);
    }
  }, [fetchFromSupabase, isAdmin, showToast]);

  const openReplaySummaryModal = useCallback(() => {
    setJournalFeedback(null);
    summaryDialogRef.current?.showModal();
  }, []);

  const handleSendToJournal = useCallback(async () => {
    const trades = eng.current.demoTrades;
    if (!trades.length) return;
    setJournalBusy(true);
    setJournalFeedback(null);
    try {
      const res = await fetch('/api/genychart/journal', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trades }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se pudo guardar en tu bitácora');

      const msg =
        json.added > 0
          ? `Se agregaron ${json.added} operación(es) a tu Bitácora en Geny Pro.${json.skipped ? ` (${json.skipped} ya existían).` : ''}`
          : 'Estas operaciones ya estaban registradas en tu Bitácora.';
      setJournalFeedback({ ok: true, text: msg });
      showToast(`📓 ${msg}`, 4500);
    } catch (err) {
      setJournalFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Error guardando en bitácora',
      });
    } finally {
      setJournalBusy(false);
    }
  }, [showToast]);

  // Check if LightweightCharts is already available (e.g. client-side navigation / cached)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.LightweightCharts) {
      setLcReady(true);
    }
  }, []);

  // Initialize Lightweight Charts canvas once script is ready
  useEffect(() => {
    if (!lcReady || !containerRef.current || chartRef.current) return;
    const LWC = window.LightweightCharts;
    if (!LWC) return;

    const container = containerRef.current;
    const chart = LWC.createChart(container, {
      layout: {
        background: { color: '#060A10' },
        textColor: '#94A3B8',
        fontFamily: 'DM Mono, JetBrains Mono, monospace',
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: '#0E1622' },
        horzLines: { color: '#0E1622' },
      },
      crosshair: { mode: LWC.CrosshairMode?.Normal ?? 0 },
      rightPriceScale: {
        borderColor: '#1E2B38',
        autoScale: true,
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: '#1E2B38',
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 12,
        rightOffset: 6,
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#00FF88',
      downColor: '#FF3B5C',
      borderVisible: false,
      wickUpColor: '#00FF88',
      wickDownColor: '#FF3B5C',
    });

    const ignoreAutoscale = () => null;
    const genySeries = chart.addLineSeries({
      color: '#00E5FF',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      autoscaleInfoProvider: ignoreAutoscale,
    });
    const genyHtfSeries = chart.addLineSeries({
      color: '#FFFFFF',
      lineWidth: 2,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      autoscaleInfoProvider: ignoreAutoscale,
    });

    const pocMap: Record<string, LcSeries> = {};
    for (const m of POC_META) {
      pocMap[m.k] = chart.addLineSeries({
        color: m.color,
        lineWidth: m.lw,
        lineType: 1,
        lineStyle: m.ls,
        priceLineVisible: false,
        lastValueVisible: false,
        title: '',
        autoscaleInfoProvider: ignoreAutoscale,
      });
    }

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    genySeriesRef.current = genySeries;
    genyHtfSeriesRef.current = genyHtfSeries;
    pocSeriesRef.current = pocMap;

    const ro = new ResizeObserver(() => {
      chart.applyOptions({
        width: container.clientWidth,
        height: container.clientHeight,
      });
      syncAllOverlays();
    });
    ro.observe(container);

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => syncAllOverlays());
    const onWheel = () => requestAnimationFrame(syncAllOverlays);
    const onMouseUpContainer = () => requestAnimationFrame(syncAllOverlays);
    container.addEventListener('wheel', onWheel, { passive: true });
    container.addEventListener('mouseup', onMouseUpContainer);

    chart.subscribeClick((param) => {
      const mode = eng.current.pickingMode;
      if (!mode || !param.point || !eng.current.bars.length) return;

      if (mode === 'REPLAY_CUT') {
        if (param.time) {
          const idx = eng.current.bars.findIndex((b) => b[0] >= param.time!);
          if (idx >= 0) {
            stopPlay();
            eng.current.inReplay = true;
            setInReplay(true);
            eng.current.cursor = idx + 1;
            eng.current.activeOrder = null;
            eng.current.tradeMarkers = [];
            candleSeries.setMarkers([]);
            updateOrderBadgeUi();
            updateLivePosHud();
            renderUpToCursor(true);
            showToast(
              `⏪ Market Replay desde ${formatUnixUtc(eng.current.bars[idx][0])} — dibuja tu orden o dale ▶ PLAY`
            );
          }
        }
        eng.current.pickingMode = null;
        setPickBannerText('');
        return;
      }

      const price = candleSeries.coordinateToPrice(param.point.y);
      if (price !== null && Number.isFinite(price)) {
        const curBar = eng.current.bars[eng.current.cursor - 1];
        const tick = curBar?.[31] || 0.25;
        const rounded = Number((Math.round(price / tick) * tick).toFixed(4));
        createOrderAt(mode, rounded);
        eng.current.pickingMode = null;
        setPickBannerText('');
      }
    });

    if (eng.current.asset && Object.keys(eng.current.datasetByInst).length > 0) {
      loadActiveSeries(false);
    }

    return () => {
      stopPlay();
      ro.disconnect();
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('mouseup', onMouseUpContainer);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      genySeriesRef.current = null;
      genyHtfSeriesRef.current = null;
      pocSeriesRef.current = {};
    };
  }, [
    createOrderAt,
    lcReady,
    loadActiveSeries,
    renderUpToCursor,
    showToast,
    stopPlay,
    syncAllOverlays,
    updateLivePosHud,
    updateOrderBadgeUi,
  ]);

  // Initial load + saved autosync interval
  useEffect(() => {
    try {
      const saved = localStorage.getItem('genychart_autosync_ms');
      if (saved !== null) setAutoSyncMs(Number(saved) || 0);
    } catch {
      // Ignore storage failures
    }
    fetchFromSupabase();
  }, [fetchFromSupabase]);

  useEffect(() => {
    if (eng.current.autoSyncTimer) {
      clearInterval(eng.current.autoSyncTimer);
      eng.current.autoSyncTimer = null;
    }
    try {
      localStorage.setItem('genychart_autosync_ms', String(autoSyncMs));
    } catch {
      // Ignore storage failures
    }
    if (autoSyncMs > 0 && dataSourceMode === 'supabase') {
      eng.current.autoSyncTimer = setInterval(() => {
        if (!eng.current.inReplay && !eng.current.playing && !eng.current.activeOrder) {
          fetchFromSupabase({ silent: true });
        }
      }, autoSyncMs);
    }
    return () => {
      if (eng.current.autoSyncTimer) {
        clearInterval(eng.current.autoSyncTimer);
        eng.current.autoSyncTimer = null;
      }
    };
  }, [autoSyncMs, dataSourceMode, fetchFromSupabase]);

  // Dragging handles (mouse listeners) + keyboard shortcuts + Safari dialog light-dismiss fallback
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!eng.current.dragging || !eng.current.activeOrder || !eng.current.bars.length) return;
      const container = containerRef.current;
      const candleSeries = candleSeriesRef.current;
      if (!container || !candleSeries) return;

      const rect = container.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const rawPrice = candleSeries.coordinateToPrice(y);
      if (rawPrice === null || !Number.isFinite(rawPrice)) return;
      const tick = (eng.current.bars[eng.current.cursor - 1] || [])[31] || 0.25;
      const p = Number((Math.round(rawPrice / tick) * tick).toFixed(4));
      const ord = eng.current.activeOrder;

      if (eng.current.dragging === 'TP') {
        ord.tp = p;
        if (ord.status === 'PENDING') ord.initialTp = p;
      } else if (eng.current.dragging === 'SL') {
        ord.sl = p;
        if (ord.status === 'PENDING') ord.initialSl = p;
      } else if (eng.current.dragging === 'ENTRY') {
        if (ord.status === 'OPEN') {
          showToast('Orden ya activa: mueve TP o SL (para Trailing/BE)', 2000);
          return;
        }
        const diff = p - ord.entry;
        ord.entry = p;
        ord.tp = Number((ord.tp + diff).toFixed(4));
        ord.sl = Number((ord.sl + diff).toFixed(4));
        ord.initialTp = ord.tp;
        ord.initialSl = ord.sl;
      }

      recalcOrderMetrics(true);
      syncPositionOverlay();

      const guide = dragGuideRef.current;
      const guidePrice = dragGuidePriceRef.current;
      const gy = candleSeries.priceToCoordinate(p);
      if (guide && guidePrice && gy !== null) {
        const gCol =
          eng.current.dragging === 'TP'
            ? '#00FF88'
            : eng.current.dragging === 'SL'
              ? '#FF3B5C'
              : '#00E5FF';
        guide.hidden = false;
        guide.style.top = `${gy}px`;
        guide.style.borderColor = gCol;
        guidePrice.textContent = p.toFixed(2);
        guidePrice.style.background = gCol;
        guidePrice.style.color = eng.current.dragging === 'SL' ? '#FFFFFF' : '#000000';
      }
    };

    const onMouseUp = () => {
      if (!eng.current.dragging) return;
      eng.current.dragging = null;
      if (dragGuideRef.current) dragGuideRef.current.hidden = true;
      chartRef.current?.applyOptions({ handleScroll: true, handleScale: true });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && eng.current.pickingMode) {
        eng.current.pickingMode = null;
        setPickBannerText('');
        return;
      }
      if (summaryDialogRef.current?.open) return;

      const tag = (e.target as HTMLElement)?.tagName || '';
      const isFormField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';

      if (e.code === 'ArrowRight' && !isFormField) {
        stopPlay();
        if (eng.current.cursor < eng.current.bars.length) {
          eng.current.cursor++;
          renderUpToCursor(false);
        }
      } else if (e.code === 'ArrowLeft' && !isFormField) {
        stopPlay();
        if (eng.current.cursor > 1) {
          eng.current.cursor--;
          renderUpToCursor(false);
        }
      } else if (e.code === 'Space' && !isFormField && tag !== 'BUTTON') {
        e.preventDefault();
        if (eng.current.playing) stopPlay();
        else startPlay();
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);

    // Light-dismiss fallback for browsers lacking <dialog closedby="any">
    const dialog = summaryDialogRef.current;
    let cleanupDialogFallback: (() => void) | undefined;
    if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const outside = (ev: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      const onPtrDown = (ev: PointerEvent) => {
        pressedOutside = outside(ev);
      };
      const onPtrUp = (ev: PointerEvent) => {
        if (pressedOutside && outside(ev)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onPtrDown);
      dialog.addEventListener('pointerup', onPtrUp);
      cleanupDialogFallback = () => {
        dialog.removeEventListener('pointerdown', onPtrDown);
        dialog.removeEventListener('pointerup', onPtrUp);
      };
    }

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown);
      cleanupDialogFallback?.();
    };
  }, [recalcOrderMetrics, renderUpToCursor, showToast, startPlay, stopPlay, syncPositionOverlay]);

  const startHandleDrag = (which: 'TP' | 'ENTRY' | 'SL') => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    eng.current.dragging = which;
    chartRef.current?.applyOptions({ handleScroll: false, handleScale: false });
  };

  const handleAssetChange = async (nextAsset: string) => {
    setAsset(nextAsset);
    eng.current.asset = nextAsset;
    if (dataSourceMode === 'supabase') {
      await fetchFromSupabase({ instrument: nextAsset, date: eng.current.date, noSync: true });
    } else {
      loadActiveSeries(false, nextAsset, eng.current.date, eng.current.tf);
    }
  };

  const handleDateChange = async (nextDate: string) => {
    setDateFilter(nextDate);
    eng.current.date = nextDate;
    if (
      dataSourceMode === 'supabase' &&
      nextDate !== 'ALL' &&
      !eng.current.datasetByInst[eng.current.asset]?.[nextDate]
    ) {
      await fetchFromSupabase({ instrument: eng.current.asset, date: nextDate, noSync: true });
    } else {
      loadActiveSeries(false, eng.current.asset, nextDate, eng.current.tf);
    }
  };

  const handleTfChange = (nextTf: number) => {
    setTf(nextTf);
    eng.current.tf = nextTf;
    loadActiveSeries(true, eng.current.asset, eng.current.date, nextTf);
  };

  const handleToggleLayer = (key: LayerKey) => {
    const next = { ...layers, [key]: !layers[key] };
    setLayers(next);
    eng.current.layers = next;
    renderUpToCursor(false);
  };

  const handleCloseMarket = () => {
    const ord = eng.current.activeOrder;
    if (!ord || ord.status !== 'OPEN' || !eng.current.bars.length) {
      showToast('No hay una orden abierta para cerrar');
      return;
    }
    const curBar = eng.current.bars[eng.current.cursor - 1];
    const tick = curBar[31] || 0.25;
    const pnlTicks =
      (ord.dir === 'LONG' ? curBar[4] - ord.entry : ord.entry - curBar[4]) / tick;
    const pnlUsd = pnlTicks * getTickValueUsd(eng.current.asset) * ord.qty;
    ord.status = 'CLOSED';
    recordDemoTrade(ord, curBar, curBar[4], 'Cierre Market', pnlUsd);
    addTradeMarker(
      curBar[0],
      ord.dir !== 'LONG',
      `MKT ${pnlUsd >= 0 ? '+' : '-'}$${Math.abs(pnlUsd).toFixed(0)}`,
      pnlUsd >= 0 ? '#00FF88' : '#FF3B5C'
    );
    updateOrderBadgeUi();
    syncPositionOverlay();
    updateLivePosHud();
    showToast(`⚡ Cerrada a Market: ${pnlUsd >= 0 ? '+' : '-'}$${Math.abs(pnlUsd).toFixed(2)}`);
  };

  const handleExitReplay = () => {
    stopPlay();
    eng.current.inReplay = false;
    eng.current.pickingMode = null;
    setInReplay(false);
    setPickBannerText('');

    eng.current.activeOrder = null;
    eng.current.tradeMarkers = [];
    candleSeriesRef.current?.setMarkers([]);
    syncPositionOverlay();
    updateOrderBadgeUi();
    updateLivePosHud();
    eng.current.cursor = eng.current.bars.length;
    renderUpToCursor(true);

    if (eng.current.demoTrades.length > 0) {
      openReplaySummaryModal();
    } else {
      showToast('⏹ Saliste de Market Replay — gráfica completa');
    }
  };

  const handleLocalCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const radarTexts: string[] = [];
    const pocTexts: string[] = [];
    for (const f of files) {
      const txt = await f.text();
      if (f.name.includes('POC_Changes')) pocTexts.push(txt);
      else if (f.name.includes('Radar')) radarTexts.push(txt);
    }
    if (!radarTexts.length) {
      showToast('Selecciona al menos un archivo GenyLab_Radar_*.csv');
      return;
    }
    const parsed = parseLocalCsvFiles(radarTexts, pocTexts);
    eng.current.datasetByInst = parsed.data;
    const nextAsset = pickDefaultAsset(parsed.instruments);
    eng.current.asset = nextAsset;
    eng.current.date = 'ALL';
    setDataSourceMode('local');
    setInstruments(parsed.instruments);
    setDates(parsed.dates);
    setAsset(nextAsset);
    setDateFilter('ALL');
    loadActiveSeries(false, nextAsset, 'ALL', eng.current.tf);
    e.target.value = '';
    showToast('✅ CSVs cargados localmente en GenyChart');
  };

  // Derived summary metrics
  const grossWin = demoTrades.filter((t) => t.pnlUsd > 0).reduce((s, t) => s + t.pnlUsd, 0);
  const grossLoss = Math.abs(
    demoTrades.filter((t) => t.pnlUsd < 0).reduce((s, t) => s + t.pnlUsd, 0)
  );
  const netPnl = grossWin - grossLoss;
  const sumWinRate = demoTrades.length
    ? Math.round((demoTrades.filter((t) => t.pnlUsd >= 0).length / demoTrades.length) * 100)
    : 0;
  const profitFactor =
    grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : grossWin > 0 ? '∞' : '0.00';

  const syncLabel = syncMeta?.last_sync_at
    ? new Date(syncMeta.last_sync_at).toLocaleTimeString('es', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Pendiente';

  return (
    <div className="gc-app">
      <Script
        src="/vendor/lightweight-charts.js"
        strategy="afterInteractive"
        onReady={() => setLcReady(true)}
      />

      {/* TOP BAR */}
      <header className="gc-header">
        <div className="gc-header-left">
          <a href="/" className="gc-back" title="Regresar al panel principal de Geny Pro">
            ← Geny Pro
          </a>

          <div className="gc-brand">
            <span className="gc-brand-dot" aria-hidden="true" />
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span className="gc-brand-title">
                  GENY<span>CHART</span>
                </span>
                <span className="gc-brand-by">
                  by <b>Ingresarios</b>
                </span>
                <span className="gc-ver gc-mono">v1.1.0</span>
              </div>
            </div>
          </div>

          <select
            aria-label="Seleccionar futuro"
            className="gc-select gc-mono"
            value={asset}
            onChange={(e) => handleAssetChange(e.target.value)}
            disabled={!instruments.length}
          >
            {instruments.length ? (
              instruments.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))
            ) : (
              <option value="">Sin activos</option>
            )}
          </select>

          <select
            aria-label="Seleccionar fecha"
            className="gc-select is-cyan gc-mono"
            value={dateFilter}
            onChange={(e) => handleDateChange(e.target.value)}
          >
            {dates.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value="ALL">Todos los días</option>
          </select>

          <div className="gc-tf-group" role="group" aria-label="Temporalidad">
            {[1, 3, 5, 15].map((m) => (
              <button
                key={m}
                type="button"
                className={`gc-tf-btn gc-mono ${tf === m ? 'active' : ''}`}
                onClick={() => handleTfChange(m)}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        <div className="gc-header-right">
          <button
            type="button"
            className={`gc-pill ${layers.sniper ? '' : 'off'}`}
            onClick={() => handleToggleLayer('sniper')}
          >
            <span className="gc-dot" style={{ background: '#FF00FF' }} />
            Sniper
          </button>
          <button
            type="button"
            className={`gc-pill ${layers.geny ? '' : 'off'}`}
            onClick={() => handleToggleLayer('geny')}
          >
            <span className="gc-dot" style={{ background: '#00E5FF' }} />
            Geny
          </button>
          <button
            type="button"
            className={`gc-pill ${layers.genyHTF ? '' : 'off'}`}
            onClick={() => handleToggleLayer('genyHTF')}
          >
            <span className="gc-dot" style={{ background: '#FFFFFF' }} />
            Geny 15m
          </button>

          {POC_META.map((m) => (
            <button
              key={m.k}
              type="button"
              className={`gc-pill ${layers[m.k] ? '' : 'off'}`}
              onClick={() => handleToggleLayer(m.k)}
            >
              <span className="gc-dot" style={{ background: m.color }} />
              {m.label}
            </button>
          ))}

          <span
            className={`gc-sync-badge gc-mono ${syncMeta?.last_sync_status === 'error' ? 'warn' : ''}`}
            title={`Ingresarios Database · ${syncMeta?.last_bars_count || 0} velas`}
          >
            ● Ingresarios DB · {syncLabel}
          </span>

          <button
            type="button"
            className="gc-btn cyan"
            disabled={syncing}
            onClick={handleManualSync}
            title="Actualizar velas desde Ingresarios Database"
          >
            {syncing ? '⏳ Sincronizando…' : '↻ Sincronizar'}
          </button>

          <select
            aria-label="Intervalo de auto-sincronización"
            className="gc-select is-cyan gc-mono"
            value={autoSyncMs}
            onChange={(e) => {
              const v = Number(e.target.value) || 0;
              setAutoSyncMs(v);
              showToast(`⏱️ Auto-sync ${v === 0 ? 'OFF' : v === 60000 ? '1m' : '5m'}`);
            }}
          >
            <option value={0}>Auto: OFF</option>
            <option value={60000}>Auto: 1m</option>
            <option value={300000}>Auto: 5m</option>
          </select>

          {isAdmin ? (
            <a
              href="/admin/integraciones#genychart"
              className="gc-icon-btn"
              title="Configurar Drive API e Ingesta VPS (Admin)"
            >
              ⚙
            </a>
          ) : null}

          <label className="gc-icon-btn" title="Cargar CSVs locales (modo offline)">
            📂
            <input
              type="file"
              multiple
              accept=".csv"
              style={{ display: 'none' }}
              onChange={handleLocalCsvUpload}
            />
          </label>

          <button
            type="button"
            className="gc-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            title="Mostrar u ocultar panel lateral"
          >
            {sidebarOpen ? 'Panel ▶' : '◀ Panel'}
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="gc-workspace">
        <div className="gc-chart-wrap">
          <div ref={containerRef} className="gc-chart-canvas" />

          {/* Floating POC Labels at line ends */}
          <div ref={pocLabelsRef} className="gc-overlay gc-poc-overlay" />

          {/* Interactive TradingView-style Position Overlay */}
          <div ref={posOverlayRef} hidden className="gc-overlay gc-pos-overlay">
            <div ref={dragGuideRef} hidden className="gc-drag-guide">
              <span ref={dragGuidePriceRef} className="gc-drag-guide-price gc-mono" />
            </div>

            <div ref={posBoxRef} className="gc-pos-box" style={{ left: '50%', width: 220 }}>
              <div ref={zoneTpRef} className="gc-zone-tp" />
              <div ref={zoneSlRef} className="gc-zone-sl" />
              <div ref={zoneLiveRef} hidden className="gc-zone-live" />
            </div>

            <div
              ref={handleTpBarRef}
              className="gc-drag-bar"
              onMouseDown={startHandleDrag('TP')}
              title="Arrastra arriba/abajo para mover el Take Profit"
            >
              <div className="gc-drag-line" style={{ borderColor: '#00C896' }} />
              <div
                className="gc-drag-tag gc-mono"
                style={{
                  background: '#061814',
                  color: '#00FF88',
                  border: '1px solid #00C896',
                }}
              >
                <span style={{ opacity: 0.7 }}>⋮⋮</span>
                <span ref={lblTpTextRef}>4 | +$100 USD</span>
              </div>
            </div>

            <div
              ref={handleEntryBarRef}
              className="gc-drag-bar"
              onMouseDown={startHandleDrag('ENTRY')}
              title="Arrastra para mover la orden Limitada"
            >
              <div
                ref={entryLineRef}
                className="gc-drag-line"
                style={{ borderColor: '#2962FF' }}
              />
              <div className="gc-drag-tag gc-mono" style={{ right: 8, padding: 0, background: 'none', boxShadow: 'none' }}>
                <button
                  ref={btnInlineCloseRef}
                  hidden
                  type="button"
                  className="gc-inline-close"
                  title="Cerrar posición a Market"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseMarket();
                  }}
                >
                  ✕
                </button>
                <div
                  ref={lblEntryBoxRef}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    background: '#081229',
                    color: '#fff',
                    border: '1px solid #2962FF',
                    padding: '2px 9px',
                    borderRadius: 6,
                  }}
                >
                  <span style={{ opacity: 0.7 }}>⋮⋮</span>
                  <span ref={lblEntryTextRef}>4 | Limitada</span>
                </div>
              </div>
            </div>

            <div
              ref={handleSlBarRef}
              className="gc-drag-bar"
              onMouseDown={startHandleDrag('SL')}
              title="Arrastra arriba/abajo para mover Stop Loss o hacer Trailing Stop"
            >
              <div className="gc-drag-line" style={{ borderColor: '#FF9800' }} />
              <div
                ref={lblSlBoxRef}
                className="gc-drag-tag gc-mono"
                style={{
                  background: '#1C1104',
                  color: '#FFB74D',
                  border: '1px solid #FF9800',
                }}
              >
                <span style={{ opacity: 0.7 }}>⋮⋮</span>
                <span ref={lblSlTextRef}>4 | -$50 USD</span>
              </div>
            </div>
          </div>

          {/* Floating OHLC bar */}
          <div className="gc-hud-ohlc gc-mono">
            <span ref={hudSymRef} style={{ color: '#84EE2E', fontWeight: 800 }}>
              {asset || 'GENYCHART'}
            </span>
            <span ref={hudTimeRef} style={{ color: '#8395A8' }}>
              --:--
            </span>
            <span ref={hudOhlcRef} style={{ color: '#E2E8F0' }}>
              O: -- H: -- L: -- C: --
            </span>
            <span ref={hudBadgeRef} className="gc-badge">
              --
            </span>
          </div>

          {/* Live Open Position HUD */}
          <div ref={livePosHudRef} hidden className="gc-hud-pos gc-mono">
            <span ref={livePosStateRef} style={{ fontWeight: 800 }}>
              ⏳ LÍMITE
            </span>
            <span ref={livePosDetailRef} style={{ color: '#E2E8F0' }}>
              LONG 2 ctas @ 0
            </span>
            <span ref={livePosPnlRef} style={{ fontWeight: 900, fontSize: 13 }}>
              $0.00
            </span>
          </div>

          {pickBannerText ? <div className="gc-pick-banner">{pickBannerText}</div> : null}

          {!loading && instruments.length === 0 ? (
            <div className="gc-empty-overlay">
              <strong style={{ fontSize: 16 }}>Aún no hay velas cargadas en Ingresarios Database</strong>
              <p style={{ margin: 0, maxWidth: 460, color: '#8395a8', fontSize: 13 }}>
                Hola {firstName}. Haz clic en <b>↻ Sincronizar</b> para cargar los datos en
                Ingresarios Database{isAdmin ? ' o carga CSVs locales con 📂' : ''}.
              </p>
              <button
                type="button"
                className="gc-btn primary"
                disabled={syncing}
                onClick={handleManualSync}
              >
                {syncing ? '⏳ Sincronizando…' : '↻ Sincronizar datos ahora'}
              </button>
            </div>
          ) : null}

          {loading ? (
            <div className="gc-empty-overlay" style={{ background: 'rgba(6,10,16,0.65)' }}>
              <span className="gc-mono" style={{ color: '#19D3F3', fontWeight: 700 }}>
                ⏳ Cargando velas de GenyChart desde Ingresarios Database…
              </span>
            </div>
          ) : null}

          {toastMsg ? <div className="gc-toast gc-mono">{toastMsg}</div> : null}
        </div>

        {/* RIGHT SIDEBAR */}
        <aside className={`gc-sidebar ${sidebarOpen ? '' : 'is-collapsed'}`}>
          <div>
            <div className="gc-sec-title">Estructura de POCs (Subasta y Pivotes)</div>
            <div className="gc-grid-head gc-poc-head gc-mono">
              <span>POC</span>
              <span style={{ textAlign: 'center' }}>Subasta</span>
              <span style={{ textAlign: 'center' }}>Pivote</span>
              <span style={{ textAlign: 'right' }}>Dist.</span>
            </div>
            <div ref={pocPanelRef} className="gc-panel-list gc-mono" />
          </div>

          <div>
            <div className="gc-sec-title">GenyTrend Multi-Timeframe</div>
            <div className="gc-grid-head gc-geny-head gc-mono">
              <span>TF</span>
              <span>Dir</span>
              <span style={{ textAlign: 'center' }}>Pendiente</span>
              <span style={{ textAlign: 'right' }}>Dist.</span>
            </div>
            <div ref={genyPanelRef} className="gc-panel-list gc-mono" />
          </div>

          <div className="gc-sim-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: 10.5,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: '#84EE2E',
                  fontWeight: 800,
                }}
              >
                🎯 Simulador Demo
              </span>
              <span
                className="gc-badge gc-mono"
                style={orderBadge.style}
              >
                {orderBadge.label}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                className="gc-btn profit gc-mono"
                onClick={() => {
                  eng.current.pickingMode = 'LONG';
                  setPickBannerText(
                    '🎯 Haz clic en el gráfico donde quieras dibujar tu Posición LARGA (ESC para cancelar)'
                  );
                }}
              >
                ▲ Larga
              </button>
              <button
                type="button"
                className="gc-btn danger gc-mono"
                onClick={() => {
                  eng.current.pickingMode = 'SHORT';
                  setPickBannerText(
                    '🎯 Haz clic en el gráfico donde quieras dibujar tu Posición CORTA (ESC para cancelar)'
                  );
                }}
              >
                ▼ Corta
              </button>
            </div>

            <div className="gc-sim-inputs gc-mono">
              <div>
                <label htmlFor="gcMaxRisk" style={{ color: '#F7B731' }}>
                  Riesgo Máx ($)
                </label>
                <input
                  id="gcMaxRisk"
                  type="number"
                  min={10}
                  step={10}
                  value={maxRisk}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 100;
                    setMaxRisk(v);
                    eng.current.maxRisk = v;
                    eng.current.manualQtyOverride = false;
                    recalcAutoQtyAndPreview('risk');
                  }}
                />
              </div>
              <div>
                <label htmlFor="gcQty" style={{ color: '#19D3F3' }}>
                  Contratos (Auto)
                </label>
                <input
                  id="gcQty"
                  type="number"
                  min={1}
                  max={50}
                  value={qtyInput}
                  onChange={(e) => {
                    const v = Math.max(1, Number(e.target.value) || 1);
                    setQtyInput(v);
                    eng.current.qty = v;
                    eng.current.manualQtyOverride = true;
                    recalcAutoQtyAndPreview('qty');
                  }}
                />
              </div>
              <div>
                <label htmlFor="gcSL" style={{ color: '#FF859B' }}>
                  Stop Loss (ticks)
                </label>
                <input
                  id="gcSL"
                  type="number"
                  min={1}
                  value={slTicksInput}
                  onChange={(e) => {
                    const v = Math.max(1, Number(e.target.value) || 1);
                    setSlTicksInput(v);
                    eng.current.slTicks = v;
                    eng.current.manualQtyOverride = false;
                    recalcAutoQtyAndPreview('sl');
                  }}
                />
              </div>
              <div>
                <label htmlFor="gcTP" style={{ color: '#10E88A' }}>
                  Take Profit (ticks)
                </label>
                <input
                  id="gcTP"
                  type="number"
                  min={1}
                  value={tpTicksInput}
                  onChange={(e) => {
                    const v = Math.max(1, Number(e.target.value) || 1);
                    setTpTicksInput(v);
                    eng.current.tpTicks = v;
                    recalcAutoQtyAndPreview('tp');
                  }}
                />
              </div>
            </div>

            <div className="gc-payoff-row gc-mono">
              <div>
                <div className="gc-payoff-lbl">Riesgo Real</div>
                <div ref={simRiskRef} style={{ fontWeight: 700, color: '#FF859B', fontSize: 12 }}>
                  -$100
                </div>
              </div>
              <div>
                <div className="gc-payoff-lbl">Ratio R:R</div>
                <div ref={simRrRef} style={{ fontWeight: 700, color: '#19D3F3', fontSize: 12 }}>
                  1 : 2.00
                </div>
              </div>
              <div>
                <div className="gc-payoff-lbl">Objetivo</div>
                <div ref={simRewardRef} style={{ fontWeight: 700, color: '#10E88A', fontSize: 12 }}>
                  +$200
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
              <button
                type="button"
                className="gc-btn cyan gc-mono"
                style={{ fontSize: 10.5, padding: '5px 4px' }}
                onClick={() => {
                  const ord = eng.current.activeOrder;
                  if (!ord || ord.status !== 'OPEN') {
                    showToast('Solo puedes mover el SL a BreakEven cuando la orden está abierta');
                    return;
                  }
                  ord.sl = ord.entry;
                  recalcOrderMetrics(false);
                  syncPositionOverlay();
                  showToast('🛡️ Stop Loss movido a BreakEven');
                }}
              >
                🛡️ SL a BE
              </button>
              <button
                type="button"
                className="gc-btn amber gc-mono"
                style={{ fontSize: 10.5, padding: '5px 4px' }}
                onClick={handleCloseMarket}
              >
                ⚡ Cerrar
              </button>
              <button
                type="button"
                className="gc-btn gc-mono"
                style={{ fontSize: 10.5, padding: '5px 4px' }}
                onClick={() => {
                  eng.current.activeOrder = null;
                  eng.current.tradeMarkers = [];
                  candleSeriesRef.current?.setMarkers([]);
                  syncPositionOverlay();
                  updateOrderBadgeUi();
                  updateLivePosHud();
                }}
              >
                ✕ Quitar
              </button>
            </div>

            <div style={{ fontSize: 10.5, color: '#8395a8', lineHeight: 1.35 }}>
              💡 Arrastra las cápsulas <span style={{ color: '#10E88A' }}>TP</span> /{' '}
              <span style={{ color: '#19D3F3' }}>Entrada</span> /{' '}
              <span style={{ color: '#FF859B' }}>SL</span> y dale <b>▶ PLAY</b>.
            </div>

            <div
              className="gc-mono"
              style={{
                paddingTop: 8,
                borderTop: '1px solid var(--gc-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 11.5,
              }}
            >
              <span style={{ color: '#8395a8' }}>
                Demo:{' '}
                <strong style={{ color: demoBalance >= 0 ? '#10E88A' : '#FF859B' }}>
                  {demoBalance >= 0 ? '+' : '-'}${Math.abs(demoBalance).toFixed(2)}
                </strong>
              </span>
              <span style={{ color: '#8395a8' }}>
                AVG:{' '}
                <strong style={{ color: '#19D3F3' }}>
                  {demoTrades.length ? Math.round((demoWins / demoTrades.length) * 100) : 0}%
                </strong>{' '}
                ({demoTrades.length})
              </span>
            </div>

            {demoTrades.length > 0 ? (
              <button
                type="button"
                className="gc-btn primary"
                style={{ width: '100%' }}
                onClick={openReplaySummaryModal}
              >
                📊 Consolidado y Bitácora ({demoTrades.length})
              </button>
            ) : null}
          </div>
        </aside>
      </div>

      {/* BOTTOM REPLAY BAR */}
      <footer className="gc-footer">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="gc-btn cyan gc-mono"
            onClick={() => {
              stopPlay();
              eng.current.pickingMode = 'REPLAY_CUT';
              setPickBannerText(
                '⏪ Haz clic en la vela exacta donde quieres iniciar el Market Replay (ESC para cancelar)'
              );
            }}
            title="Haz clic en una vela para iniciar Market Replay desde ahí"
          >
            ⏪ Market Replay
          </button>

          {inReplay || demoTrades.length > 0 ? (
            <button
              type="button"
              className="gc-btn danger gc-mono"
              onClick={handleExitReplay}
              title="Salir del Market Replay, limpiar gráfica y ver consolidado"
            >
              ⏹ Salir Replay
            </button>
          ) : null}

          <button
            type="button"
            className="gc-btn gc-mono"
            title="Ir al inicio"
            onClick={() => {
              stopPlay();
              eng.current.cursor = Math.min(40, eng.current.bars.length);
              renderUpToCursor(true);
            }}
          >
            ⏮
          </button>
          <button
            type="button"
            className="gc-btn gc-mono"
            title="Vela anterior"
            onClick={() => {
              stopPlay();
              if (eng.current.cursor > 1) {
                eng.current.cursor--;
                renderUpToCursor(false);
              }
            }}
          >
            ◀ -1
          </button>
          <button
            type="button"
            className={`gc-btn gc-mono ${playing ? 'cyan' : 'primary'}`}
            style={{ minWidth: 92 }}
            onClick={() => (playing ? stopPlay() : startPlay())}
          >
            {playing ? '⏸ PAUSA' : '▶ PLAY'}
          </button>
          <button
            type="button"
            className="gc-btn gc-mono"
            title="Vela siguiente"
            onClick={() => {
              stopPlay();
              if (eng.current.cursor < eng.current.bars.length) {
                eng.current.cursor++;
                renderUpToCursor(false);
              }
            }}
          >
            +1 ▶
          </button>
          <button
            type="button"
            className="gc-btn gc-mono"
            title="Mostrar jornada completa"
            onClick={() => {
              stopPlay();
              eng.current.cursor = eng.current.bars.length;
              renderUpToCursor(true);
            }}
          >
            ⏭ Todo
          </button>
        </div>

        <select
          aria-label="Velocidad de reproducción"
          className="gc-select gc-mono"
          style={{ color: '#F7B731' }}
          value={speedMs}
          onChange={(e) => {
            const next = Number(e.target.value) || 600;
            setSpeedMs(next);
            eng.current.speedMs = next;
            if (eng.current.playing) {
              stopPlay();
              startPlay();
            }
          }}
        >
          <option value={1200}>0.5x</option>
          <option value={600}>1x</option>
          <option value={300}>2x</option>
          <option value={120}>5x</option>
          <option value={45}>10x</option>
        </select>

        <div style={{ flex: '1 1 220px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            ref={scrubberRef}
            type="range"
            aria-label="Posición del Replay"
            className="gc-scrubber"
            min={1}
            max={100}
            defaultValue={100}
            onChange={(e) => {
              stopPlay();
              eng.current.cursor = Number((e.target as HTMLInputElement).value) || 1;
              renderUpToCursor(false);
            }}
          />
          <span
            ref={barCounterRef}
            className="gc-mono"
            style={{ fontSize: 12, color: '#8395a8', minWidth: 105, textAlign: 'right' }}
          >
            0 / 0
          </span>
        </div>
      </footer>

      {/* NATIVE <dialog> CONSOLIDADO DE MARKET REPLAY */}
      <dialog
        ref={summaryDialogRef}
        className="gc-modal"
        aria-labelledby="gc-summary-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 id="gc-summary-title" style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>
              📊 Consolidado de <span style={{ color: '#84EE2E' }}>Market Replay</span>
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#8395a8' }}>
              Resumen de tu práctica en GenyChart · envía tus operaciones a tu Bitácora real de Geny Pro
            </p>
          </div>
          <button
            type="button"
            className="gc-btn"
            aria-label="Cerrar consolidado"
            onClick={() => summaryDialogRef.current?.close()}
          >
            ✕
          </button>
        </div>

        <div className="gc-sum-kpis gc-mono">
          <div className="gc-sum-kpi">
            <div style={{ fontSize: 10, color: '#8395a8' }}>BALANCE NETO</div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 900,
                color: netPnl >= 0 ? '#10E88A' : '#FF859B',
              }}
            >
              {netPnl >= 0 ? '+' : '-'}${Math.abs(netPnl).toFixed(2)}
            </div>
          </div>
          <div className="gc-sum-kpi">
            <div style={{ fontSize: 10, color: '#8395a8' }}>GANADO / PERDIDO</div>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>
              <span style={{ color: '#10E88A' }}>+${grossWin.toFixed(0)}</span> /{' '}
              <span style={{ color: '#FF859B' }}>-${grossLoss.toFixed(0)}</span>
            </div>
          </div>
          <div className="gc-sum-kpi">
            <div style={{ fontSize: 10, color: '#8395a8' }}>AVG DE BATEO</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: '#19D3F3' }}>
              {sumWinRate}% ({demoWins}/{demoTrades.length})
            </div>
          </div>
          <div className="gc-sum-kpi">
            <div style={{ fontSize: 10, color: '#8395a8' }}>PROFIT FACTOR</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: '#F7B731' }}>{profitFactor}</div>
          </div>
        </div>

        <div className="gc-sum-table-wrap">
          <table className="gc-sum-table gc-mono">
            <thead>
              <tr>
                <th>#</th>
                <th>Activo</th>
                <th>Dir</th>
                <th>Ctas</th>
                <th>Entrada</th>
                <th>Salida</th>
                <th>Motivo</th>
                <th style={{ textAlign: 'right' }}>PnL $</th>
              </tr>
            </thead>
            <tbody>
              {demoTrades.map((t) => (
                <tr key={t.id}>
                  <td style={{ color: '#64748b' }}>{t.num}</td>
                  <td>
                    <strong>{t.asset}</strong>
                  </td>
                  <td style={{ color: t.dir === 'LONG' ? '#10E88A' : '#FF859B', fontWeight: 700 }}>
                    {t.dir}
                  </td>
                  <td>{t.qty}</td>
                  <td>{t.entry}</td>
                  <td>{t.exit}</td>
                  <td style={{ color: '#94a3b8' }}>{t.reason}</td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontWeight: 700,
                      color: t.pnlUsd >= 0 ? '#10E88A' : '#FF859B',
                    }}
                  >
                    {t.pnlUsd >= 0 ? '+' : '-'}${Math.abs(t.pnlUsd).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {journalFeedback ? (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 9,
              marginBottom: 12,
              fontSize: 12.5,
              border: `1px solid ${journalFeedback.ok ? 'rgba(16,232,138,.4)' : 'rgba(255,77,109,.45)'}`,
              background: journalFeedback.ok ? 'rgba(16,232,138,.1)' : 'rgba(255,77,109,.12)',
              color: journalFeedback.ok ? '#10E88A' : '#FF859B',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span>{journalFeedback.text}</span>
            {journalFeedback.ok ? (
              <a
                href="/#trading"
                style={{ color: '#84EE2E', fontWeight: 800, textDecoration: 'underline' }}
              >
                Ver en Mi Bitácora →
              </a>
            ) : null}
          </div>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="gc-btn"
            onClick={() => {
              eng.current.demoTrades = [];
              eng.current.demoStats = { balance: 0, wins: 0, total: 0 };
              setDemoTrades([]);
              setDemoBalance(0);
              setDemoWins(0);
              setJournalFeedback(null);
              summaryDialogRef.current?.close();
              showToast('🔄 Marcador Demo reiniciado a $0.00');
            }}
          >
            🔄 Reiniciar Marcador
          </button>

          <button
            type="button"
            className="gc-btn cyan"
            disabled={journalBusy || !demoTrades.length}
            onClick={handleSendToJournal}
          >
            {journalBusy ? '⏳ Guardando…' : '📓 Enviar a mi Bitácora'}
          </button>

          <button
            type="button"
            className="gc-btn primary"
            autoFocus
            onClick={() => summaryDialogRef.current?.close()}
          >
            Listo
          </button>
        </div>
      </dialog>
    </div>
  );
}
