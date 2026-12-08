import { Injectable } from '@angular/core';
import { Time } from 'lightweight-charts';
import { CandleBar } from '../../../core/services/mt5-stream.service';

export interface IndicatorPoint {
  time: Time;
  value: number;
}

export interface MacdResult {
  macdLine: IndicatorPoint[];
  signalLine: IndicatorPoint[];
  histogram: { time: Time; value: number; color: string }[];
}

export interface VrvpBin {
  price: number;
  volume: number;
  isPOC: boolean;
  isValueArea: boolean;
}

export interface VrvpResult {
  bins: VrvpBin[];
  pocPrice: number;
  pocVolume: number;
  vahPrice: number;
  valPrice: number;
  totalVolume: number;
}

export interface SmcOrderBlock {
  id: string;
  isBullish: boolean;
  high: number;
  low: number;
  meanThreshold: number;
  time: Time;
  mitigated: boolean;
}

export interface SmcLiquiditySweep {
  id: string;
  isBsl: boolean; // true = BSL (high swept), false = SSL (low swept)
  sweptPrice: number;
  extremePrice: number;
  time: Time;
}

export interface SmcStructureBreak {
  type: 'BOS' | 'CHOCH';
  isBullish: boolean;
  price: number;
  time: Time;
}

export interface SmcResult {
  orderBlocks: SmcOrderBlock[];
  liquiditySweeps: SmcLiquiditySweep[];
  structureBreaks: SmcStructureBreak[];
}

export interface IndicatorConfig {
  id: string;
  name: string;
  type: 'EMA' | 'RSI' | 'MACD' | 'VRVP' | 'SMC';
  enabled: boolean;
  period?: number;
  fastPeriod?: number;
  slowPeriod?: number;
  signalPeriod?: number;
  color?: string;
  lineWidth?: number;
}

@Injectable({
  providedIn: 'root'
})
export class IndicatorEngineService {

  constructor() {}

  /**
   * Exponential Moving Average (EMA)
   * Multiplier k = 2 / (N + 1)
   * EMA_t = Close_t * k + EMA_(t-1) * (1 - k)
   */
  public calculateEMA(candles: CandleBar[], period: number): IndicatorPoint[] {
    if (!candles || candles.length < period) return [];

    const k = 2 / (period + 1);
    const results: IndicatorPoint[] = [];

    // Initial SMA seed
    let sum = 0;
    for (let i = 0; i < period; i++) {
      sum += candles[i].close;
    }
    let prevEma = sum / period;
    results.push({ time: candles[period - 1].time as Time, value: +prevEma.toFixed(4) });

    // Exponential smoothing
    for (let i = period; i < candles.length; i++) {
      const currentEma = candles[i].close * k + prevEma * (1 - k);
      results.push({ time: candles[i].time as Time, value: +currentEma.toFixed(4) });
      prevEma = currentEma;
    }

    return results;
  }

