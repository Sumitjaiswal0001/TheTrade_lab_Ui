import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { MarketStreamService, StreamProviderType, StreamCandleBar } from './market-stream.service';
import { ChartDataService, TimeframeId } from '../../../utils/chart-data.service';

export interface DatafeedConfiguration {
  supported_resolutions: string[];
  supports_marks: boolean;
  supports_timescale_marks: boolean;
  supports_time: boolean;
  symbols_types: { name: string; value: string }[];
}

export interface SymbolInfo {
  name: string;
  ticker: string;
  description: string;
  type: string;
  session: string;
  timezone: string;
  exchange: string;
  minmov: number;
  pricescale: number;
  has_intraday: boolean;
  has_weekly_and_monthly: boolean;
  supported_resolutions: string[];
  volume_precision: number;
  data_status: string;
}

export interface TradingViewBar {
  time: number; // Unix timestamp in milliseconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface SubscriptionRecord {
  subscriberUID: string;
  resolution: string;
  symbolInfo: SymbolInfo;
  callback: (bar: TradingViewBar) => void;
  resetCache?: () => void;
  lastBar: TradingViewBar | null;
}

@Injectable({
  providedIn: 'root'
})
export class TradingViewDatafeedService {
  private subscriptions = new Map<string, SubscriptionRecord>();
  private readonly realtimeUpdateSubject = new Subject<{ symbol: string; bar: TradingViewBar }>();
  public readonly realtimeUpdate$: Observable<{ symbol: string; bar: TradingViewBar }> = this.realtimeUpdateSubject.asObservable();

  // Replay-Aware Historical Datafeed State
  private isReplayActive: boolean = false;
  private replayHistoryBars: TradingViewBar[] = [];
  private replayCurrentIndex: number = -1;
  private replaySymbol: string = '';

  private readonly defaultConfig: DatafeedConfiguration = {
    supported_resolutions: ['1', '5', '15', '30', '60', '240', '1D', '1W'],
    supports_marks: false,
    supports_timescale_marks: false,
    supports_time: true,
    symbols_types: [
      { name: 'crypto', value: 'crypto' },
      { name: 'forex', value: 'forex' },
      { name: 'commodity', value: 'commodity' },
      { name: 'index', value: 'index' }
    ]
  };

  constructor(
    private http: HttpClient,
    private marketStream: MarketStreamService,
    private chartDataService: ChartDataService
  ) {
    // Pipe real-time candles from MarketStreamService directly to active subscribers
    this.marketStream.candleStream$.subscribe((streamBar: StreamCandleBar) => {
      this.handleIncomingStreamBar(streamBar);
    });
  }

  // =========================================================================
  // 1. TradingView onReady API
  // =========================================================================
  public onReady(callback: (config: DatafeedConfiguration) => void): void {
    setTimeout(() => callback(this.defaultConfig), 0);
  }

  // =========================================================================
  // 2. TradingView resolveSymbol API
  // =========================================================================
  public resolveSymbol(
    symbolName: string,
    onSymbolResolvedCallback: (symbolInfo: SymbolInfo) => void,
    onResolveErrorCallback: (reason: string) => void
  ): void {
    const cleanSym = (symbolName || 'BTCUSDT').toUpperCase();
    const isCrypto = cleanSym.includes('BTC') || cleanSym.includes('ETH') || cleanSym.includes('USDT');
    const isGold = cleanSym.includes('XAU') || cleanSym.includes('GOLD');

    const symbolInfo: SymbolInfo = {
      name: cleanSym,
      ticker: cleanSym,
      description: isGold ? 'Gold / US Dollar' : (isCrypto ? 'Bitcoin / Tether' : cleanSym),
      type: isCrypto ? 'crypto' : (isGold ? 'commodity' : 'forex'),
      session: '24x7',
      timezone: 'Etc/UTC',
      exchange: isCrypto ? 'Binance' : (isGold ? 'MT5 / TwelveData' : 'Forex'),
      minmov: 1,
      pricescale: isCrypto ? 100 : (isGold ? 100 : 100000),
      has_intraday: true,
      has_weekly_and_monthly: true,
      supported_resolutions: this.defaultConfig.supported_resolutions,
      volume_precision: isCrypto ? 4 : 2,
      data_status: 'streaming'
    };

    setTimeout(() => onSymbolResolvedCallback(symbolInfo), 0);
  }

