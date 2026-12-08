import { Injectable } from '@angular/core';
import { CandleBar } from '../../../utils/chart-data.service';
import { IndicatorConfig, IndicatorType } from './chart-settings.service';

/**
 * Pure-math indicator calculation engine.
 * All computations are deterministic and stateless — no external API or database access.
 * Supports SMA, EMA, Bollinger Bands on CandleBar close prices.
 */

export interface IndicatorPoint {
  time: number;
  value: number;
}

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

export interface IndicatorSeries {
  id: string;
  type: IndicatorType;
  label: string;
  color: string;
  lineWidth: number;
  data: IndicatorPoint[];
  // Bollinger-specific
  upperData?: IndicatorPoint[];
  lowerData?: IndicatorPoint[];
  upperColor?: string;
  lowerColor?: string;
  fillColor?: string;
}

@Injectable({
  providedIn: 'root'
})
export class IndicatorEngineService {

  constructor() {}

  /**
   * Compute all enabled indicators for the given candle data.
   */
  public computeAll(candles: CandleBar[], configs: IndicatorConfig[]): IndicatorSeries[] {
    if (!candles || candles.length === 0 || !configs) {
      return [];
    }

    const results: IndicatorSeries[] = [];

    for (const config of configs) {
      if (!config.enabled) continue;

      switch (config.type) {
        case 'sma':
          results.push(this.computeSMA(candles, config));
          break;
        case 'ema':
          results.push(this.computeEMA(candles, config));
          break;
        case 'bollinger':
          results.push(this.computeBollinger(candles, config));
          break;
      }
    }

    return results;
  }

  /**
   * Simple Moving Average: SMA(period) = Σ(close[i-period+1..i]) / period
   */
  public computeSMA(candles: CandleBar[], config: IndicatorConfig): IndicatorSeries {
    const data: IndicatorPoint[] = [];
    const period = config.period;
    const closes = candles.map(c => c.close);

    for (let i = period - 1; i < closes.length; i++) {
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) {
        sum += closes[j];
      }
      data.push({
        time: candles[i].time,
        value: +(sum / period).toFixed(5)
      });
    }

    return {
      id: config.id,
      type: config.type,
      label: config.label,
      color: config.color,
      lineWidth: config.lineWidth,
      data
    };
  }

  /**
   * Exponential Moving Average:
   * EMA[0] = SMA(period)
   * EMA[i] = close[i] * k + EMA[i-1] * (1 - k) where k = 2/(period+1)
   */
  public computeEMA(candles: CandleBar[], config: IndicatorConfig): IndicatorSeries {
    const data: IndicatorPoint[] = [];
    const period = config.period;
    const closes = candles.map(c => c.close);
    const k = 2 / (period + 1);

    if (closes.length < period) {
      return { id: config.id, type: config.type, label: config.label, color: config.color, lineWidth: config.lineWidth, data };
    }

    // Seed with SMA of first N periods
    let sum = 0;
    for (let i = 0; i < period; i++) {
      sum += closes[i];
    }
    let ema = sum / period;
    data.push({ time: candles[period - 1].time, value: +ema.toFixed(5) });

    for (let i = period; i < closes.length; i++) {
      ema = closes[i] * k + ema * (1 - k);
      data.push({ time: candles[i].time, value: +ema.toFixed(5) });
    }

    return {
      id: config.id,
      type: config.type,
      label: config.label,
      color: config.color,
      lineWidth: config.lineWidth,
      data
    };
  }

  /**
   * Bollinger Bands:
   * Middle = SMA(period)
   * Upper  = Middle + stdDev * σ
   * Lower  = Middle - stdDev * σ
   * where σ = sqrt(Σ(close - SMA)² / period)
   */
  public computeBollinger(candles: CandleBar[], config: IndicatorConfig): IndicatorSeries {
    const period = config.period;
    const stdDevMult = config.stdDev || 2;
    const closes = candles.map(c => c.close);

    const middleData: IndicatorPoint[] = [];
    const upperData: IndicatorPoint[] = [];
    const lowerData: IndicatorPoint[] = [];

    for (let i = period - 1; i < closes.length; i++) {
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) {
        sum += closes[j];
      }
      const sma = sum / period;

      let variance = 0;
      for (let j = i - period + 1; j <= i; j++) {
        const diff = closes[j] - sma;
        variance += diff * diff;
      }
      const stdDev = Math.sqrt(variance / period);

      const time = candles[i].time;
      middleData.push({ time, value: +sma.toFixed(5) });
      upperData.push({ time, value: +(sma + stdDevMult * stdDev).toFixed(5) });
      lowerData.push({ time, value: +(sma - stdDevMult * stdDev).toFixed(5) });
    }

    return {
      id: config.id,
      type: config.type,
      label: config.label,
      color: config.color,
      lineWidth: config.lineWidth,
      data: middleData,
      upperData,
      lowerData,
      upperColor: config.upperColor || config.color,
      lowerColor: config.lowerColor || config.color,
      fillColor: config.fillColor || 'rgba(59, 130, 246, 0.06)'
    };
  }
}
