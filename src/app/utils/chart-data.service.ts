import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { ConstantData } from './constant-data';

export interface CandleBar {
  time: number;       // Unix timestamp in seconds (UTC)
  open: number;       // Finite numeric price
  high: number;       // Finite numeric price >= open, close, low
  low: number;        // Finite numeric price <= open, close, high
  close: number;      // Finite numeric price
  volume?: number;    // Non-negative numeric volume
}

export type TimeframeId = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '2h' | '4h' | '1d' | '1w' | '1M';

export interface TimeframeConfig {
  id: TimeframeId;
  label: string;
  seconds: number;
}

export interface InstrumentOption {
  symbol: string;
  name: string;
  decimals: number;
  basePrice: number;
  category: 'Forex' | 'Commodity' | 'Crypto' | 'Index';
}

export interface MarketDataApiConfig {
  apiUrl: string;
  apiKey?: string;
  enabled: boolean;
}

export interface MarketApiMeta {
  symbol?: string;
  interval?: string;
  timeframe?: string;
  count?: number;
  currency?: string;
  exchangeTimezone?: string;
  exchange?: string;
  type?: string;
  status?: string;
  plan?: string;
}

export interface ApiFetchResult {
  isConfigured: boolean;
  success: boolean;
  candles: CandleBar[];
  errorMessage?: string;
  meta?: MarketApiMeta;
}

export interface FreshnessInfo {
  isStale: boolean;
  lastBarTime?: number;
  lastBarUtcString?: string;
  ageDays?: number;
}

@Injectable({
  providedIn: 'root'
})
export class ChartDataService {
  public static readonly TIMEFRAMES: TimeframeConfig[] = [
    { id: '1m', label: '1m', seconds: 60 },
    { id: '3m', label: '3m', seconds: 180 },
    { id: '5m', label: '5m', seconds: 300 },
    { id: '15m', label: '15m', seconds: 900 },
    { id: '30m', label: '30m', seconds: 1800 },
    { id: '1h', label: '1h', seconds: 3600 },
    { id: '2h', label: '2h', seconds: 7200 },
    { id: '4h', label: '4h', seconds: 14400 },
    { id: '1d', label: '1d', seconds: 86400 },
    { id: '1w', label: '1w', seconds: 604800 }
  ];

  public static readonly INSTRUMENTS: InstrumentOption[] = [
    { symbol: 'XAUUSD', name: 'Gold Spot / US Dollar', decimals: 2, basePrice: 3859.50, category: 'Commodity' },
    { symbol: 'BTCUSD', name: 'Bitcoin / US Dollar', decimals: 2, basePrice: 88500.00, category: 'Crypto' },
    { symbol: 'ETHUSD', name: 'Ethereum / US Dollar', decimals: 2, basePrice: 3100.00, category: 'Crypto' },
    { symbol: 'EURUSD', name: 'Euro / US Dollar', decimals: 5, basePrice: 1.08250, category: 'Forex' },
    { symbol: 'GBPUSD', name: 'British Pound / US Dollar', decimals: 5, basePrice: 1.29800, category: 'Forex' },
    { symbol: 'US30', name: 'Dow Jones Industrial 30', decimals: 2, basePrice: 42120.00, category: 'Index' },
    { symbol: 'NAS100', name: 'Nasdaq 100 Index', decimals: 2, basePrice: 20150.00, category: 'Index' }
  ];

  constructor() {}

  /**
   * Formats a financial symbol for Twelve Data provider (e.g. XAUUSD -> XAU/USD).
   */
  public formatSymbolForTwelveData(symbol: string): string {
    if (!symbol) return '';
    if (symbol.includes('/')) return symbol;
    if (symbol.length === 6) {
      return `${symbol.substring(0, 3)}/${symbol.substring(3)}`;
    }
    return symbol;
  }

  /**
   * Maps internal timeframe ID to Twelve Data interval parameter.
   */
  public mapTimeframeToTwelveData(timeframe: TimeframeId): string {
    switch (timeframe) {
      case '1m': return '1min';
      case '5m': return '5min';
      case '15m': return '15min';
      case '30m': return '30min';
      case '1h': return '1h';
      case '4h': return '4h';
      case '1d': return '1day';
      case '1w': return '1week';
      case '1M': return '1month';
      default: return '1min';
    }
  }

