import { Injectable } from '@angular/core';
import { Time } from 'lightweight-charts';
import { CandleBar } from '../../../utils/chart-data.service';

export type VolumeClassification = 'REAL' | 'TICK' | 'UNAVAILABLE';

export interface VrvpBin {
  bucketIndex: number;
  priceLow: number;
  priceHigh: number;
  midpoint: number;
  volume: number;
  isPOC: boolean;
  isValueArea: boolean;
  relativePct: number; // Volume relative to max bucket volume (0 - 100%)
}

export interface VrvpResult {
  bins: VrvpBin[];
  pocPrice: number;
  pocVolume: number;
  vahPrice: number;
  valPrice: number;
  totalVolume: number;
  volumeClassification: VolumeClassification;
  bucketsCount: number;
  valueAreaRatio: number;
  highVolumeNodes: number[]; // Price midpoints of local volume peaks
  lowVolumeNodes: number[];  // Price midpoints of volume valleys
}

export interface SessionVolumeProfile {
  sessionName: 'ASIA' | 'LONDON' | 'NEW_YORK' | 'CUSTOM';
  startEpoch: number;
  endEpoch: number;
  pocPrice: number;
  vahPrice: number;
  valPrice: number;
  totalVolume: number;
  candleCount: number;
}

export interface VwapPoint {
  time: Time;
  timestamp: number;
  vwap: number;
  upperBand1?: number; // +1 Standard Deviation
  lowerBand1?: number; // -1 Standard Deviation
  upperBand2?: number; // +2 Standard Deviations
  lowerBand2?: number; // -2 Standard Deviations
}

export interface AggressorTick {
  timestamp: number;
  price: number;
  volume: number;
  side: 'BUY' | 'SELL';
}

export interface VolumeDeltaResult {
  isAvailable: boolean;
  limitationMessage?: string;
  totalBuyVolume?: number;
  totalSellVolume?: number;
  netDelta?: number;
  deltaPoints?: Array<{
    time: Time;
    delta: number;
    cumulativeDelta: number;
  }>;
}

@Injectable({
  providedIn: 'root'
})
export class OrderFlowService {

  constructor() {}

  /**
   * Identifies whether the volume data is genuine Real exchange volume or Tick volume.
   */
  public classifyVolumeType(symbol: string): VolumeClassification {
    const s = (symbol || '').toUpperCase();
    if (s.includes('BTC') || s.includes('ETH') || s.includes('USDT') || s.includes('BINANCE')) {
      return 'REAL'; // Crypto exchange filled contract quantity
    }
    if (s.includes('XAU') || s.includes('EUR') || s.includes('GBP') || s.includes('JPY') || s.includes('USD')) {
      return 'TICK'; // OTC Forex/Metals quote updates count
    }
    return 'TICK';
  }

