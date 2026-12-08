import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { CandleBar, TimeframeId, ChartDataService } from '../../../utils/chart-data.service';

export type StreamConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'LIVE' | 'SIMULATED' | 'RECONNECTING' | 'ERROR' | 'STALE';
export type StreamProviderType = 'binance' | 'twelvedata' | 'mt5_local' | 'mock';

export interface StreamCandleBar extends CandleBar {
  isCumulativeVolume?: boolean;
}

export interface StreamConfig {
  provider: StreamProviderType;
  symbol: string;
  timeframe: TimeframeId;
  apiKey?: string;
  customWsUrl?: string;
}

export interface StreamGapEvent {
  symbol: string;
  timeframe: TimeframeId;
  expectedTime: number;
  actualTime: number;
  missingSeconds: number;
}

@Injectable({
  providedIn: 'root'
})
export class MarketStreamService implements OnDestroy {
  private ws: WebSocket | null = null;
  private currentConfig: StreamConfig | null = null;

  private readonly statusSubject = new BehaviorSubject<StreamConnectionStatus>('DISCONNECTED');
  public readonly connectionStatus$: Observable<StreamConnectionStatus> = this.statusSubject.asObservable();

  private readonly candleSubject = new Subject<StreamCandleBar>();
  public readonly candleStream$: Observable<StreamCandleBar> = this.candleSubject.asObservable();

  private readonly gapSubject = new Subject<StreamGapEvent>();
  public readonly gapDetected$: Observable<StreamGapEvent> = this.gapSubject.asObservable();

  private readonly errorSubject = new BehaviorSubject<string>('');
  public readonly streamError$: Observable<string> = this.errorSubject.asObservable();

  private readonly staleSubject = new BehaviorSubject<boolean>(false);
  public readonly isFeedStale$: Observable<boolean> = this.staleSubject.asObservable();

  private readonly feedStatusSubject = new BehaviorSubject<string>('');
  public readonly feedStatus$: Observable<string> = this.feedStatusSubject.asObservable();

  private readonly lastTickDetailSubject = new BehaviorSubject<{
    symbol: string;
    price: number;
    bid?: number;
    ask?: number;
    volume?: number;
    time: number;
    ageSec?: number;
  } | null>(null);
  public readonly lastTickDetail$: Observable<{
    symbol: string;
    price: number;
    bid?: number;
    ask?: number;
    volume?: number;
    time: number;
    ageSec?: number;
  } | null> = this.lastTickDetailSubject.asObservable();

  private lastReceivedBar: CandleBar | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;
  private reconnectTimer: any = null;
  private mockTimer: any = null;
  private staleWatchdogTimer: any = null;
  private lastTickTimestamp = 0;
  private isExplicitlyStopped = false;
  private _lastUpdateTime: string | null = null;

  constructor(private chartDataService: ChartDataService) {}

  public get isConnected(): boolean {
    const s = this.statusSubject.value;
    return s === 'CONNECTED' || s === 'LIVE' || s === 'SIMULATED';
  }

  public get isLive(): boolean {
    return this.statusSubject.value === 'LIVE';
  }

  public get isSimulated(): boolean {
    return this.statusSubject.value === 'SIMULATED';
  }

  public get currentStatus(): StreamConnectionStatus {
    return this.statusSubject.value;
  }

  public get activeProvider(): StreamProviderType | null {
    return this.currentConfig?.provider || null;
  }

  public get lastUpdateTime(): string | null {
    return this._lastUpdateTime;
  }

  public get reconnectAttemptCount(): number {
    return this.reconnectAttempts;
  }

  /**
   * Connect to market stream using the provided configuration.
   */
  public connect(config: StreamConfig): void {
    this.disconnect();
    this.currentConfig = { ...config };
    this.isExplicitlyStopped = false;
    this.reconnectAttempts = 0;
    this.errorSubject.next('');
    this.staleSubject.next(false);

    if (config.provider === 'mock') {
      this.startMockStream(config);
      return;
    }

    this.initiateWebSocket(config);
  }