  /**
   * Relative Strength Index (RSI - Wilder's Smoothing)
   * Default: 14 period
   * RS = AvgGain / AvgLoss
   * RSI = 100 - (100 / (1 + RS))
   */
  public calculateRSI(candles: CandleBar[], period: number = 14): IndicatorPoint[] {
    if (!candles || candles.length <= period) return [];

    const results: IndicatorPoint[] = [];
    let gains = 0;
    let losses = 0;

    // First period changes
    for (let i = 1; i <= period; i++) {
      const change = candles[i].close - candles[i - 1].close;
      if (change > 0) gains += change;
      else losses += Math.abs(change);
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    let rsi = 100 - (100 / (1 + rs));
    results.push({ time: candles[period].time as Time, value: +rsi.toFixed(2) });

    // Subsequent values via Wilder's Smoothing
    for (let i = period + 1; i < candles.length; i++) {
      const change = candles[i].close - candles[i - 1].close;
      const currentGain = change > 0 ? change : 0;
      const currentLoss = change < 0 ? Math.abs(change) : 0;

      avgGain = (avgGain * (period - 1) + currentGain) / period;
      avgLoss = (avgLoss * (period - 1) + currentLoss) / period;

      rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi = 100 - (100 / (1 + rs));
      results.push({ time: candles[i].time as Time, value: +rsi.toFixed(2) });
    }

    return results;
  }

  /**
   * Moving Average Convergence Divergence (MACD)
   * Fast EMA (12), Slow EMA (26), Signal EMA (9)
   * MACD Line = Fast EMA - Slow EMA
   * Signal Line = EMA(SignalPeriod) of MACD Line
   * Histogram = MACD Line - Signal Line
   */
  public calculateMACD(
    candles: CandleBar[],
    fastPeriod: number = 12,
    slowPeriod: number = 26,
    signalPeriod: number = 9
  ): MacdResult {
    if (!candles || candles.length < slowPeriod + signalPeriod) {
      return { macdLine: [], signalLine: [], histogram: [] };
    }

    const fastEma = this.calculateEMA(candles, fastPeriod);
    const slowEma = this.calculateEMA(candles, slowPeriod);

    // Map timestamps for fast EMA
    const fastMap = new Map<number, number>();
    for (const pt of fastEma) {
      fastMap.set(pt.time as number, pt.value);
    }

    // MACD Line
    const rawMacd: { time: number; close: number }[] = [];
    const macdLine: IndicatorPoint[] = [];

    for (const pt of slowEma) {
      const t = pt.time as number;
      const fVal = fastMap.get(t);
      if (fVal !== undefined) {
        const diff = +(fVal - pt.value).toFixed(4);
        macdLine.push({ time: t as Time, value: diff });
        rawMacd.push({ time: t, close: diff });
      }
    }

    // Signal Line: EMA of MACD Line
    const signalLine = this.calculateEMA(rawMacd as any, signalPeriod);
    const signalMap = new Map<number, number>();
    for (const s of signalLine) {
      signalMap.set(s.time as number, s.value);
    }

    // Histogram: MACD - Signal
    const histogram: { time: Time; value: number; color: string }[] = [];
    for (const m of macdLine) {
      const t = m.time as number;
      const sVal = signalMap.get(t);
      if (sVal !== undefined) {
        const hist = +(m.value - sVal).toFixed(4);
        histogram.push({
          time: t as Time,
          value: hist,
          color: hist >= 0 ? 'rgba(0, 214, 163, 0.7)' : 'rgba(255, 93, 115, 0.7)'
        });
      }
    }

    return { macdLine, signalLine, histogram };
  }

  /**
   * Visible Range Volume Profile (VRVP)
   * Bins price range into 50 discrete levels.
   * Calculates Point of Control (POC) and Value Area High/Low (VAH/VAL at 70% volume).
   */
  public calculateVRVP(candles: CandleBar[], binsCount: number = 50, valueAreaPercent: number = 0.70): VrvpResult | null {
    if (!candles || candles.length === 0) return null;

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let totalVolume = 0;

    for (const c of candles) {
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      totalVolume += (c.volume || 100);
    }

    if (minPrice >= maxPrice || totalVolume <= 0) return null;

    const priceSpan = maxPrice - minPrice;
    const binStep = priceSpan / binsCount;
    const bins: VrvpBin[] = [];

    for (let i = 0; i < binsCount; i++) {
      bins.push({
        price: +(minPrice + (i + 0.5) * binStep).toFixed(2),
        volume: 0,
        isPOC: false,
        isValueArea: false
      });
    }

    // Allocate volume across bins
    for (const c of candles) {
      const vol = c.volume || 100;
      const candleLow = Math.max(minPrice, c.low);
      const candleHigh = Math.min(maxPrice, c.high);

      const startBin = Math.max(0, Math.min(binsCount - 1, Math.floor((candleLow - minPrice) / binStep)));
      const endBin = Math.max(0, Math.min(binsCount - 1, Math.floor((candleHigh - minPrice) / binStep)));
      const count = Math.max(1, endBin - startBin + 1);
      const volPerBin = vol / count;

      for (let b = startBin; b <= endBin; b++) {
        bins[b].volume += volPerBin;
      }
    }

    // Find Point of Control (POC)
    let pocBin = bins[0];
    let pocIndex = 0;
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].volume > pocBin.volume) {
        pocBin = bins[i];
        pocIndex = i;
      }
    }
    pocBin.isPOC = true;

    // Value Area Calculation (70% volume distribution expanding outward from POC)
    const targetValueAreaVolume = totalVolume * valueAreaPercent;
    let accumulatedVolume = pocBin.volume;
    pocBin.isValueArea = true;

    let upperIdx = pocIndex + 1;
    let lowerIdx = pocIndex - 1;

    while (accumulatedVolume < targetValueAreaVolume && (upperIdx < bins.length || lowerIdx >= 0)) {
      const upperVol = upperIdx < bins.length ? bins[upperIdx].volume : -1;
      const lowerVol = lowerIdx >= 0 ? bins[lowerIdx].volume : -1;

      if (upperVol >= lowerVol && upperIdx < bins.length) {
        bins[upperIdx].isValueArea = true;
        accumulatedVolume += upperVol;
        upperIdx++;
      } else if (lowerIdx >= 0) {
        bins[lowerIdx].isValueArea = true;
        accumulatedVolume += lowerVol;
        lowerIdx--;
      } else if (upperIdx < bins.length) {
        bins[upperIdx].isValueArea = true;
        accumulatedVolume += upperVol;
        upperIdx++;
      } else {
        break;
      }
    }

    // Determine VAH and VAL
    let vahPrice = pocBin.price;
    let valPrice = pocBin.price;

    for (let i = bins.length - 1; i >= 0; i--) {
      if (bins[i].isValueArea) {
        vahPrice = bins[i].price;
        break;
      }
    }

    for (let i = 0; i < bins.length; i++) {
      if (bins[i].isValueArea) {
        valPrice = bins[i].price;
        break;
      }
    }

    return {
      bins,
      pocPrice: pocBin.price,
      pocVolume: +pocBin.volume.toFixed(2),
      vahPrice,
      valPrice,
      totalVolume: +totalVolume.toFixed(2)
    };
  }

  /**
   * Smart Money Concepts (SMC):
   * 1. Order Blocks (Bullish & Bearish)
   * 2. Liquidity Sweeps (BSL & SSL)
   * 3. Market Structure Breaks (BOS & CHoCH)
   */
  public calculateSMC(candles: CandleBar[], pivotStrength: number = 4): SmcResult {
    const result: SmcResult = {
      orderBlocks: [],
      liquiditySweeps: [],
      structureBreaks: []
    };

    if (!candles || candles.length < 15) return result;

    const n = candles.length;

    // 1. Detect Swing Highs and Swing Lows
    const swingHighs: { index: number; price: number; time: Time }[] = [];
    const swingLows: { index: number; price: number; time: Time }[] = [];

    for (let i = pivotStrength; i < n - pivotStrength; i++) {
      let isHigh = true;
      let isLow = true;
      for (let j = 1; j <= pivotStrength; j++) {
        if (candles[i].high <= candles[i - j].high || candles[i].high <= candles[i + j].high) {
          isHigh = false;
        }
        if (candles[i].low >= candles[i - j].low || candles[i].low >= candles[i + j].low) {
          isLow = false;
        }
      }
      if (isHigh) {
        swingHighs.push({ index: i, price: candles[i].high, time: candles[i].time as Time });
      }
      if (isLow) {
        swingLows.push({ index: i, price: candles[i].low, time: candles[i].time as Time });
      }
    }

    // 2. Detect Liquidity Sweeps (BSL & SSL)
    // Buy-side Liquidity: Candle breaks above previous swing high with wick, but closes below
    for (let i = pivotStrength * 2; i < n; i++) {
      const c = candles[i];
      // Find latest swing high before i
      const priorHighs = swingHighs.filter(sh => sh.index < i - 1 && sh.index >= i - 40);
      for (const sh of priorHighs) {
        if (c.high > sh.price && c.close < sh.price) {
          result.liquiditySweeps.push({
            id: `SWEEP_BSL_${i}`,
            isBsl: true,
            sweptPrice: sh.price,
            extremePrice: c.high,
            time: c.time as Time
          });
          break;
        }
      }

      // Sell-side Liquidity: Candle breaks below previous swing low with wick, but closes above
      const priorLows = swingLows.filter(sl => sl.index < i - 1 && sl.index >= i - 40);
      for (const sl of priorLows) {
        if (c.low < sl.price && c.close > sl.price) {
          result.liquiditySweeps.push({
            id: `SWEEP_SSL_${i}`,
            isBsl: false,
            sweptPrice: sl.price,
            extremePrice: c.low,
            time: c.time as Time
          });
          break;
        }
      }
    }

    // 3. Detect Order Blocks (+OB & -OB) with Displacement
    // Average Bar Range for baseline volatility
    let sumRange = 0;
    for (let i = 0; i < n; i++) {
      sumRange += (candles[i].high - candles[i].low);
    }
    const avgRange = (sumRange / n) || 1;

    for (let i = 2; i < n; i++) {
      const c = candles[i];
      const prev = candles[i - 1];
      const barRange = c.high - c.low;
      const isDisplacement = barRange > (avgRange * 1.4);

      // Bullish Displacement -> Preceding bearish candle is Bullish Order Block
      if (isDisplacement && c.close > c.open && c.close > prev.high) {
        let obBar = prev;
        // Check if prev is bearish or search back 1-2 bars
        if (prev.close > prev.open && i >= 2) {
          obBar = candles[i - 2];
        }
        const high = Math.max(obBar.high, obBar.open);
        const low = obBar.low;
        const meanThreshold = Math.round(((high + low) / 2) * 100) / 100;

        // Check if mitigated by any subsequent bars
        let mitigated = false;
        for (let k = i + 1; k < n; k++) {
          if (candles[k].low <= low) {
            mitigated = true;
            break;
          }
        }

        result.orderBlocks.push({
          id: `OB_BULL_${i}`,
          isBullish: true,
          high,
          low,
          meanThreshold,
          time: obBar.time as Time,
          mitigated
        });
      }

      // Bearish Displacement -> Preceding bullish candle is Bearish Order Block
      if (isDisplacement && c.close < c.open && c.close < prev.low) {
        let obBar = prev;
        if (prev.close < prev.open && i >= 2) {
          obBar = candles[i - 2];
        }
        const high = obBar.high;
        const low = Math.min(obBar.low, obBar.open);
        const meanThreshold = Math.round(((high + low) / 2) * 100) / 100;

        let mitigated = false;
        for (let k = i + 1; k < n; k++) {
          if (candles[k].high >= high) {
            mitigated = true;
            break;
          }
        }

        result.orderBlocks.push({
          id: `OB_BEAR_${i}`,
          isBullish: false,
          high,
          low,
          meanThreshold,
          time: obBar.time as Time,
          mitigated
        });
      }
    }

    // 4. Detect Market Structure Breaks (BOS / CHoCH)
    let currentTrend = 0; // 1 = Up, -1 = Down
    for (let i = pivotStrength * 2; i < n; i++) {
      const c = candles[i];
      const activeHighs = swingHighs.filter(sh => sh.index < i - 1 && sh.index >= i - 50);
      const activeLows = swingLows.filter(sl => sl.index < i - 1 && sl.index >= i - 50);

      // Bullish Break on Close
      if (activeHighs.length > 0) {
        const lastHigh = activeHighs[activeHighs.length - 1];
        if (c.close > lastHigh.price && candles[i - 1].close <= lastHigh.price) {
          const type = currentTrend === -1 ? 'CHOCH' : 'BOS';
          result.structureBreaks.push({
            type,
            isBullish: true,
            price: lastHigh.price,
            time: c.time as Time
          });
          currentTrend = 1;
        }
      }

      // Bearish Break on Close
      if (activeLows.length > 0) {
        const lastLow = activeLows[activeLows.length - 1];
        if (c.close < lastLow.price && candles[i - 1].close >= lastLow.price) {
          const type = currentTrend === 1 ? 'CHOCH' : 'BOS';
          result.structureBreaks.push({
            type,
            isBullish: false,
            price: lastLow.price,
            time: c.time as Time
          });
          currentTrend = -1;
        }
      }
    }

    // Filter to keep only the most recent relevant items
    result.orderBlocks = result.orderBlocks.slice(-8);
    result.liquiditySweeps = result.liquiditySweeps.slice(-10);
    result.structureBreaks = result.structureBreaks.slice(-8);

    return result;
  }
}
