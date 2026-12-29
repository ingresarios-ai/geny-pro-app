import type { Reto21EntryRow } from '@/lib/database.types';

export enum AccountType {
  REAL_PA = 'Real/PA',
  FUNDING_TEST = 'Prueba de Fondeo',
  DEMO = 'Demo',
  UNKNOWN = 'Desconocido',
}

export const ACCOUNT_TYPE_OPTIONS: Array<{ value: AccountType; label: string; rawFormValue: string }> = [
  {
    value: AccountType.REAL_PA,
    label: 'Real / PA (Cuenta propia o fondeo superada)',
    rawFormValue: 'Real (con fondos propios) / PA (cuenta de fondeo activa / superada)',
  },
  {
    value: AccountType.FUNDING_TEST,
    label: 'Prueba de Fondeo',
    rawFormValue: 'Prueba de fondeo',
  },
  {
    value: AccountType.DEMO,
    label: 'Demo (Simulación)',
    rawFormValue: 'Demo (cuenta de simulación)',
  },
];

export const HAD_PLAN_OPTIONS = [
  'Sí, lo cumplí al pie de la letra',
  'Parcialmente, me desvié en algo',
  'No tenía plan o no lo cumplí',
] as const;

export const MARKET_OPTIONS = [
  'Futuros (MES, ES, MNQ, NQ, GC, CL)',
  'Opciones sobre Acciones / ETFs',
  'Acciones (US Equities)',
  'Forex / Divisas',
  'Criptomonedas',
  'Otro',
] as const;

export const STRATEGY_OPTIONS = [
  'Discrecional',
  'Automatizada',
  'Híbrida (Discrecional + Reglas / Alerts)',
] as const;

export const POSITIVE_SENTIMENTS = [
  'Enfocado/a',
  'Confiado/a',
  'Disciplinado/a',
  'Optimista',
  'Calmo/a',
] as const;

export const NEGATIVE_SENTIMENTS = [
  'Ansioso/a',
  'Miedo',
  'Avaricia',
  'Eufórico/a',
  'Frustrado/a',
  'FOMO / Impulsivo/a',
  'Revancha',
] as const;

export const SENTIMENT_OPTIONS = [...POSITIVE_SENTIMENTS, ...NEGATIVE_SENTIMENTS] as const;

export interface RawDataEntry {
  timestamp: string;
  email: string;
  didTrade: string;
  hadPlan: string;
  tradeCount: string;
  positiveTrades: string;
  totalGains: string;
  negativeTrades: string;
  totalLosses: string;
  market: string;
  strategyType: string;
  sentiment: string;
  accountScreenshot: string;
  accountType: string;
  playbookScreenshot: string;
  observations: string;
}

export const RAW_CSV_HEADERS: { [key in keyof RawDataEntry]: string } = {
  timestamp: 'Marca temporal',
  email: 'Dirección de correo electrónico',
  didTrade: '¿Operaste el día de hoy?',
  hadPlan: '¿Tienes y cumpliste tu plan de trading para hoy? ',
  tradeCount: '🔢 Número de operaciones ejecutadas',
  positiveTrades:
    '📈 Operaciones positivas del día\n¿Cuántas operaciones cerraste en ganancia hoy?\n(Solo números enteros, por ejemplo: 3)  ',
  totalGains:
    '¿Cuál fue el total acumulado de tus ganancias en el día?\n💰 (Ingresa el monto numérico, sin símbolo $ ni comas. Por ejemplo: 125.75)',
  negativeTrades:
    '📉 Operaciones negativas del día\n¿Cuántas operaciones cerraste en pérdida hoy?\n(Solo números enteros, por ejemplo: 2)',
  totalLosses:
    '¿Cuál fue el total acumulado de tus pérdidas en el día?\n💸 (Ingresa el monto numérico, sin símbolo $ ni comas. Por ejemplo: -83.20)',
  market: '🛒 Mercado principal operado  ',
  strategyType: '¿Utilizaste estrategias automatizadas o operaste discrecionalmente?  ',
  sentiment: '¿Qué sentimiento describe mejor tu estado el día de hoy? (Selecciona al menos uno)',
  accountScreenshot:
    '1️⃣ Captura del estado de tu cuenta\n📸 Pega aquí el enlace generado con Lightshot con la captura del estado actual de tu cuenta de trading.\n(Debe ser una imagen clara del saldo o del progreso del día. Puedes ocultar datos sensibles.)\n👉 Si no sabes cómo hacerlo, sigue este tutorial:  \nGuía paso a paso para capturar y subir tu imagen con Lightshot',
  accountType: '¿Qué tipo de cuenta estás operando hoy?',
  playbookScreenshot:
    '2️⃣ Captura de tu Playbook del día\n📘 Pega aquí el enlace generado con Lightshot con la captura de tu Playbook del día.\n\n  👉 Si no sabes cómo hacerlo, sigue este tutorial:  \nGuía paso a paso para capturar y subir tu imagen con Lightshot',
  observations:
    'Observaciones del día (Campo de texto para reflexionar sobre la jornada y anotar mejoras para el futuro)',
};