  /**
   * Retrieves market-data API configuration if present in client storage or environment.
   */
  public getMarketDataApiConfig(): MarketDataApiConfig | null {
    // 1. Check local storage for explicitly saved config object
    try {
      const raw = localStorage.getItem('mytradelab_market_data_api_config');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.apiUrl === 'string' && parsed.apiUrl.trim().length > 0) {
          return {
            apiUrl: parsed.apiUrl.trim(),
            apiKey: parsed.apiKey || '',
            enabled: parsed.enabled !== false
          };
        }
      }
    } catch {}

    // 2. Check runtime environment variables (window.__env, window global, or Angular environment)
    try {
      const win = typeof window !== 'undefined' ? (window as any) : null;
      const envKey = win?.__env?.TWELVE_DATA_API_KEY ||
                     win?.__env?.MARKET_DATA_API_KEY ||
                     win?.TWELVE_DATA_API_KEY ||
                     win?.MARKET_DATA_API_KEY ||
                     localStorage.getItem('TWELVE_DATA_API_KEY') ||
                     localStorage.getItem('MARKET_DATA_API_KEY') ||
                     (environment?.twelveDataApiKey ? environment.twelveDataApiKey : '');

      const envUrl = win?.__env?.MARKET_DATA_API_URL ||
                     win?.MARKET_DATA_API_URL ||
                     (environment?.twelveDataApiUrl ? environment.twelveDataApiUrl : 'https://api.twelvedata.com/time_series');

      if (envKey && typeof envKey === 'string' && envKey.trim().length > 0) {
        return {
          apiUrl: envUrl,
          apiKey: envKey.trim(),
          enabled: true
        };
      }
    } catch {}

    return null;
  }

  /**
   * Persists or removes market-data API configuration in client storage.
   */
  public saveMarketDataApiConfig(config: MarketDataApiConfig | null): void {
    try {
      if (config) {
        localStorage.setItem('mytradelab_market_data_api_config', JSON.stringify(config));
      } else {
        localStorage.removeItem('mytradelab_market_data_api_config');
      }
    } catch {}
  }

  /**
   * Deterministically attempts configured market-data API with timeout and payload validation.
   * Supports Twelve Data Gold Spot (XAU/USD) & FX endpoints as well as generic OHLC REST APIs.
   */
  public async fetchFromApi(symbol: string, timeframe: TimeframeId): Promise<ApiFetchResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    // 1. Prioritize MyTradeLab local MT5 Market Data Baseline
    try {
      const backendUrl = `${ConstantData.getApiUrl()}market/candles?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}&limit=360`;
      const backendResp = await fetch(backendUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      if (backendResp.ok) {
        const backendCandles = await backendResp.json();
        if (Array.isArray(backendCandles) && backendCandles.length > 0) {
          clearTimeout(timeoutId);
          const sanitized = this.sanitizeCandles(backendCandles);
          if (sanitized.length > 0) {
            return {
              isConfigured: true,
              success: true,
              candles: sanitized,
              meta: { symbol, timeframe, count: sanitized.length }
            };
          }
        }
      }
    } catch {}

    const config = this.getMarketDataApiConfig();
    if (!config || !config.enabled) {
      clearTimeout(timeoutId);
      return {
        isConfigured: false,
        success: false,
        candles: [],
        errorMessage: 'Market-data API is not configured.'
      };
    }

    try {
      const url = new URL(config.apiUrl);
      const isTwelveData = config.apiUrl.includes('twelvedata.com');

      if (isTwelveData) {
        const formattedSymbol = this.formatSymbolForTwelveData(symbol);
        const mappedInterval = this.mapTimeframeToTwelveData(timeframe);
        url.searchParams.set('symbol', formattedSymbol);
        url.searchParams.set('interval', mappedInterval);
        url.searchParams.set('outputsize', '360');
        if (config.apiKey) {
          url.searchParams.set('apikey', config.apiKey);
        }
      } else {
        url.searchParams.set('symbol', symbol);
        url.searchParams.set('timeframe', timeframe);
      }

      const headers: Record<string, string> = { 'Accept': 'application/json' };
      if (config.apiKey && !isTwelveData) {
        headers['Authorization'] = `Bearer ${config.apiKey}`;
      }

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return {
          isConfigured: true,
          success: false,
          candles: [],
          errorMessage: `API responded with HTTP status ${response.status} (${response.statusText}).`
        };
      }

      const data = await response.json();

      // Detect provider-level error messages (e.g. Twelve Data { status: 'error', message: '...' })
      if (data && (data.status === 'error' || (typeof data.code === 'number' && data.code >= 400))) {
        return {
          isConfigured: true,
          success: false,
          candles: [],
          errorMessage: data.message || `Provider returned error code ${data.code}.`
        };
      }

      // Support array, Twelve Data 'values', or nested 'candles' / 'data' arrays
      let rawList: any[] | null = null;
      if (Array.isArray(data)) {
        rawList = data;
      } else if (data && Array.isArray(data.values)) {
        rawList = data.values;
      } else if (data && Array.isArray(data.candles)) {
        rawList = data.candles;
      } else if (data && Array.isArray(data.data)) {
        rawList = data.data;
      }

      if (!rawList) {
        return {
          isConfigured: true,
          success: false,
          candles: [],
          errorMessage: 'API returned an invalid payload format (expected an array of OHLC candle bars).'
        };
      }

      const validCandles: CandleBar[] = [];
      for (const item of rawList) {
        let time = item.time || item.timestamp || item.t || item.datetime || item.date;
        if (typeof time === 'string') {
          // Normalize "2026-10-28 15:59:00" to ISO string in UTC
          const normalized = time.includes('T') ? time : time.replace(' ', 'T') + (time.endsWith('Z') ? '' : 'Z');
          const d = new Date(normalized);
          if (!isNaN(d.getTime())) {
            time = Math.floor(d.getTime() / 1000);
          } else {
            const fallbackDate = new Date(time);
            if (!isNaN(fallbackDate.getTime())) {
              time = Math.floor(fallbackDate.getTime() / 1000);
            }
          }
        } else if (typeof time === 'number' && time > 100000000000) {
          time = Math.floor(time / 1000);
        }

        const candle: CandleBar = {
          time,
          open: parseFloat(item.open ?? item.o),
          high: parseFloat(item.high ?? item.h),
          low: parseFloat(item.low ?? item.l),
          close: parseFloat(item.close ?? item.c),
          volume: item.volume !== undefined || item.v !== undefined ? parseFloat(item.volume ?? item.v) : undefined
        };

        if (this.isValidCandle(candle)) {
          validCandles.push(candle);
        }
      }

      let sanitized = this.sanitizeCandles(validCandles);

      // Timeframe aggregation if provider only returned 1m candles but higher timeframe was requested
      if (sanitized.length > 1 && timeframe !== '1m') {
        const firstStep = sanitized[1].time - sanitized[0].time;
        if (firstStep < 120 && firstStep >= 55) {
          sanitized = this.aggregateCandles(sanitized, timeframe);
        }
      }

      const parsedMeta: MarketApiMeta | undefined = data.meta ? {
        symbol: data.meta.symbol,
        interval: data.meta.interval,
        currency: data.meta.currency,
        exchangeTimezone: data.meta.exchange_timezone,
        exchange: data.meta.exchange,
        type: data.meta.type,
        status: data.status,
        plan: data.meta.plan || (data.meta.exchange ? 'FOREX/CFD' : undefined)
      } : undefined;

      return {
        isConfigured: true,
        success: sanitized.length > 0,
        candles: sanitized,
        meta: parsedMeta,
        errorMessage: sanitized.length === 0 ? 'API returned 0 valid candle bars for requested symbol/timeframe.' : undefined
      };
    } catch (err: any) {
      clearTimeout(timeoutId);
      const isTimeout = err?.name === 'AbortError';
      return {
        isConfigured: true,
        success: false,
        candles: [],
        errorMessage: isTimeout ? 'API connection timed out after 8000ms.' : (err?.message || 'Failed to connect to market-data API.')
      };
    }
  }

  /**
   * Checks candle freshness against current UTC time.
   */
  public checkCandleFreshness(candles: CandleBar[], staleThresholdDays: number = 14): FreshnessInfo {
    if (!candles || candles.length === 0) {
      return { isStale: false };
    }
    const lastBar = candles[candles.length - 1];
    const nowSec = Math.floor(Date.now() / 1000);
    const ageSeconds = Math.max(0, nowSec - lastBar.time);
    const ageDays = Math.floor(ageSeconds / 86400);

    return {
      isStale: ageDays > staleThresholdDays,
      lastBarTime: lastBar.time,
      lastBarUtcString: new Date(lastBar.time * 1000).toUTCString(),
      ageDays
    };
  }

  /**
   * Validates structural invariants of a candle bar.
   */
  public isValidCandle(candle: CandleBar): boolean {
    if (!candle || typeof candle.time !== 'number' || !isFinite(candle.time) || candle.time <= 0) {
      return false;
    }
    const { open, high, low, close, volume } = candle;
    if (!isFinite(open) || !isFinite(high) || !isFinite(low) || !isFinite(close)) {
      return false;
    }
    if (open <= 0 || high <= 0 || low <= 0 || close <= 0) {
      return false;
    }
    if (high < low || high < open || high < close || low > open || low > close) {
      return false;
    }
    if (volume !== undefined && (!isFinite(volume) || volume < 0)) {
      return false;
    }
    return true;
  }

  /**
   * Sanitizes, sorts, and validates an array of candle bars.
   * Duplicate timestamps retain the latest candle.
   */
  public sanitizeCandles(candles: CandleBar[]): CandleBar[] {
    if (!candles || candles.length === 0) {
      return [];
    }

    const validCandles = candles.filter(c => this.isValidCandle(c));
    // Sort strictly ascending by UTC timestamp
    validCandles.sort((a, b) => a.time - b.time);

    // Deduplicate identical timestamps (keep last)
    const deduped: CandleBar[] = [];
    for (let i = 0; i < validCandles.length; i++) {
      const current = validCandles[i];
      if (deduped.length > 0 && deduped[deduped.length - 1].time === current.time) {
        deduped[deduped.length - 1] = current;
      } else {
        deduped.push(current);
      }
    }
    return deduped;
  }

  /**
   * Deterministically aggregates 1-minute base candles into higher timeframes.
   */
  public aggregateCandles(baseCandles: CandleBar[], timeframe: TimeframeId): CandleBar[] {
    const sanitized = this.sanitizeCandles(baseCandles);
    const tfConfig = ChartDataService.TIMEFRAMES.find(t => t.id === timeframe);
    if (!tfConfig || tfConfig.seconds <= 60) {
      return sanitized;
    }

    const bucketSeconds = tfConfig.seconds;
    const bucketMap = new Map<number, CandleBar[]>();

    for (const candle of sanitized) {
      // Floor timestamp to bucket boundary in UTC
      const bucketTime = Math.floor(candle.time / bucketSeconds) * bucketSeconds;
      let bucket = bucketMap.get(bucketTime);
      if (!bucket) {
        bucket = [];
        bucketMap.set(bucketTime, bucket);
      }
      bucket.push(candle);
    }

    const aggregated: CandleBar[] = [];
    const sortedBucketTimes = Array.from(bucketMap.keys()).sort((a, b) => a - b);

    for (const time of sortedBucketTimes) {
      const bucket = bucketMap.get(time)!;
      if (bucket.length === 0) continue;

      const open = bucket[0].open;
      const close = bucket[bucket.length - 1].close;
      let high = bucket[0].high;
      let low = bucket[0].low;
      let sumVolume = 0;
      let hasVolume = false;

      for (const bar of bucket) {
        if (bar.high > high) high = bar.high;
        if (bar.low < low) low = bar.low;
        if (bar.volume !== undefined) {
          sumVolume += bar.volume;
          hasVolume = true;
        }
      }

      aggregated.push({
        time,
        open,
        high,
        low,
        close,
        volume: hasVolume ? Math.round(sumVolume * 100) / 100 : undefined
      });
    }

    return aggregated;
  }

  /**
   * Generates a deterministic, reproducible offline benchmark dataset of 1-minute candles.
   * Labeled strictly as OFFLINE BENCHMARK ARCHIVE.
   */
  public getBenchmark1mCandles(symbol: string, count: number = 300): CandleBar[] {
    const instrument = ChartDataService.INSTRUMENTS.find(i => i.symbol === symbol) 
      || ChartDataService.INSTRUMENTS[0];

    // Seeded base time: Oct 28, 2026 08:00:00 UTC (1793174400)
    const baseTime = 1793174400 - (count * 60);
    const candles: CandleBar[] = [];
    let currentPrice = instrument.basePrice;

    // Deterministic pseudo-random sequence for reproducible chart rendering
    let seed = 123456789;
    const pseudoRandom = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    const volatility = instrument.symbol === 'XAUUSD' ? 0.85 
      : instrument.symbol === 'EURUSD' ? 0.00035 
      : instrument.symbol === 'BTCUSD' ? 35.0 : 15.0;

    for (let i = 0; i < count; i++) {
      const time = baseTime + (i * 60);
      const delta = (pseudoRandom() - 0.49) * volatility * 2;
      const open = currentPrice;
      const close = open + delta;
      const wick1 = pseudoRandom() * volatility;
      const wick2 = pseudoRandom() * volatility;
      const high = Math.max(open, close) + wick1;
      const low = Math.min(open, close) - wick2;
      const volume = Math.floor(pseudoRandom() * 450 + 50);

      const d = instrument.decimals;
      candles.push({
        time,
        open: +open.toFixed(d),
        high: +high.toFixed(d),
        low: +low.toFixed(d),
        close: +close.toFixed(d),
        volume
      });

      currentPrice = close;
    }

    return this.sanitizeCandles(candles);
  }
}
