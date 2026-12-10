export type LiveCandle1m = [number, number, number, number, number, number];

export type DXLinkStatus =
  | 'connecting'
  | 'authenticating'
  | 'subscribing'
  | 'live'
  | 'reconnecting'
  | 'closed'
  | 'error';

export interface DXLinkStreamOptions {
  url: string;
  token: string;
  candleSymbol: string;
  tickSymbol: string;
  fromTimeMs: number;
  onStatus: (status: DXLinkStatus, detail?: string) => void;
  onCandleSnapshot: (bars: LiveCandle1m[]) => void;
  onCandleUpdate: (bar: LiveCandle1m) => void;
  onTrade: (trade: { tsSec: number; price: number; size: number }) => void;
  onQuote: (quote: {
    bid: number | null;
    ask: number | null;
    bidSize: number | null;
    askSize: number | null;
  }) => void;
  onError: (code: string, message: string) => void;
  onAuthExpired: () => void;
}

const DEFAULT_FIELDS: Record<string, string[]> = {
  Candle: ['eventType', 'eventSymbol', 'eventFlags', 'time', 'open', 'high', 'low', 'close', 'volume'],
  Trade: ['eventType', 'eventSymbol', 'time', 'price', 'size'],
  Quote: ['eventType', 'eventSymbol', 'bidPrice', 'askPrice', 'bidSize', 'askSize'],
};