export interface Reto21EntryDTO {
  id: string;
  userId: string;
  cycleNumber: number;
  entryDate: string;
  didTrade: boolean;
  hadPlan: string;
  accountType: AccountType;
  tradeCount: number;
  positiveTrades: number;
  totalGains: number;
  negativeTrades: number;
  totalLosses: number;
  market: string;
  strategyType: string;
  sentiments: string[];
  accountScreenshotUrl: string;
  playbookScreenshotUrl: string;
  observations: string;
  createdAt: string;
  updatedAt: string;
}

export interface TraderStats {
  userId?: string;
  displayName?: string;
  rankingAlias?: string;
  avatarId?: string;
  cycleNumber?: number;
  email: string;
  maskedEmail?: string;
  isCurrentUser?: boolean;
  participations: number;
  diasOperados: number;
  totalTrades: number;
  positiveTrades: number;
  negativeTrades: number;
  totalGains: number;
  totalLosses: number;
  profitFactor: number | null;
  battingAverage: number;
  avgPL: number;
  accountType?: AccountType;
  sentiments: { [key: string]: number };
  observations: string[];
  evidences?: Array<{
    date: string;
    accountUrl: string;
    playbookUrl: string;
  }>;
}

export interface RankedTrader extends TraderStats {
  rank: number;
  score: number;
  rankProfitFactor: number;
  rankBattingAverage: number;
  rankAvgPL: number;
  rankParticipations: number;
}

export interface ProcessedReto21Data {
  [AccountType.REAL_PA]: RankedTrader[];
  [AccountType.FUNDING_TEST]: RankedTrader[];
  [AccountType.DEMO]: RankedTrader[];
  [AccountType.UNKNOWN]: RankedTrader[];
  traderStatsList: RankedTrader[];
  overallStats: {
    totalTraders: number;
    totalTrades: number;
    totalPositive: number;
    totalNegative: number;
    accountTypeDistribution: { name: string; value: number }[];
  };
}

export interface Reto21DbRowWithProfile extends Reto21EntryRow {
  profileEmail?: string;
  profileName?: string;
  profileAlias?: string;
  profileAvatarId?: string;
}

export function isPositiveProfitFactor(
  pf: number | null | undefined,
  totalGains = 0,
  totalLosses = 0
): boolean {
  if (pf === Infinity) return true;
  if (pf === null) return totalGains > 0 && totalLosses === 0;
  return Number.isFinite(pf) && Number(pf) >= 1;
}

export function formatProfitFactor(
  pf: number | null | undefined,
  totalGains = 0,
  totalLosses = 0
): string {
  if (pf === Infinity) return '∞';
  if (pf === null) return totalGains > 0 && totalLosses === 0 ? '∞' : '0.00';
  if (pf === undefined || !Number.isFinite(pf)) return '0.00';
  return pf.toFixed(2);
}

export function formatCurrencyUsd(num: number | null | undefined): string {
  const safe = typeof num === 'number' && Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(safe);
}