  // =========================================================================
  // REPLAY-AWARE HISTORICAL DATAFEED CONTROLLER
  // =========================================================================

  public isReplayMode(): boolean {
    return this.isReplayActive;
  }

  public getReplayCurrentIndex(): number {
    return this.replayCurrentIndex;
  }

  public getReplayTotalBars(): number {
    return this.replayHistoryBars.length;
  }

  public getReplayCurrentBar(): TradingViewBar | null {
    if (this.replayCurrentIndex >= 0 && this.replayCurrentIndex < this.replayHistoryBars.length) {
      return this.replayHistoryBars[this.replayCurrentIndex];
    }
    return null;
  }

  public getReplayVisibleBars(): TradingViewBar[] {
    if (!this.isReplayActive || this.replayHistoryBars.length === 0) return [];
    return this.replayHistoryBars.slice(0, this.replayCurrentIndex + 1);
  }

  /**
   * Enters Replay mode: retains complete historical dataset internally while
   * strictly limiting exposed bars in getBars() to only those up to cutIndex.
   */
  public enterReplay(bars: TradingViewBar[], cutIndex?: number, symbol?: string): void {
    if (!bars || bars.length === 0) return;
    this.replayHistoryBars = bars.map(b => ({ ...b }));
    this.replaySymbol = symbol || '';
    const total = this.replayHistoryBars.length;
    let target = cutIndex !== undefined ? cutIndex : Math.max(0, Math.floor(total * 0.5));
    if (target < 0) target = 0;
    if (target >= total) target = total - 1;
    this.replayCurrentIndex = target;
    this.isReplayActive = true;

    // Notify all active TradingView subscribers to purge cached future bars
    this.subscriptions.forEach(sub => {
      sub.lastBar = null;
      if (sub.resetCache) sub.resetCache();
    });
  }

  /**
   * Advances the replay by one candle bar and emits it to TradingView subscribers.
   * Future candles remain invisible until this method is triggered.
   */
  public stepReplayForward(): TradingViewBar | null {
    if (!this.isReplayActive || this.replayHistoryBars.length === 0) return null;
    if (this.replayCurrentIndex >= this.replayHistoryBars.length - 1) return null;

    this.replayCurrentIndex++;
    const nextBar = this.replayHistoryBars[this.replayCurrentIndex];

    this.subscriptions.forEach(sub => {
      sub.lastBar = nextBar;
      sub.callback(nextBar);
      this.realtimeUpdateSubject.next({ symbol: sub.symbolInfo.name, bar: nextBar });
    });

    return nextBar;
  }

  /**
   * Steps backward in historical replay by resetting cache to the previous bar.
   */
  public stepReplayBackward(): TradingViewBar | null {
    if (!this.isReplayActive || this.replayHistoryBars.length === 0) return null;
    if (this.replayCurrentIndex <= 0) return null;

    this.replayCurrentIndex--;
    const currentBar = this.replayHistoryBars[this.replayCurrentIndex];

    this.subscriptions.forEach(sub => {
      sub.lastBar = currentBar;
      if (sub.resetCache) sub.resetCache();
    });

    return currentBar;
  }

  /**
   * Jumps directly to a specific historical index in the dataset.
   */
  public jumpReplayToIndex(targetIndex: number): boolean {
    if (!this.isReplayActive || this.replayHistoryBars.length === 0) return false;
    let target = targetIndex;
    if (target < 0) target = 0;
    if (target >= this.replayHistoryBars.length) target = this.replayHistoryBars.length - 1;
    this.replayCurrentIndex = target;

    this.subscriptions.forEach(sub => {
      sub.lastBar = null;
      if (sub.resetCache) sub.resetCache();
    });

    return true;
  }

