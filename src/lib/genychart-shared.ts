export const DEFAULT_GENYCHART_DRIVE_API_URL =
  'https://script.google.com/macros/s/AKfycbxUBW_WUhwUfLLp5OP7slHYUAU3M8JsS9vf64kWpxJwVsWrGWfBOC8Md7SU7Z4NLTkLBg/exec';

export interface FuturesSpec {
  root: string;
  tickSize: number;
  tickValueUsd: number;
  pointMultUsd: number;
}

export const GENYCHART_FUTURES_SPECS: Record<string, FuturesSpec> = {
  MNQ: { root: 'MNQ', tickSize: 0.25, tickValueUsd: 0.5, pointMultUsd: 2 },
  NQ: { root: 'NQ', tickSize: 0.25, tickValueUsd: 5.0, pointMultUsd: 20 },
  MES: { root: 'MES', tickSize: 0.25, tickValueUsd: 1.25, pointMultUsd: 5 },
  ES: { root: 'ES', tickSize: 0.25, tickValueUsd: 12.5, pointMultUsd: 50 },
  MYM: { root: 'MYM', tickSize: 1.0, tickValueUsd: 0.5, pointMultUsd: 0.5 },
  YM: { root: 'YM', tickSize: 1.0, tickValueUsd: 5.0, pointMultUsd: 5 },
  M2K: { root: 'M2K', tickSize: 0.1, tickValueUsd: 0.5, pointMultUsd: 5 },
  RTY: { root: 'RTY', tickSize: 0.1, tickValueUsd: 5.0, pointMultUsd: 50 },
  MGC: { root: 'MGC', tickSize: 0.1, tickValueUsd: 1.0, pointMultUsd: 10 },
  GC: { root: 'GC', tickSize: 0.1, tickValueUsd: 10.0, pointMultUsd: 100 },
  MCL: { root: 'MCL', tickSize: 0.01, tickValueUsd: 1.0, pointMultUsd: 100 },
  CL: { root: 'CL', tickSize: 0.01, tickValueUsd: 10.0, pointMultUsd: 1000 },
  MBT: { root: 'MBT', tickSize: 5.0, tickValueUsd: 0.5, pointMultUsd: 0.1 },
};

export function getFuturesSpec(instrument: string): FuturesSpec {
  const clean = String(instrument || '')
    .trim()
    .toUpperCase()
    .replace(/^\//, '');
  const token = clean.split(/[\s\-_]/)[0] || clean;
  const exact = GENYCHART_FUTURES_SPECS[token];
  if (exact) return exact;
  const prefix = Object.keys(GENYCHART_FUTURES_SPECS)
    .sort((a, b) => b.length - a.length)
    .find((k) => clean.startsWith(k));
  if (prefix) return GENYCHART_FUTURES_SPECS[prefix];
  return { root: token || 'FUT', tickSize: 0.25, tickValueUsd: 1.0, pointMultUsd: 4 };
}

export const GENYCHART_DEFAULT_LIVE_INSTRUMENTS = [
  'MES',
  'MNQ',
  'ES',
  'NQ',
  'MYM',
  'YM',
  'M2K',
  'RTY',
  'MGC',
  'GC',
  'MCL',
  'CL',
  'MBT',
] as const;

export function getFutureRoot(instrument: string): string {
  const clean = String(instrument || '')
    .trim()
    .toUpperCase()
    .replace(/^\//, '')
    .replace(/=F$/, '');
  const token = clean.split(/[\s\-_:]/)[0] || clean;
  const spec = getFuturesSpec(token);
  return spec.root;
}

const YAHOO_FUTURES_MAP: Record<string, string> = {
  MNQ: 'NQ=F',
  NQ: 'NQ=F',
  MES: 'ES=F',
  ES: 'ES=F',
  MYM: 'YM=F',
  YM: 'YM=F',
  M2K: 'RTY=F',
  RTY: 'RTY=F',
  MGC: 'GC=F',
  GC: 'GC=F',
  MCL: 'CL=F',
  CL: 'CL=F',
  MBT: 'BTC=F',
};

export function getYahooFuturesSymbol(instrument: string): string {
  const root = getFutureRoot(instrument);
  return YAHOO_FUTURES_MAP[root] || `${root}=F`;
}

const TASTYTRADE_CODE_CANDIDATES: Record<string, string[]> = {
  MNQ: ['MNQ', 'NQ'],
  NQ: ['NQ', 'MNQ'],
  MES: ['MES', 'ES'],
  ES: ['ES', 'MES'],
  MYM: ['MYM', 'YM'],
  YM: ['YM', 'MYM'],
  M2K: ['M2K', 'RTY'],
  RTY: ['RTY', 'M2K'],
  MGC: ['MGC', 'GC'],
  GC: ['GC', 'MGC'],
  MCL: ['MCL', 'CL'],
  CL: ['CL', 'MCL'],
  MBT: ['MBT', 'BTC'],
};

export function getTastytradeProductCodes(instrument: string): string[] {
  const root = getFutureRoot(instrument);
  return TASTYTRADE_CODE_CANDIDATES[root] || [root];
}

const CANONICAL_POC_PAIR: Record<string, string[]> = {
  MNQ: ['MNQ', 'NQ'],
  NQ: ['NQ', 'MNQ'],
  MES: ['MES', 'ES'],
  ES: ['ES', 'MES'],
  MYM: ['MYM', 'YM'],
  YM: ['YM', 'MYM'],
  M2K: ['M2K', 'RTY'],
  RTY: ['RTY', 'M2K'],
  MGC: ['MGC', 'GC'],
  GC: ['GC', 'MGC'],
  MCL: ['MCL', 'CL'],
  CL: ['CL', 'MCL'],
  MBT: ['MBT', 'BTC'],
};

export function getCanonicalPocRoots(instrument: string): string[] {
  const root = getFutureRoot(instrument);
  return CANONICAL_POC_PAIR[root] || [root];
}

/**
 * Compact 32-element 1m bar matching GenyChart v1.1.0:
 * [0:ts, 1:open, 2:high, 3:low, 4:close, 5:vol,
 *  6:atr1m, 7:atr5m, 8:atr15m,
 *  9:col1m, 10:col3m, 11:col5m, 12:col15m,
 *  13:g1m, 14:d1m, 15:s1m, 16:g3m, 17:d3m, 18:s3m,
 *  19:g5m, 20:d5m, 21:s5m, 22:g15m, 23:d15m, 24:s15m,
 *  25:p30, 26:p60, 27:p120, 28:p240, 29:pD, 30:pW, 31:tickSize]
 */
export type GenyChartBar = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
  string,
  string,
  string,
  number,
  string,
  string,
  number,
  string,
  string,
  number,
  string,
  string,
  number,
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