  /**
   * 1. Visible Range Volume Profile (VRVP)
   * Divides visible price range into discrete horizontal price bins (default 70).
   * Allocates candle volume based on proportional overlap.
   * Calculates Point of Control (POC), Value Area High (VAH), and Value Area Low (VAL).
   * Never manufactures volume; handles zero/missing volume strictly.
   */
  public calculateVRVP(
    candles: CandleBar[],
    bucketsCount: number = 70,
    valueAreaRatio: number = 0.70,
    symbol: string = 'XAUUSD'
  ): VrvpResult | null {
    if (!candles || candles.length === 0) return null;
    const count = Math.max(10, Math.min(200, bucketsCount));

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let totalVolume = 0;

    for (const c of candles) {
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      const v = (c.volume !== undefined && c.volume !== null && !isNaN(c.volume)) ? Math.max(0, c.volume) : 0;
      totalVolume += v;
    }

    if (minPrice >= maxPrice || totalVolume <= 0) {
      return null; // Flat market or zero volume available
    }

    const priceDelta = maxPrice - minPrice;
    const bucketStep = priceDelta / count;
    const bins: VrvpBin[] = [];

    for (let i = 0; i < count; i++) {
      const pLow = minPrice + (i * bucketStep);
      const pHigh = minPrice + ((i + 1) * bucketStep);
      bins.push({
        bucketIndex: i,
        priceLow: +pLow.toFixed(4),
        priceHigh: +pHigh.toFixed(4),
        midpoint: +( (pLow + pHigh) / 2 ).toFixed(4),
        volume: 0,
        isPOC: false,
        isValueArea: false,
        relativePct: 0
      });
    }

    // Allocate candle volume proportionally across intersecting bins
    for (const c of candles) {
      const v = (c.volume !== undefined && c.volume !== null && !isNaN(c.volume)) ? Math.max(0, c.volume) : 0;
      if (v <= 0) continue;

      const cLow = Math.max(minPrice, c.low);
      const cHigh = Math.min(maxPrice, c.high);

      const startIdx = Math.max(0, Math.min(count - 1, Math.floor((cLow - minPrice) / bucketStep)));
      const endIdx = Math.max(0, Math.min(count - 1, Math.floor((cHigh - minPrice) / bucketStep)));
      const bucketsSpanned = Math.max(1, endIdx - startIdx + 1);
      const volumePerBucket = v / bucketsSpanned;

      for (let b = startIdx; b <= endIdx; b++) {
        bins[b].volume += volumePerBucket;
      }
    }

    // Locate Point of Control (POC) — Highest traded volume bin
    let pocBin = bins[0];
    let pocIndex = 0;
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].volume > pocBin.volume) {
        pocBin = bins[i];
        pocIndex = i;
      }
    }
    pocBin.isPOC = true;

    // Calculate relative percentages for visual horizontal bar rendering
    const maxBinVolume = Math.max(1e-9, pocBin.volume);
    for (const b of bins) {
      b.relativePct = +( (b.volume / maxBinVolume) * 100 ).toFixed(1);
    }

    // Calculate Value Area (covering valueAreaRatio e.g. 70% of total volume expanding outward from POC)
    const targetVaVolume = totalVolume * valueAreaRatio;
    let accumulatedVaVolume = pocBin.volume;
    pocBin.isValueArea = true;

    let up = pocIndex + 1;
    let down = pocIndex - 1;

    while (accumulatedVaVolume < targetVaVolume && (up < bins.length || down >= 0)) {
      const upVol = (up < bins.length) ? bins[up].volume : -1;
      const downVol = (down >= 0) ? bins[down].volume : -1;

      if (upVol >= downVol && up < bins.length) {
        bins[up].isValueArea = true;
        accumulatedVaVolume += upVol;
        up++;
      } else if (down >= 0) {
        bins[down].isValueArea = true;
        accumulatedVaVolume += downVol;
        down--;
      } else if (up < bins.length) {
        bins[up].isValueArea = true;
        accumulatedVaVolume += upVol;
        up++;
      } else {
        break;
      }
    }

    // Value Area High (VAH) & Value Area Low (VAL)
    let vahPrice = pocBin.midpoint;
    let valPrice = pocBin.midpoint;

    for (let i = bins.length - 1; i >= 0; i--) {
      if (bins[i].isValueArea) {
        vahPrice = bins[i].priceHigh;
        break;
      }
    }
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].isValueArea) {
        valPrice = bins[i].priceLow;
        break;
      }
    }

    // High Volume Nodes (HVN) and Low Volume Nodes (LVN) detection
    const hvn: number[] = [];
    const lvn: number[] = [];
    for (let i = 1; i < bins.length - 1; i++) {
      if (bins[i].volume > bins[i - 1].volume && bins[i].volume > bins[i + 1].volume && bins[i].volume > (maxBinVolume * 0.4)) {
        hvn.push(bins[i].midpoint);
      } else if (bins[i].volume < bins[i - 1].volume && bins[i].volume < bins[i + 1].volume && bins[i].volume < (maxBinVolume * 0.2)) {
        lvn.push(bins[i].midpoint);
      }
    }

    return {
      bins,
      pocPrice: pocBin.midpoint,
      pocVolume: +pocBin.volume.toFixed(2),
      vahPrice: +vahPrice.toFixed(4),
      valPrice: +valPrice.toFixed(4),
      totalVolume: +totalVolume.toFixed(2),
      volumeClassification: this.classifyVolumeType(symbol),
      bucketsCount: count,
      valueAreaRatio,
      highVolumeNodes: hvn,
      lowVolumeNodes: lvn
    };
  }

  /**
   * 2. Session Volume Profile
   * Calculates institutional session-based volume profiles (Asia, London, New York).
   */
  public calculateSessionVolumeProfile(
    candles: CandleBar[],
    session: 'ASIA' | 'LONDON' | 'NEW_YORK'
  ): SessionVolumeProfile | null {
    if (!candles || candles.length === 0) return null;

    // Filter candles falling into target session UTC hours
    const sessionCandles = candles.filter(c => {
      const d = new Date(c.time * 1000);
      const h = d.getUTCHours();
      if (session === 'ASIA') return h >= 0 && h < 8;
      if (session === 'LONDON') return h >= 7 && h < 16;
      if (session === 'NEW_YORK') return h >= 12 && h < 21;
      return true;
    });

    if (sessionCandles.length === 0) return null;

    const vrvp = this.calculateVRVP(sessionCandles, 40, 0.70);
    if (!vrvp) return null;

    return {
      sessionName: session,
      startEpoch: sessionCandles[0].time,
      endEpoch: sessionCandles[sessionCandles.length - 1].time,
      pocPrice: vrvp.pocPrice,
      vahPrice: vrvp.vahPrice,
      valPrice: vrvp.valPrice,
      totalVolume: vrvp.totalVolume,
      candleCount: sessionCandles.length
    };
  }

  /**
   * 3. Volume-Weighted Average Price (VWAP) with Standard Deviation Bands
   * Formula: VWAP = sum(TypicalPrice * Volume) / sum(Volume)
   * Bands: VWAP +/- k * StandardDeviation(Price, VWAP)
   */
  public calculateVWAP(candles: CandleBar[], anchorEpoch?: number): VwapPoint[] {
    if (!candles || candles.length === 0) return [];

    const results: VwapPoint[] = [];
    let cumVolPrice = 0;
    let cumVol = 0;
    let sumSquaredDiffs = 0;
    let isPastAnchor = !anchorEpoch;

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (!isPastAnchor) {
        if (c.time >= (anchorEpoch || 0)) {
          isPastAnchor = true;
        } else {
          continue;
        }
      }

      const typicalPrice = (c.high + c.low + c.close) / 3;
      const v = (c.volume !== undefined && c.volume !== null && !isNaN(c.volume)) ? Math.max(0, c.volume) : 0;

      cumVolPrice += typicalPrice * v;
      cumVol += v;

      const vwapVal = cumVol > 0 ? (cumVolPrice / cumVol) : typicalPrice;

      // Variance calculation
      const diff = typicalPrice - vwapVal;
      sumSquaredDiffs += diff * diff * v;
      const variance = cumVol > 0 ? (sumSquaredDiffs / cumVol) : 0;
      const stdev = Math.sqrt(Math.max(0, variance));

      results.push({
        time: c.time as Time,
        timestamp: c.time,
        vwap: +vwapVal.toFixed(4),
        upperBand1: +(vwapVal + stdev).toFixed(4),
        lowerBand1: +(vwapVal - stdev).toFixed(4),
        upperBand2: +(vwapVal + (2 * stdev)).toFixed(4),
        lowerBand2: +(vwapVal - (2 * stdev)).toFixed(4)
      });
    }

    return results;
  }

  /**
   * 4. Anchored VWAP
   * Anchors cumulative sums at a user-selected anchor timestamp (e.g. Swing High/Low, Session Open).
   */
  public calculateAnchoredVWAP(candles: CandleBar[], anchorEpoch: number): VwapPoint[] {
    return this.calculateVWAP(candles, anchorEpoch);
  }

  /**
   * 5. Genuine Volume Delta Analysis
   * Strictly adheres to data integrity rules:
   * Returns isAvailable: false with a clear explanation if only OHLCV is provided.
   * Calculates true aggressor delta ONLY when tick-level buy/sell trades are supplied.
   */
  public calculateVolumeDeltaFromTicks(ticks: AggressorTick[]): VolumeDeltaResult {
    if (!ticks || ticks.length === 0) {
      return {
        isAvailable: false,
        limitationMessage: 'No tick-level trade executions provided. Real order flow delta cannot be computed from candles.'
      };
    }

    let buyVol = 0;
    let sellVol = 0;
    let cumDelta = 0;
    const points: Array<{ time: Time; delta: number; cumulativeDelta: number }> = [];

    for (const t of ticks) {
      const v = Math.max(0, t.volume);
      const isBuy = t.side === 'BUY';
      const delta = isBuy ? v : -v;

      if (isBuy) buyVol += v;
      else sellVol += v;
      cumDelta += delta;

      points.push({
        time: t.timestamp as Time,
        delta: +delta.toFixed(2),
        cumulativeDelta: +cumDelta.toFixed(2)
      });
    }

    return {
      isAvailable: true,
      totalBuyVolume: +buyVol.toFixed(2),
      totalSellVolume: +sellVol.toFixed(2),
      netDelta: +(buyVol - sellVol).toFixed(2),
      deltaPoints: points
    };
  }

  /**
   * Explains that plain OHLCV does not contain genuine volume delta.
   */
  public getOhlcvDeltaLimitation(): VolumeDeltaResult {
    return {
      isAvailable: false,
      limitationMessage: 'Authentic Volume Delta requires tick-level bid/ask trade prints. Standard OHLCV does not expose aggressor-side executions.'
    };
  }
}