export function dbRowToEntryDto(row: Reto21EntryRow): Reto21EntryDTO {
  return {
    id: row.id,
    userId: row.user_id,
    cycleNumber: Number(row.cycle_number || 1),
    entryDate: String(row.entry_date).slice(0, 10),
    didTrade: Boolean(row.did_trade),
    hadPlan: row.had_plan || '',
    accountType: normalizeAccountType(row.account_type),
    tradeCount: Number(row.trade_count || 0),
    positiveTrades: Number(row.positive_trades || 0),
    totalGains: Number(row.total_gains || 0),
    negativeTrades: Number(row.negative_trades || 0),
    totalLosses: Number(row.total_losses || 0),
    market: row.market || '',
    strategyType: row.strategy_type || 'Discrecional',
    sentiments: Array.isArray(row.sentiments) ? row.sentiments : [],
    accountScreenshotUrl: row.account_screenshot_url || '',
    playbookScreenshotUrl: row.playbook_screenshot_url || '',
    observations: row.observations || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function maskEmail(email: string): string {
  if (!email) return '';
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [username, domain] = parts;
  if (username.length <= 4) {
    const first = username.charAt(0);
    const last = username.length > 1 ? username.charAt(username.length - 1) : '';
    return `${first}***${last}@${domain}`;
  }
  const firstTwo = username.substring(0, 2);
  const lastTwo = username.substring(username.length - 2);
  return `${firstTwo}***${lastTwo}@${domain}`;
}

export function normalizeAccountType(rawType?: string | null): AccountType {
  const s = String(rawType || '').trim();
  if (
    s === AccountType.REAL_PA ||
    s.includes('Real (con fondos propios)') ||
    s.includes('PA (cuenta de fondeo activa / superada)') ||
    /^real/i.test(s)
  ) {
    return AccountType.REAL_PA;
  }
  if (s === AccountType.FUNDING_TEST || /fondeo/i.test(s)) {
    return AccountType.FUNDING_TEST;
  }
  if (s === AccountType.DEMO || /demo/i.test(s)) {
    return AccountType.DEMO;
  }
  return AccountType.UNKNOWN;
}

const cleanNumber = (value: string | number | undefined): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string' || !value) return 0;
  const cleaned = value.replace(/[$,+📈📉]/g, '').trim();
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
};

const parseTimestamp = (timestamp: string): Date => {
  const [datePart, timePart] = timestamp.split(' ');
  if (!datePart || !timePart) return new Date(0);
  const [day, month, year] = datePart.split('/');
  return new Date(`${year}-${month}-${day}T${timePart}`);
};

const getDateFromTimestamp = (timestamp: string): string => {
  if (!timestamp) return 'unknown_date';
  return timestamp.split(' ')[0];
};

const rankByMetric = <T, K extends keyof T>(
  items: T[],
  metricKey: K,
  descending = true
): Map<T, number> => {
  const sortedItems = [...items].sort((a, b) => {
    const rawA = a[metricKey] as unknown as number | null;
    const rawB = b[metricKey] as unknown as number | null;
    const valA = rawA === null ? Infinity : Number(rawA);
    const valB = rawB === null ? Infinity : Number(rawB);
    if (valA === Infinity && valB !== Infinity) return descending ? -1 : 1;
    if (valB === Infinity && valA !== Infinity) return descending ? 1 : -1;
    return descending ? valB - valA : valA - valB;
  });

  const ranks = new Map<T, number>();
  if (sortedItems.length === 0) return ranks;

  let rank = 1;
  ranks.set(sortedItems[0], rank);

  for (let i = 1; i < sortedItems.length; i++) {
    if (sortedItems[i][metricKey] !== sortedItems[i - 1][metricKey]) {
      rank = i + 1;
    }
    ranks.set(sortedItems[i], rank);
  }
  return ranks;
};

export function rankTraders(traders: TraderStats[]): RankedTrader[] {
  if (traders.length === 0) return [];

  const avgPLs = traders.map((t) => t.avgPL);
  const maxLossGrupo = Math.min(...avgPLs);
  const maxProfitGrupo = Math.max(...avgPLs);
  const avgPlDiff = maxProfitGrupo - maxLossGrupo;

  const pfRanks = rankByMetric(traders, 'profitFactor');
  const baRanks = rankByMetric(traders, 'battingAverage');
  const plRanks = rankByMetric(traders, 'avgPL');
  const participationRanks = rankByMetric(traders, 'diasOperados');

  const rankedList: Omit<RankedTrader, 'rank'>[] = traders.map((t) => {
    const rankProfitFactor = pfRanks.get(t) || traders.length;
    const rankBattingAverage = baRanks.get(t) || traders.length;
    const rankAvgPL = plRanks.get(t) || traders.length;
    const rankParticipations = participationRanks.get(t) || traders.length;

    const gananciasBrutas = t.totalGains;
    const perdidasBrutas = t.totalLosses;
    let pfReal = 0;
    if (perdidasBrutas === 0 && gananciasBrutas > 0) {
      pfReal = 5.0;
    } else if (perdidasBrutas === 0 && gananciasBrutas === 0) {
      pfReal = 0.0;
    } else {
      pfReal = gananciasBrutas / perdidasBrutas;
    }
    const pfNorm = Math.min(pfReal / 5.0, 1.0);
    const wr = t.battingAverage;

    let avgPlNorm = 1.0;
    if (avgPlDiff !== 0) {
      avgPlNorm = (t.avgPL - maxLossGrupo) / avgPlDiff;
    } else {
      avgPlNorm = t.avgPL >= 0 ? 1.0 : 0.0;
    }
    avgPlNorm = Math.max(0.0, Math.min(avgPlNorm, 1.0));

    const eficiencia = pfNorm * 0.4 + wr * 0.3 + avgPlNorm * 0.3;
    const factorConsistencia = Math.pow(Math.min(1, t.diasOperados / 21), 2);
    const score = eficiencia * factorConsistencia;

    return {
      ...t,
      score,
      rankProfitFactor,
      rankBattingAverage,
      rankAvgPL,
      rankParticipations,
    };
  });

  return rankedList
    .sort((a, b) => {
      const scoreA = Number.isNaN(a.score) ? 0 : a.score;
      const scoreB = Number.isNaN(b.score) ? 0 : b.score;
      return scoreB - scoreA;
    })
    .map((t, i) => ({ ...t, rank: i + 1 }));
}

export function buildProcessedDataFromTraderStats(
  traderStatsList: TraderStats[]
): ProcessedReto21Data {
  const categorizedTraders: { [key in AccountType]: TraderStats[] } = {
    [AccountType.REAL_PA]: [],
    [AccountType.FUNDING_TEST]: [],
    [AccountType.DEMO]: [],
    [AccountType.UNKNOWN]: [],
  };

  for (const stats of traderStatsList) {
    const cat = stats.accountType || AccountType.UNKNOWN;
    if (!categorizedTraders[cat]) {
      categorizedTraders[cat] = [];
    }
    categorizedTraders[cat].push(stats);
  }

  const finalData: Omit<ProcessedReto21Data, 'overallStats' | 'traderStatsList'> = {
    [AccountType.REAL_PA]: [],
    [AccountType.FUNDING_TEST]: [],
    [AccountType.DEMO]: [],
    [AccountType.UNKNOWN]: [],
  };

  (Object.keys(categorizedTraders) as AccountType[]).forEach((type) => {
    finalData[type] = rankTraders(categorizedTraders[type]);
  });

  const globallyRankedTraders = rankTraders(traderStatsList);

  const accountTypeDistribution = Object.entries(categorizedTraders)
    .map(([name, traders]) => ({
      name: name as AccountType,
      value: traders.length,
    }))
    .filter((d) => d.value > 0);

  const overallStats = {
    totalTraders: traderStatsList.length,
    totalTrades: traderStatsList.reduce((acc, t) => acc + t.totalTrades, 0),
    totalPositive: traderStatsList.reduce((acc, t) => acc + t.positiveTrades, 0),
    totalNegative: traderStatsList.reduce((acc, t) => acc + t.negativeTrades, 0),
    accountTypeDistribution,
  };

  return {
    ...finalData,
    traderStatsList: globallyRankedTraders,
    overallStats,
  };
}

export function computeSingleTraderStats(
  entries: Reto21EntryDTO[],
  meta: {
    userId?: string;
    email: string;
    displayName?: string;
    rankingAlias?: string;
    avatarId?: string;
    cycleNumber?: number;
    isCurrentUser?: boolean;
  }
): TraderStats | null {
  if (!entries.length) return null;

  const byDate = new Map<string, Reto21EntryDTO>();
  for (const e of entries) {
    const prev = byDate.get(e.entryDate);
    if (!prev || e.updatedAt > prev.updatedAt) {
      byDate.set(e.entryDate, e);
    }
  }

  const dailyEntries = Array.from(byDate.values()).sort((a, b) =>
    a.entryDate.localeCompare(b.entryDate)
  );

  let totalTrades = 0;
  let positiveTrades = 0;
  let negativeTrades = 0;
  let totalGains = 0;
  let totalLosses = 0;
  let diasOperados = 0;
  const sentimentCounts: { [key: string]: number } = {};
  const observations: string[] = [];
  const evidences: Array<{ date: string; accountUrl: string; playbookUrl: string }> = [];

  for (const entry of dailyEntries) {
    if (entry.didTrade) {
      diasOperados++;
      const pos = Math.max(0, Number(entry.positiveTrades || 0));
      const neg = Math.max(0, Number(entry.negativeTrades || 0));
      const cnt = Math.max(0, Number(entry.tradeCount || 0));

      if (cnt > 0 && Math.abs(cnt - (pos + neg)) < 0.1) {
        totalTrades += cnt;
      } else {
        totalTrades += pos + neg;
      }

      positiveTrades += pos;
      negativeTrades += neg;
      totalGains += Math.max(0, Number(entry.totalGains || 0));
      totalLosses += Math.abs(Number(entry.totalLosses || 0));
    }

    for (const rawS of entry.sentiments || []) {
      const trimmed = String(rawS || '').trim();
      if (trimmed) {
        sentimentCounts[trimmed] = (sentimentCounts[trimmed] || 0) + 1;
      }
    }

    if (entry.observations?.trim()) {
      observations.push(entry.observations.trim());
    }

    if (entry.accountScreenshotUrl || entry.playbookScreenshotUrl) {
      evidences.push({
        date: entry.entryDate,
        accountUrl: entry.accountScreenshotUrl || '',
        playbookUrl: entry.playbookScreenshotUrl || '',
      });
    }
  }

  const latest = dailyEntries[dailyEntries.length - 1];
  const latestAccountType = normalizeAccountType(latest.accountType);

  return {
    userId: meta.userId,
    displayName: meta.displayName,
    rankingAlias: meta.rankingAlias,
    avatarId: meta.avatarId,
    cycleNumber: meta.cycleNumber ?? latest.cycleNumber,
    email: meta.email,
    maskedEmail: maskEmail(meta.email),
    isCurrentUser: meta.isCurrentUser,
    participations: dailyEntries.length,
    diasOperados,
    totalTrades,
    positiveTrades,
    negativeTrades,
    totalGains,
    totalLosses,
    profitFactor:
      totalLosses > 0 ? totalGains / totalLosses : totalGains > 0 ? Infinity : 0,
    battingAverage: totalTrades > 0 ? positiveTrades / totalTrades : 0,
    avgPL: totalTrades > 0 ? (totalGains - totalLosses) / totalTrades : 0,
    accountType: latestAccountType,
    sentiments: sentimentCounts,
    observations,
    evidences,
  };
}

export function buildProcessedDataFromDbEntries(
  rows: Reto21DbRowWithProfile[],
  currentUserId?: string
): ProcessedReto21Data {
  const byUser = new Map<
    string,
    {
      email: string;
      displayName: string;
      rankingAlias?: string;
      avatarId?: string;
      entries: Reto21EntryDTO[];
    }
  >();

  for (const row of rows) {
    const email = row.profileEmail || `${row.user_id.slice(0, 6)}@genylab.local`;
    const displayName = row.profileName || email.split('@')[0] || 'Trader';
    let bucket = byUser.get(row.user_id);
    if (!bucket) {
      bucket = {
        email,
        displayName,
        rankingAlias: row.profileAlias || '',
        avatarId: row.profileAvatarId || '',
        entries: [],
      };
      byUser.set(row.user_id, bucket);
    }
    bucket.entries.push(dbRowToEntryDto(row));
  }

  const traderStatsList: TraderStats[] = [];
  for (const [uid, group] of byUser.entries()) {
    const stats = computeSingleTraderStats(group.entries, {
      userId: uid,
      email: group.email,
      displayName: group.displayName,
      rankingAlias: group.rankingAlias,
      avatarId: group.avatarId,
      isCurrentUser: uid === currentUserId,
    });
    if (stats) traderStatsList.push(stats);
  }

  return buildProcessedDataFromTraderStats(traderStatsList);
}

const parseCsvToArray = (csvText: string): string[][] => {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  let normalized = csvText.replace(/\r\n/g, '\n');
  if (!normalized.endsWith('\n')) {
    normalized += '\n';
  }

  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < normalized.length && normalized[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  return rows.filter((row) => row.length > 1 || (row.length === 1 && row[0] !== ''));
};

export function processGoogleFormsCsv(csvText: string): ProcessedReto21Data {
  const parsedRows = parseCsvToArray(csvText);

  if (parsedRows.length < 2) {
    return buildProcessedDataFromTraderStats([]);
  }

  const headerRow = parsedRows[0].map((h) => h.trim());
  const headerMap: { [key: number]: keyof RawDataEntry } = {};
  const rawHeaderKeys = Object.keys(RAW_CSV_HEADERS) as (keyof RawDataEntry)[];

  headerRow.forEach((header, index) => {
    const key =
      rawHeaderKeys.find((k) => RAW_CSV_HEADERS[k].trim() === header) ||
      rawHeaderKeys.find((k) => header.startsWith(RAW_CSV_HEADERS[k].split('\n')[0].trim()));
    if (key) {
      headerMap[index] = key;
    }
  });

  if (
    !Object.values(headerMap).includes('email') ||
    !Object.values(headerMap).includes('timestamp')
  ) {
    throw new Error(
      "Columnas esenciales como 'Dirección de correo electrónico' o 'Marca temporal' no se encontraron. Verifica el formato del CSV."
    );
  }

  const data: RawDataEntry[] = parsedRows.slice(1).map((values) => {
    const entry: Partial<RawDataEntry> = {};
    Object.keys(headerMap).forEach((indexStr) => {
      const index = parseInt(indexStr, 10);
      const key = headerMap[index];
      entry[key] = values[index]?.trim() || '';
    });
    return entry as RawDataEntry;
  });

  const userEntries: { [email: string]: { [date: string]: RawDataEntry } } = {};
  for (const entry of data) {
    if (!entry.email || !entry.timestamp) continue;
    const date = getDateFromTimestamp(entry.timestamp);
    if (!userEntries[entry.email]) {
      userEntries[entry.email] = {};
    }
    if (
      !userEntries[entry.email][date] ||
      parseTimestamp(entry.timestamp) > parseTimestamp(userEntries[entry.email][date].timestamp)
    ) {
      userEntries[entry.email][date] = entry;
    }
  }

  const traderStatsList: TraderStats[] = [];
  Object.keys(userEntries).forEach((email) => {
    const dailyEntries = Object.values(userEntries[email]);
    if (dailyEntries.length === 0) return;

    let totalTrades = 0;
    let positiveTrades = 0;
    let negativeTrades = 0;
    let totalGains = 0;
    let totalLosses = 0;
    let diasOperados = 0;
    const sentimentCounts: { [key: string]: number } = {};
    const observations: string[] = [];

    dailyEntries.forEach((entry) => {
      const didTradeRaw = String(entry.didTrade || '');
      if (didTradeRaw.includes('✅') || /^s[ií]\b/i.test(didTradeRaw.trim())) {
        diasOperados++;
        const entryPositive = cleanNumber(entry.positiveTrades);
        const entryNegative = cleanNumber(entry.negativeTrades);
        const entryTotal = cleanNumber(entry.tradeCount);

        if (entryTotal > 0 && Math.abs(entryTotal - (entryPositive + entryNegative)) < 0.1) {
          totalTrades += entryTotal;
        } else {
          totalTrades += entryPositive + entryNegative;
        }
        positiveTrades += entryPositive;
        negativeTrades += entryNegative;
        totalGains += Math.max(0, cleanNumber(entry.totalGains));
        totalLosses += Math.abs(cleanNumber(entry.totalLosses));
      }

      if (entry.sentiment) {
        entry.sentiment.split(',').forEach((s) => {
          const trimmed = s.trim();
          if (trimmed) {
            sentimentCounts[trimmed] = (sentimentCounts[trimmed] || 0) + 1;
          }
        });
      }
      if (entry.observations) {
        observations.push(entry.observations);
      }
    });

    const latestEntry = dailyEntries.reduce((latest, current) =>
      parseTimestamp(current.timestamp) > parseTimestamp(latest.timestamp) ? current : latest
    );

    traderStatsList.push({
      email,
      maskedEmail: maskEmail(email),
      participations: dailyEntries.length,
      diasOperados,
      totalTrades,
      positiveTrades,
      negativeTrades,
      totalGains,
      totalLosses,
      profitFactor:
        totalLosses > 0 ? totalGains / totalLosses : totalGains > 0 ? Infinity : 0,
      battingAverage: totalTrades > 0 ? positiveTrades / totalTrades : 0,
      avgPL: totalTrades > 0 ? (totalGains - totalLosses) / totalTrades : 0,
      accountType: normalizeAccountType(latestEntry.accountType || ''),
      sentiments: sentimentCounts,
      observations,
    });
  });

  return buildProcessedDataFromTraderStats(traderStatsList);
}