  /**
   * Exits Replay mode and cleanly restores live market streaming without duplicate subscriptions.
   */
  public exitReplay(): void {
    this.isReplayActive = false;
    this.replayHistoryBars = [];
    this.replayCurrentIndex = -1;
    this.replaySymbol = '';

    this.subscriptions.forEach(sub => {
      sub.lastBar = null;
      if (sub.resetCache) sub.resetCache();
    });
  }

  // =========================================================================
  // 3. TradingView getBars API (Historical Bars)
  // =========================================================================
  public getBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    periodParams: { from: number; to: number; countBack: number; firstDataRequest: boolean },
    onHistoryCallback: (bars: TradingViewBar[], meta: { noData: boolean }) => void,
    onErrorCallback: (error: any) => void
  ): void {
    // REPLAY DATAFEED GUARD: In replay mode, expose ONLY historical candles up to replayCurrentIndex
    if (this.isReplayActive && this.replayHistoryBars.length > 0) {
      const visible = this.replayHistoryBars.slice(0, this.replayCurrentIndex + 1);
      setTimeout(() => {
        onHistoryCallback(visible, { noData: visible.length === 0 });
      }, 0);
      return;
    }

    const sym = symbolInfo.name.replace(/.*:/, '').toUpperCase();
    const isCrypto = sym.includes('BTC') || sym.includes('ETH');

    if (isCrypto) {
      // Fetch historical bars directly from Binance REST API for high fidelity crypto
      const binanceInterval = this.resolutionToBinanceInterval(resolution);
      const url = `https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${binanceInterval}&limit=500`;

      this.http.get<any[]>(url).subscribe({
        next: (data) => {
          if (!Array.isArray(data) || data.length === 0) {
            onHistoryCallback([], { noData: true });
            return;
          }

          const bars: TradingViewBar[] = data.map(item => ({
            time: Number(item[0]), // Timestamp in milliseconds
            open: parseFloat(item[1]),
            high: parseFloat(item[2]),
            low: parseFloat(item[3]),
            close: parseFloat(item[4]),
            volume: parseFloat(item[5])
          })).sort((a, b) => a.time - b.time);

          onHistoryCallback(bars, { noData: bars.length === 0 });
        },
        error: (err: any) => {
          // Fallback to local ChartDataService
          this.chartDataService.fetchFromApi(sym, this.resolutionToTimeframe(resolution)).then((res: any) => {
            const bars: TradingViewBar[] = (res.candles || []).map((b: any) => ({
              time: b.time * 1000,
              open: b.open,
              high: b.high,
              low: b.low,
              close: b.close,
              volume: b.volume
            }));
            onHistoryCallback(bars, { noData: bars.length === 0 });
          }).catch(() => {
            onHistoryCallback([], { noData: true });
          });
        }
      });
    } else {
      // Forex or Metals
      this.chartDataService.fetchFromApi(sym, this.resolutionToTimeframe(resolution)).then((res: any) => {
        const bars: TradingViewBar[] = (res.candles || []).map((b: any) => ({
          time: b.time * 1000,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
          volume: b.volume
        }));
        onHistoryCallback(bars, { noData: bars.length === 0 });
      }).catch(() => {
        onHistoryCallback([], { noData: true });
      });
    }
  }

  // =========================================================================
  // 4. TradingView subscribeBars API (Real-Time Live Updates)
  // =========================================================================
  public subscribeBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    onRealtimeCallback: (bar: TradingViewBar) => void,
    subscriberUID: string,
    onResetCacheNeededCallback: () => void
  ): void {
    const record: SubscriptionRecord = {
      subscriberUID,
      resolution,
      symbolInfo,
      callback: onRealtimeCallback,
      resetCache: onResetCacheNeededCallback,
      lastBar: null
    };

    this.subscriptions.set(subscriberUID, record);

    // If Replay is active, do not connect to external market stream
    if (this.isReplayActive) {
      return;
    }

    // Ensure MarketStreamService is connected to the right provider for this symbol
    const sym = symbolInfo.name.replace(/.*:/, '').toUpperCase();
    const provider = this.resolveProviderForSymbol(sym);
    const tf = this.resolutionToTimeframe(resolution);

    this.marketStream.connect({
      provider,
      symbol: sym,
      timeframe: tf
    });
  }

  // =========================================================================
  // 5. TradingView unsubscribeBars API
  // =========================================================================
  public unsubscribeBars(subscriberUID: string): void {
    this.subscriptions.delete(subscriberUID);
    if (this.subscriptions.size === 0 && !this.isReplayActive) {
      // Disconnect stream if no more listeners
      this.marketStream.disconnect();
    }
  }

  // =========================================================================
  // Internal Helpers & Real-Time Formatting
  // =========================================================================
  private handleIncomingStreamBar(streamBar: StreamCandleBar): void {
    // REPLAY ISOLATION GUARD: In replay mode, never allow live ticks to leak into simulation
    if (this.isReplayActive) {
      return;
    }

    const barTimeMs = streamBar.time > 1e11 ? streamBar.time : streamBar.time * 1000;

    this.subscriptions.forEach((sub) => {
      const intervalSec = this.resolutionToSeconds(sub.resolution);
      const intervalMs = intervalSec * 1000;
      const alignedTimeMs = Math.floor(barTimeMs / intervalMs) * intervalMs;

      let tvBar: TradingViewBar;

      if (!sub.lastBar || alignedTimeMs > sub.lastBar.time) {
        // Start a brand-new bar for the new interval boundary
        tvBar = {
          time: alignedTimeMs,
          open: streamBar.open,
          high: streamBar.high,
          low: streamBar.low,
          close: streamBar.close,
          volume: streamBar.volume
        };
      } else {
        // In-candle update: strictly preserve candle original open, expand high/low, update close
        tvBar = {
          time: sub.lastBar.time,
          open: sub.lastBar.open,
          high: Math.max(sub.lastBar.high, streamBar.high, streamBar.close),
          low: Math.min(sub.lastBar.low, streamBar.low, streamBar.close),
          close: streamBar.close,
          volume: streamBar.volume !== undefined
            ? (sub.lastBar.volume || 0) + (streamBar.isCumulativeVolume ? 0 : streamBar.volume)
            : sub.lastBar.volume
        };
      }

      sub.lastBar = tvBar;
      sub.callback(tvBar);
      this.realtimeUpdateSubject.next({ symbol: sub.symbolInfo.name, bar: tvBar });
    });
  }

  public resolveProviderForSymbol(symbol: string): StreamProviderType {
    const s = symbol.toUpperCase();
    if (s.includes('BTC') || s.includes('ETH') || s.includes('USDT') || s.includes('BINANCE')) {
      return 'binance';
    }
    if (s.includes('XAU') || s.includes('EUR') || s.includes('GBP') || s.includes('JPY')) {
      // Check if TwelveData key is present, otherwise fallback
      const apiCfg = this.chartDataService.getMarketDataApiConfig();
      if (apiCfg?.apiKey) return 'twelvedata';
      return 'mt5_local';
    }
    return 'binance';
  }

  private resolutionToBinanceInterval(res: string): string {
    const map: Record<string, string> = {
      '1': '1m',
      '3': '3m',
      '5': '5m',
      '15': '15m',
      '30': '30m',
      '60': '1h',
      '120': '2h',
      '240': '4h',
      '1D': '1d',
      '1W': '1w'
    };
    return map[res] || '15m';
  }

  private resolutionToTimeframe(res: string): TimeframeId {
    const map: Record<string, TimeframeId> = {
      '1': '1m',
      '5': '5m',
      '15': '15m',
      '30': '30m',
      '60': '1h',
      '240': '4h',
      '1D': '1d',
      '1W': '1w'
    };
    return map[res] || '15m';
  }

  private resolutionToSeconds(res: string): number {
    if (res === '1D') return 86400;
    if (res === '1W') return 604800;
    const mins = parseInt(res, 10);
    return isNaN(mins) ? 900 : mins * 60;
  }
}