  /**
   * Dynamically switch symbol or timeframe without disconnecting active WebSocket if supported.
   */
  public changeSubscription(newSymbol: string, newTimeframe: TimeframeId): void {
    if (!this.currentConfig) return;
    const previousConfig = { ...this.currentConfig };
    this.currentConfig.symbol = newSymbol;
    this.currentConfig.timeframe = newTimeframe;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendUnsubscribeMessage(previousConfig);
      this.sendSubscriptionMessage(this.currentConfig);
    } else {
      this.connect(this.currentConfig);
    }
  }

  /**
   * Safely disconnect current stream and cancel any pending reconnection.
   */
  public disconnect(): void {
    this.isExplicitlyStopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.mockTimer) {
      clearInterval(this.mockTimer);
      this.mockTimer = null;
    }
    if (this.staleWatchdogTimer) {
      clearInterval(this.staleWatchdogTimer);
      this.staleWatchdogTimer = null;
    }
    if (this.ws) {
      try {
        if (this.currentConfig && this.ws.readyState === WebSocket.OPEN) {
          this.sendUnsubscribeMessage(this.currentConfig);
        }
        this.ws.onopen = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    this.statusSubject.next('DISCONNECTED');
    this.staleSubject.next(false);
    this.lastReceivedBar = null;
  }

  /**
   * Seed the last known bar to prevent false-positive gap detection on startup.
   */
  public setBaselineBar(bar: CandleBar | null): void {
    this.lastReceivedBar = bar;
  }

  private initiateWebSocket(config: StreamConfig): void {
    const url = this.resolveWsUrl(config);
    if (!url) {
      this.errorSubject.next('Market data provider endpoint is not configured.');
      this.statusSubject.next('ERROR');
      return;
    }

    this.statusSubject.next(this.reconnectAttempts > 0 ? 'RECONNECTING' : 'CONNECTING');

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.statusSubject.next('CONNECTED');
        this.startStaleWatchdog();
        this.sendSubscriptionMessage(config);
      };

      this.ws.onmessage = (event: MessageEvent) => {
        this.handleIncomingRawMessage(event.data, config);
      };

      this.ws.onerror = () => {
        if (config.provider === 'mt5_local') {
          this.errorSubject.next('MT5 companion service is not reachable at 127.0.0.1:8001. Ensure companion service is running.');
        } else {
          this.errorSubject.next('WebSocket connection error occurred.');
        }
        this.statusSubject.next('ERROR');
      };

      this.ws.onclose = () => {
        if (!this.isExplicitlyStopped) {
          this.scheduleReconnect(config);
        } else {
          this.statusSubject.next('DISCONNECTED');
        }
      };
    } catch {
      this.statusSubject.next('ERROR');
      if (!this.isExplicitlyStopped) {
        this.scheduleReconnect(config);
      }
    }
  }

  public cleanSymbolForBinance(rawSymbol: string): string {
    if (!rawSymbol) return 'btcusdt';
    let s = rawSymbol.trim().toLowerCase();
    if (s.includes(':')) s = s.split(':')[1];
    s = s.replace(/[\/\.\-_]/g, '');
    if (s === 'btc' || s === 'btcusd') return 'btcusdt';
    if (s === 'eth' || s === 'ethusd') return 'ethusdt';
    return s;
  }

  public mapTimeframeForBinance(timeframe: TimeframeId): string {
    const map: Record<string, string> = {
      '1m': '1m',
      '5m': '5m',
      '15m': '15m',
      '30m': '30m',
      '1h': '1h',
      '4h': '4h',
      '1d': '1d',
      '1w': '1w'
    };
    return map[timeframe] || '15m';
  }

  public formatSymbolForTwelveData(symbol: string): string {
    if (!symbol) return '';
    if (symbol.includes('/')) return symbol;
    // Standard 6-character currency or metal pairs: e.g. EURUSD -> EUR/USD, XAUUSD -> XAU/USD
    if (symbol.length === 6) {
      return `${symbol.substring(0, 3)}/${symbol.substring(3)}`;
    }
    return symbol;
  }

  private resolveWsUrl(config: StreamConfig): string | null {
    if (config.customWsUrl) {
      return config.customWsUrl;
    }
    if (config.provider === 'binance') {
      const sym = this.cleanSymbolForBinance(config.symbol);
      const tf = this.mapTimeframeForBinance(config.timeframe);
      return `wss://stream.binance.com:9443/ws/${sym}@kline_${tf}`;
    }
    if (config.provider === 'twelvedata') {
      const apiKey = config.apiKey || this.chartDataService.getMarketDataApiConfig()?.apiKey || '';
      return apiKey
        ? `wss://ws.twelvedata.com/v1/quotes/price?apikey=${encodeURIComponent(apiKey)}`
        : null;
    }
    if (config.provider === 'mt5_local') {
      return 'ws://127.0.0.1:8001/ws/stream';
    }
    return null;
  }

  private sendSubscriptionMessage(config: StreamConfig): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    if (config.provider === 'binance') {
      const sym = this.cleanSymbolForBinance(config.symbol);
      const tf = this.mapTimeframeForBinance(config.timeframe);
      const msg = {
        method: 'SUBSCRIBE',
        params: [
          `${sym}@kline_${tf}`,
          `${sym}@ticker`
        ],
        id: Date.now()
      };
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {}
    } else if (config.provider === 'twelvedata') {
      const formatted = this.formatSymbolForTwelveData(config.symbol);
      const msg = {
        action: 'subscribe',
        params: {
          symbols: formatted
        }
      };
      this.ws.send(JSON.stringify(msg));
    } else if (config.provider === 'mt5_local') {
      const msg = {
        command: 'subscribe',
        symbol: config.symbol,
        timeframe: config.timeframe
      };
      this.ws.send(JSON.stringify(msg));
    }
  }

  private sendUnsubscribeMessage(config: StreamConfig): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    if (config.provider === 'binance') {
      const sym = this.cleanSymbolForBinance(config.symbol);
      const tf = this.mapTimeframeForBinance(config.timeframe);
      const msg = {
        method: 'UNSUBSCRIBE',
        params: [
          `${sym}@kline_${tf}`,
          `${sym}@ticker`
        ],
        id: Date.now()
      };
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {}
    } else if (config.provider === 'twelvedata') {
      const formatted = this.formatSymbolForTwelveData(config.symbol);
      const msg = {
        action: 'unsubscribe',
        params: {
          symbols: formatted
        }
      };
      this.ws.send(JSON.stringify(msg));
    } else if (config.provider === 'mt5_local') {
      const msg = {
        command: 'unsubscribe',
        symbol: config.symbol
      };
      this.ws.send(JSON.stringify(msg));
    }
  }

  private handleIncomingRawMessage(raw: any, config: StreamConfig): void {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!parsed) return;

      // Handle provider error events and authentication rejections
      if (parsed.event === 'error' || parsed.status === 'error' || parsed.type === 'error') {
        const errorMsg = String(parsed.message || parsed.code || 'Market stream provider error');
        const isAuthError =
          errorMsg.toLowerCase().includes('api key') ||
          errorMsg.toLowerCase().includes('unauthorized') ||
          errorMsg.includes('401') ||
          errorMsg.toLowerCase().includes('forbidden');

        if (isAuthError) {
          // Bounded backoff / stop reconnect loop when credentials fail
          this.isExplicitlyStopped = true;
          if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
          }
        }

        this.statusSubject.next('ERROR');
        this.errorSubject.next(errorMsg);
        return;
      }

      // Subscription status error (e.g. symbol not permitted on plan)
      if (parsed.event === 'subscribe-status' && parsed.status === 'error') {
        this.statusSubject.next('ERROR');
        this.errorSubject.next(String(parsed.message || 'Symbol not permitted or not found on current plan.'));
        return;
      }

      // Companion feed status notifications (e.g. waiting for MT5 ticks or symbol mismatch)
      if (parsed.type === 'feed_status') {
        const msg = String(parsed.message || parsed.status || '');
        this.feedStatusSubject.next(msg);
        return;
      }

      // Companion subscription acknowledgment
      if (parsed.type === 'subscribed') {
        const msg = String(parsed.message || `Subscribed to ${parsed.symbol || config.symbol}`);
        this.feedStatusSubject.next(msg);
        return;
      }

      // Heartbeat or keepalive ping
      if (parsed.event === 'heartbeat' || parsed.type === 'ping') {
        this.lastTickTimestamp = Date.now();
        this.staleSubject.next(false);
        return;
      }

      const bar = this.normalizeMessageToCandle(parsed, config);
      if (bar && this.chartDataService.isValidCandle(bar)) {
        this.checkGap(bar, config.timeframe);
        this.lastReceivedBar = bar;
        this.lastTickTimestamp = Date.now();
        this._lastUpdateTime = new Date().toUTCString();
        this.staleSubject.next(false);

        // Record last verified tick details for diagnostics
        const nowSec = Math.floor(Date.now() / 1000);
        this.lastTickDetailSubject.next({
          symbol: config.symbol,
          price: bar.close,
          bid: parsed.bid !== undefined ? parseFloat(parsed.bid) : undefined,
          ask: parsed.ask !== undefined ? parseFloat(parsed.ask) : undefined,
          volume: bar.volume,
          time: bar.time,
          ageSec: Math.max(0, nowSec - bar.time)
        });
        this.feedStatusSubject.next(`LIVE feed streaming (${config.symbol})`);

        // Transition from CONNECTED to LIVE once real incoming market data confirmed
        if (config.provider !== 'mock' && this.statusSubject.value !== 'LIVE') {
          this.statusSubject.next('LIVE');
        }

        this.candleSubject.next(bar);
      }
    } catch {}
  }

  private startStaleWatchdog(): void {
    if (this.staleWatchdogTimer) {
      clearInterval(this.staleWatchdogTimer);
    }
    this.staleWatchdogTimer = setInterval(() => {
      const current = this.statusSubject.value;
      if ((current === 'LIVE' || current === 'SIMULATED') && this.lastTickTimestamp > 0) {
        const elapsedMs = Date.now() - this.lastTickTimestamp;
        if (elapsedMs > 30000 && !this.staleSubject.value) {
          this.staleSubject.next(true);
        }
      }
    }, 5000);
  }

  public isSymbolMatch(incomingSymbol?: string, targetSymbol?: string): boolean {
    if (!incomingSymbol || !targetSymbol) return true;
    const s1 = incomingSymbol.replace(/[\.\/\-_:]/g, '').toUpperCase();
    const s2 = targetSymbol.replace(/[\.\/\-_:]/g, '').toUpperCase();
    if (s1 === s2) return true;

    // Crypto aliases
    const btcAliases = ['BTCUSDT', 'BINANCEBTCUSDT', 'BTCUSD', 'BTC'];
    const s1IsBtc = btcAliases.some(a => s1.includes(a)) || s1.startsWith('BTC');
    const s2IsBtc = btcAliases.some(a => s2.includes(a)) || s2.startsWith('BTC');
    if (s1IsBtc && s2IsBtc) return true;

    const ethAliases = ['ETHUSDT', 'BINANCEETHUSDT', 'ETHUSD', 'ETH'];
    const s1IsEth = ethAliases.some(a => s1.includes(a)) || s1.startsWith('ETH');
    const s2IsEth = ethAliases.some(a => s2.includes(a)) || s2.startsWith('ETH');
    if (s1IsEth && s2IsEth) return true;

    // Gold aliases
    const goldAliases = ['XAUUSD', 'GOLD', 'XAUUSDM', 'XAUUSDA', 'XAUUSDRAW', 'XAUUSDPRO', 'OANDAXAUUSD'];
    const s1IsGold = goldAliases.some(a => s1.includes(a)) || s1.startsWith('XAU');
    const s2IsGold = goldAliases.some(a => s2.includes(a)) || s2.startsWith('XAU');
    if (s1IsGold && s2IsGold) return true;

    // Forex EURUSD aliases
    const eurAliases = ['EURUSD', 'FXEURUSD', 'EURUSDM', 'EURUSDRAW'];
    const s1IsEur = eurAliases.some(a => s1.includes(a)) || s1.startsWith('EURUSD');
    const s2IsEur = eurAliases.some(a => s2.includes(a)) || s2.startsWith('EURUSD');
    if (s1IsEur && s2IsEur) return true;

    return false;
  }

  public normalizeMessageToCandle(data: any, config: StreamConfig): StreamCandleBar | null {
    if (!data) return null;

    // Validate symbol match: reject mismatched symbols (e.g. USDCNH when expecting XAUUSD)
    const incomingSymbol = data.symbol || data.broker_symbol || data.s || (data.k ? data.k.s : undefined);
    if (incomingSymbol && !this.isSymbolMatch(incomingSymbol, config.symbol)) {
      this.feedStatusSubject.next(`Received tick for ${incomingSymbol}, expecting ${config.symbol}. Discarded.`);
      return null;
    }

    // Helper to extract timestamp (supports seconds, ms, and ISO string)
    const extractTime = (raw: any): number => {
      if (typeof raw === 'number') {
        return raw > 1e11 ? Math.floor(raw / 1000) : Math.floor(raw);
      }
      if (typeof raw === 'string') {
        const parsed = new Date(raw).getTime();
        return !isNaN(parsed) ? Math.floor(parsed / 1000) : Math.floor(Date.now() / 1000);
      }
      return Math.floor(Date.now() / 1000);
    };

    // Binance kline or 24hrTicker format
    if (config.provider === 'binance' || data.e === 'kline' || data.k) {
      const k = data.k;
      if (k && k.o !== undefined && k.c !== undefined) {
        const timeMs = Number(k.t || data.E || Date.now());
        const timeSec = Math.floor(timeMs / 1000);
        return {
          time: timeSec,
          open: parseFloat(k.o),
          high: parseFloat(k.h),
          low: parseFloat(k.l),
          close: parseFloat(k.c),
          volume: k.v !== undefined ? parseFloat(k.v) : undefined,
          isCumulativeVolume: false
        };
      }
      if (data.e === '24hrTicker' || (data.c !== undefined && data.s !== undefined)) {
        const p = parseFloat(data.c);
        if (!isNaN(p)) {
          const timeSec = Math.floor((data.E || Date.now()) / 1000);
          return {
            time: timeSec,
            open: p,
            high: data.h ? parseFloat(data.h) : p,
            low: data.l ? parseFloat(data.l) : p,
            close: p,
            volume: data.v ? parseFloat(data.v) : undefined,
            isCumulativeVolume: true
          };
        }
      }
    }

    // Twelve Data price tick or candle format
    if (config.provider === 'twelvedata') {
      if (data.event === 'price') {
        const p = typeof data.price === 'number' ? data.price
          : (typeof data.bid === 'number' && typeof data.ask === 'number' ? (data.bid + data.ask) / 2 : undefined);
        if (p !== undefined && !isNaN(p)) {
          const time = extractTime(data.timestamp ?? data.time);
          const hasDayVol = data.day_volume !== undefined;
          const vol = hasDayVol ? parseFloat(data.day_volume) : (data.volume !== undefined ? parseFloat(data.volume) : undefined);
          return { time, open: p, high: p, low: p, close: p, volume: vol, isCumulativeVolume: hasDayVol };
        }
      }
      if (data.open !== undefined && data.close !== undefined) {
        return {
          time: extractTime(data.time ?? data.timestamp),
          open: parseFloat(data.open),
          high: parseFloat(data.high),
          low: parseFloat(data.low),
          close: parseFloat(data.close),
          volume: data.volume !== undefined ? parseFloat(data.volume) : undefined
        };
      }
    }

    // MT5 Local Companion format: bar { time, open, high, low, close, volume } or tick { time, price/bid/ask }
    if (config.provider === 'mt5_local') {
      const open = data.open ?? data.Open;
      const close = data.close ?? data.Close;
      const high = data.high ?? data.High;
      const low = data.low ?? data.Low;
      const vol = data.volume ?? data.Volume;
      const rawTime = data.time ?? data.Time ?? data.timestamp ?? data.Timestamp;

      // Completed/Forming Bar
      if (open !== undefined && close !== undefined) {
        return {
          time: extractTime(rawTime),
          open: parseFloat(open),
          high: parseFloat(high ?? Math.max(open, close)),
          low: parseFloat(low ?? Math.min(open, close)),
          close: parseFloat(close),
          volume: vol !== undefined ? parseFloat(vol) : undefined
        };
      }

      // Tick format: price, last, or (bid + ask) / 2
      const tickPrice = data.price ?? data.Price ?? data.last ?? data.Last ?? 
        (data.bid !== undefined && data.ask !== undefined ? (Number(data.bid) + Number(data.ask)) / 2 : undefined);
      if (tickPrice !== undefined) {
        const p = parseFloat(tickPrice);
        if (!isNaN(p)) {
          return {
            time: extractTime(rawTime),
            open: p,
            high: p,
            low: p,
            close: p,
            volume: vol !== undefined ? parseFloat(vol) : 1
          };
        }
      }
    }

    // Direct CandleBar shape
    if (typeof data.time === 'number' && typeof data.open === 'number' && typeof data.close === 'number') {
      return {
        time: extractTime(data.time),
        open: data.open,
        high: data.high,
        low: data.low,
        close: data.close,
        volume: data.volume
      };
    }

    return null;
  }

  private checkGap(incomingBar: CandleBar, timeframe: TimeframeId): void {
    if (!this.lastReceivedBar) return;

    const tfConfig = ChartDataService.TIMEFRAMES.find(t => t.id === timeframe);
    const stepSeconds = tfConfig ? tfConfig.seconds : 60;
    const timeDiff = incomingBar.time - this.lastReceivedBar.time;

    // A gap exists if incoming bar is more than 1.5x the timeframe interval in the future
    if (timeDiff > stepSeconds * 1.5) {
      this.gapSubject.next({
        symbol: this.currentConfig?.symbol || '',
        timeframe,
        expectedTime: this.lastReceivedBar.time + stepSeconds,
        actualTime: incomingBar.time,
        missingSeconds: timeDiff - stepSeconds
      });
    }
  }

  private scheduleReconnect(config: StreamConfig): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.statusSubject.next('ERROR');
      return;
    }

    this.reconnectAttempts++;
    this.statusSubject.next('RECONNECTING');

    // Exponential backoff: 1s, 2s, 4s, 8s, up to 16s
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts - 1), 16000);
    this.reconnectTimer = setTimeout(() => {
      if (!this.isExplicitlyStopped) {
        this.initiateWebSocket(config);
      }
    }, delay);
  }

  private startMockStream(config: StreamConfig): void {
    this.statusSubject.next('SIMULATED');
    this.startStaleWatchdog();
    const tfConfig = ChartDataService.TIMEFRAMES.find(t => t.id === config.timeframe);
    const intervalSec = tfConfig ? Math.min(tfConfig.seconds, 5) : 1;

    let baseTime = Math.max(
      Math.floor(Date.now() / 1000),
      this.lastReceivedBar ? this.lastReceivedBar.time : 0
    );
    let lastPrice = this.lastReceivedBar ? this.lastReceivedBar.close : 2735.0;

    this.mockTimer = setInterval(() => {
      baseTime += intervalSec;
      const delta = (Math.random() - 0.49) * 0.5;
      const open = lastPrice;
      const close = +(open + delta).toFixed(2);
      const high = +(Math.max(open, close) + Math.random() * 0.3).toFixed(2);
      const low = +(Math.min(open, close) - Math.random() * 0.3).toFixed(2);
      const volume = Math.floor(Math.random() * 50 + 10);
      lastPrice = close;

      const mockBar: StreamCandleBar = { time: baseTime, open, high, low, close, volume, isCumulativeVolume: false };
      this.checkGap(mockBar, config.timeframe);
      this.lastReceivedBar = mockBar;
      this.lastTickTimestamp = Date.now();
      this._lastUpdateTime = new Date().toUTCString();
      this.staleSubject.next(false);
      this.candleSubject.next(mockBar);
    }, 1000);
  }

  ngOnDestroy(): void {
    this.disconnect();
    this.candleSubject.complete();
    this.statusSubject.complete();
    this.gapSubject.complete();
    this.errorSubject.complete();
    this.staleSubject.complete();
  }
}