const REMOVE_EVENT_FLAG = 0x02;
const SNAPSHOT_END_MASK = 0x08 | 0x10;
const RECONNECT_DELAYS_MS = [2000, 5000, 10000, 20000];

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed || trimmed === 'NaN' || trimmed === 'Infinity' || trimmed === '-Infinity') {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toPositivePrice(val: unknown): number | null {
  const n = toFiniteNumber(val);
  return n !== null && n > 0 ? n : null;
}

export class DXLinkStreamClient {
  private readonly opts: DXLinkStreamOptions;
  private ws: WebSocket | null = null;
  private closed = false;
  private authAttempted = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private keepaliveTimer: ReturnType<typeof setInterval> | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotMaxTimer: ReturnType<typeof setTimeout> | null = null;
  private hasReceivedData = false;
  private snapshotCommitted = false;
  private snapshotMap = new Map<number, LiveCandle1m>();
  private pendingTrades: Array<{ tsSec: number; price: number; size: number }> = [];
  private eventFields: Record<string, string[]> = { ...DEFAULT_FIELDS };

  constructor(opts: DXLinkStreamOptions) {
    this.opts = opts;
    this.connect();
  }

  private connect() {
    if (this.closed) return;
    this.clearTimers();
    this.authAttempted = false;
    this.opts.onStatus(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');

    let socket: WebSocket;
    try {
      socket = new WebSocket(this.opts.url);
    } catch (err) {
      this.opts.onStatus('error');
      this.opts.onError(
        'ws_open_failed',
        err instanceof Error ? err.message : 'No se pudo abrir la conexión WebSocket.'
      );
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      if (this.closed || this.ws !== socket) return;
      this.opts.onStatus('authenticating');
      this.send({
        type: 'SETUP',
        channel: 0,
        version: '0.1-js/1.0.0',
        keepaliveTimeout: 60,
        acceptKeepaliveTimeout: 60,
      });
      this.keepaliveTimer = setInterval(() => {
        this.send({ type: 'KEEPALIVE', channel: 0 });
      }, 25_000);
    };

    socket.onmessage = (ev) => {
      if (this.closed || this.ws !== socket) return;
      if (typeof ev.data !== 'string') return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(ev.data) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handleMessage(msg);
    };

    socket.onerror = () => {
      if (this.closed || this.ws !== socket) return;
      this.opts.onStatus('error', 'Error de conexión DXLink');
    };

    socket.onclose = () => {
      if (this.ws === socket) {
        this.ws = null;
      }
      this.clearTimers();
      if (!this.closed) {
        this.scheduleReconnect();
      }
    };
  }

  private send(payload: Record<string, unknown>) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // Socket close handler will trigger reconnect
    }
  }

  private clearTimers() {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.snapshotTimer) {
      clearTimeout(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    if (this.snapshotMaxTimer) {
      clearTimeout(this.snapshotMaxTimer);
      this.snapshotMaxTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.closed) return;
    const delay =
      RECONNECT_DELAYS_MS[Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
    this.reconnectAttempt++;
    this.opts.onStatus('reconnecting', `Reconectando en ${Math.round(delay / 1000)} s…`);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }

  private handleMessage(msg: Record<string, unknown>) {
    const type = String(msg.type || '');

    if (type === 'KEEPALIVE') {
      if (Number(msg.channel) === 0) {
        this.send({ type: 'KEEPALIVE', channel: 0 });
      }
      return;
    }

    if (type === 'AUTH_STATE') {
      const state = String(msg.state || '');
      if (state === 'UNAUTHORIZED') {
        if (this.authAttempted) {
          this.close();
          this.opts.onStatus('error', 'Token de DXLink expirado o rechazado');
          this.opts.onAuthExpired();
          return;
        }
        this.authAttempted = true;
        this.send({
          type: 'AUTH',
          channel: 0,
          token: this.opts.token,
        });
      } else if (state === 'AUTHORIZED') {
        this.reconnectAttempt = 0;
        this.opts.onStatus('subscribing');
        this.send({
          type: 'CHANNEL_REQUEST',
          channel: 1,
          service: 'FEED',
          parameters: { contract: 'AUTO' },
        });
      }
      return;
    }

    if (type === 'CHANNEL_OPENED' && Number(msg.channel) === 1) {
      this.send({
        type: 'FEED_SETUP',
        channel: 1,
        acceptDataFormat: 'FULL',
        acceptAggregationPeriod: 0.15,
        acceptEventFields: DEFAULT_FIELDS,
      });
      return;
    }

    if (type === 'FEED_CONFIG' && Number(msg.channel) === 1) {
      const serverFields = msg.eventFields as Record<string, unknown> | undefined;
      if (serverFields && typeof serverFields === 'object') {
        for (const [k, v] of Object.entries(serverFields)) {
          if (Array.isArray(v)) {
            this.eventFields[k] = v.map(String);
          }
        }
      }

      this.snapshotCommitted = false;
      this.snapshotMap.clear();
      this.pendingTrades = [];

      this.send({
        type: 'FEED_SUBSCRIPTION',
        channel: 1,
        reset: true,
        add: [
          {
            type: 'Candle',
            symbol: this.opts.candleSymbol,
            fromTime: this.opts.fromTimeMs,
          },
          {
            type: 'Trade',
            symbol: this.opts.tickSymbol,
          },
          {
            type: 'Quote',
            symbol: this.opts.tickSymbol,
          },
        ],
      });

      if (this.watchdogTimer) clearTimeout(this.watchdogTimer);
      this.watchdogTimer = setTimeout(() => {
        if (!this.hasReceivedData && !this.closed) {
          this.opts.onError(
            'no_futures_data',
            'No llegaron velas ni ticks de futuros tras 12 s. Si tu cuenta tastytrade no está fondeada o aún no tiene permisos de futuros activos, usa el modo Diferido (~15m).'
          );
        }
      }, 12_000);

      if (this.snapshotMaxTimer) clearTimeout(this.snapshotMaxTimer);
      this.snapshotMaxTimer = setTimeout(() => {
        if (!this.snapshotCommitted && !this.closed && this.pendingTrades.length > 0) {
          this.commitSnapshot();
        }
      }, 1500);
      return;
    }

    if (type === 'FEED_DATA' && Number(msg.channel) === 1) {
      this.parseFeedData(msg.data);
      return;
    }

    if (type === 'ERROR') {
      const code = String(msg.error || 'dxlink_error');
      const message = String(msg.message || 'Error del servidor DXLink.');
      if (/auth|token|unauthorized/i.test(`${code} ${message}`)) {
        this.close();
        this.opts.onAuthExpired();
        return;
      }
      this.opts.onError(code, message);
    }
  }

  private parseFeedData(raw: unknown) {
    if (!Array.isArray(raw) || raw.length === 0) return;

    const events: Array<Record<string, unknown>> = [];

    for (let i = 0; i < raw.length; i++) {
      const item = raw[i];
      if (typeof item === 'string' && Array.isArray(raw[i + 1])) {
        const eventType = item;
        const flat = raw[i + 1] as unknown[];
        i++;
        const fields = this.eventFields[eventType] || DEFAULT_FIELDS[eventType];
        if (!fields || !fields.length) continue;
        for (let offset = 0; offset + fields.length <= flat.length; offset += fields.length) {
          const obj: Record<string, unknown> = { eventType };
          for (let f = 0; f < fields.length; f++) {
            obj[fields[f]] = flat[offset + f];
          }
          events.push(obj);
        }
      } else if (Array.isArray(item) && typeof item[0] === 'string') {
        const eventType = item[0];
        const fields = this.eventFields[eventType] || DEFAULT_FIELDS[eventType];
        if (!fields || !fields.length) continue;
        const obj: Record<string, unknown> = { eventType };
        for (let f = 0; f < fields.length && f < item.length; f++) {
          obj[fields[f]] = item[f];
        }
        events.push(obj);
      } else if (item && typeof item === 'object') {
        events.push(item as Record<string, unknown>);
      }
    }

    let snapshotShouldEnd = false;

    for (const ev of events) {
      const eventType = String(ev.eventType || '');

      if (eventType === 'Candle') {
        const timeMs = toFiniteNumber(ev.time);
        const flags = toFiniteNumber(ev.eventFlags) ?? 0;

        if ((flags & SNAPSHOT_END_MASK) !== 0) {
          snapshotShouldEnd = true;
        }
        if ((flags & REMOVE_EVENT_FLAG) !== 0) {
          if (!this.snapshotCommitted && timeMs !== null) {
            const tsSec = Math.floor(timeMs / 1000 / 60) * 60;
            this.snapshotMap.delete(tsSec);
          }
          continue;
        }

        const o = toPositivePrice(ev.open);
        const h = toPositivePrice(ev.high);
        const l = toPositivePrice(ev.low);
        const c = toPositivePrice(ev.close);

        if (timeMs !== null && o !== null && h !== null && l !== null && c !== null) {
          this.markLive();
          const tsSec = Math.floor(timeMs / 1000 / 60) * 60;
          const vol = toFiniteNumber(ev.volume) ?? 0;
          const bar: LiveCandle1m = [tsSec, o, Math.max(h, o, c), Math.min(l, o, c), c, vol];

          if (!this.snapshotCommitted) {
            this.snapshotMap.set(tsSec, bar);
          } else {
            this.opts.onCandleUpdate(bar);
          }
        }
      } else if (eventType === 'Trade') {
        const price = toPositivePrice(ev.price);
        if (price !== null) {
          this.markLive();
          const timeMs = toFiniteNumber(ev.time);
          const tsSec = Math.floor((timeMs && timeMs > 0 ? timeMs : Date.now()) / 1000);
          const size = toFiniteNumber(ev.size) ?? 0;
          const trade = { tsSec, price, size };
          if (!this.snapshotCommitted) {
            if (this.pendingTrades.length < 200) {
              this.pendingTrades.push(trade);
            }
            if (!this.snapshotMaxTimer) {
              this.snapshotMaxTimer = setTimeout(() => {
                if (!this.snapshotCommitted && !this.closed) {
                  this.commitSnapshot();
                }
              }, 1000);
            }
          } else {
            this.opts.onTrade(trade);
          }
        }
      } else if (eventType === 'Quote') {
        const bid = toPositivePrice(ev.bidPrice);
        const ask = toPositivePrice(ev.askPrice);
        if (bid !== null || ask !== null) {
          this.opts.onQuote({
            bid,
            ask,
            bidSize: toFiniteNumber(ev.bidSize),
            askSize: toFiniteNumber(ev.askSize),
          });
        }
      }
    }

    if (!this.snapshotCommitted && this.snapshotMap.size > 0) {
      if (snapshotShouldEnd) {
        this.commitSnapshot();
      } else {
        if (this.snapshotTimer) clearTimeout(this.snapshotTimer);
        this.snapshotTimer = setTimeout(() => this.commitSnapshot(), 350);
      }
    }
  }

  private markLive() {
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (!this.hasReceivedData) {
      this.hasReceivedData = true;
      this.opts.onStatus('live');
    }
  }

  private commitSnapshot() {
    if (this.snapshotTimer) {
      clearTimeout(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    if (this.snapshotMaxTimer) {
      clearTimeout(this.snapshotMaxTimer);
      this.snapshotMaxTimer = null;
    }
    if (this.snapshotCommitted) return;
    this.snapshotCommitted = true;
    const sorted = Array.from(this.snapshotMap.values()).sort((a, b) => a[0] - b[0]);
    this.snapshotMap.clear();
    if (sorted.length > 0) {
      this.opts.onCandleSnapshot(sorted);
    }
    const queued = this.pendingTrades.splice(0, this.pendingTrades.length);
    for (const trade of queued) {
      this.opts.onTrade(trade);
    }
  }

  public close() {
    this.closed = true;
    this.clearTimers();
    this.pendingTrades = [];
    this.snapshotMap.clear();
    if (this.ws) {
      try {
        this.ws.close(1000, 'client_closed');
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.opts.onStatus('closed');
  }
}
