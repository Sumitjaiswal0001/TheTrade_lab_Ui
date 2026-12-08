import { Injectable } from '@angular/core';

export interface SmcLevel {
  type: 'BOS' | 'CHOCH' | 'FVG' | 'ORDER_BLOCK' | 'EQH' | 'EQL' | 'EQUILIBRIUM';
  direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  price: number;
  secondaryPrice?: number;
  time: number;
  endTime?: number;
  label: string;
  description: string;
}

export interface SmcDetectionResult {
  levels: SmcLevel[];
  equilibriumPrice: number;
  rangeHigh: number;
  rangeLow: number;
  currentZone: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM';
}

@Injectable({
  providedIn: 'root'
})
export class SmcDetectorService {

  public detectSmcStructure(candles: any[]): SmcDetectionResult {
    if (!candles || candles.length < 15) {
      return {
        levels: [],
        equilibriumPrice: 0,
        rangeHigh: 0,
        rangeLow: 0,
        currentZone: 'EQUILIBRIUM'
      };
    }

    const levels: SmcLevel[] = [];
    const len = candles.length;

    // 1. Calculate Range High, Low & 50% Equilibrium Zone
    let rangeHigh = -Infinity;
    let rangeLow = Infinity;
    for (let i = Math.max(0, len - 50); i < len; i++) {
      if (candles[i].high > rangeHigh) rangeHigh = candles[i].high;
      if (candles[i].low < rangeLow) rangeLow = candles[i].low;
    }

    const equilibriumPrice = +((rangeHigh + rangeLow) / 2).toFixed(2);
    const lastClose = candles[len - 1].close;
    const currentZone: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM' =
      lastClose > equilibriumPrice ? 'PREMIUM' : (lastClose < equilibriumPrice ? 'DISCOUNT' : 'EQUILIBRIUM');

    levels.push({
      type: 'EQUILIBRIUM',
      direction: 'NEUTRAL',
      price: equilibriumPrice,
      time: candles[Math.max(0, len - 50)].time,
      endTime: candles[len - 1].time,
      label: `Equilibrium 50% (${equilibriumPrice})`,
      description: '50% Fibonacci Equilibrium dividing Premium (expensive) vs Discount (cheap) zones.'
    });

    // 2. Detect 3-Bar Fair Value Gaps (FVG)
    for (let i = 2; i < len; i++) {
      const c1 = candles[i - 2];
      const c2 = candles[i - 1];
      const c3 = candles[i];

      // Bullish FVG: Candle 1 High < Candle 3 Low (gap left by candle 2 impulse)
      if (c3.low > c1.high) {
        const gapSize = c3.low - c1.high;
        if (gapSize > (c2.close * 0.0005)) {
          levels.push({
            type: 'FVG',
            direction: 'BULLISH',
            price: +c1.high.toFixed(2),
            secondaryPrice: +c3.low.toFixed(2),
            time: c1.time,
            endTime: c3.time,
            label: `Bullish FVG [${c1.high.toFixed(2)} - ${c3.low.toFixed(2)}]`,
            description: 'Bullish Fair Value Gap: Price imbalance created during strong upward expansion.'
          });
        }
      }

      // Bearish FVG: Candle 1 Low > Candle 3 High
      if (c1.low > c3.high) {
        const gapSize = c1.low - c3.high;
        if (gapSize > (c2.close * 0.0005)) {
          levels.push({
            type: 'FVG',
            direction: 'BEARISH',
            price: +c3.high.toFixed(2),
            secondaryPrice: +c1.low.toFixed(2),
            time: c1.time,
            endTime: c3.time,
            label: `Bearish FVG [${c3.high.toFixed(2)} - ${c1.low.toFixed(2)}]`,
            description: 'Bearish Fair Value Gap: Price imbalance created during strong downward displacement.'
          });
        }
      }
    }

    // 3. Detect Swing Highs and Swing Lows for BOS / CHOCH & Liquidity Pools
    const swingHighs: { index: number; price: number; time: number }[] = [];
    const swingLows: { index: number; price: number; time: number }[] = [];

    for (let i = 3; i < len - 3; i++) {
      const h = candles[i].high;
      const l = candles[i].low;

      if (h > candles[i - 1].high && h > candles[i - 2].high && h > candles[i + 1].high && h > candles[i + 2].high) {
        swingHighs.push({ index: i, price: h, time: candles[i].time });
      }

      if (l < candles[i - 1].low && l < candles[i - 2].low && l < candles[i + 1].low && l < candles[i + 2].low) {
        swingLows.push({ index: i, price: l, time: candles[i].time });
      }
    }

    // Equal Highs (EQH) & Equal Lows (EQL) Liquidity Pools
    for (let i = 0; i < swingHighs.length - 1; i++) {
      for (let j = i + 1; j < swingHighs.length; j++) {
        const diff = Math.abs(swingHighs[i].price - swingHighs[j].price);
        if (diff <= (swingHighs[i].price * 0.001)) { // within 0.1%
          levels.push({
            type: 'EQH',
            direction: 'BEARISH',
            price: +swingHighs[j].price.toFixed(2),
            time: swingHighs[i].time,
            endTime: swingHighs[j].time,
            label: `EQH Liquidity Pool (${swingHighs[j].price.toFixed(2)})`,
            description: 'Equal Highs (EQH): Buy-Side Liquidity pool resting above double tops.'
          });
          break;
        }
      }
    }

    for (let i = 0; i < swingLows.length - 1; i++) {
      for (let j = i + 1; j < swingLows.length; j++) {
        const diff = Math.abs(swingLows[i].price - swingLows[j].price);
        if (diff <= (swingLows[i].price * 0.001)) {
          levels.push({
            type: 'EQL',
            direction: 'BULLISH',
            price: +swingLows[j].price.toFixed(2),
            time: swingLows[i].time,
            endTime: swingLows[j].time,
            label: `EQL Liquidity Pool (${swingLows[j].price.toFixed(2)})`,
            description: 'Equal Lows (EQL): Sell-Side Liquidity pool resting below double bottoms.'
          });
          break;
        }
      }
    }

    // 4. Break of Structure (BOS) & Change of Character (CHOCH)
    if (swingHighs.length >= 2) {
      const lastHigh = swingHighs[swingHighs.length - 1];
      const prevHigh = swingHighs[swingHighs.length - 2];
      if (lastHigh.price > prevHigh.price) {
        levels.push({
          type: 'BOS',
          direction: 'BULLISH',
          price: +prevHigh.price.toFixed(2),
          time: prevHigh.time,
          endTime: lastHigh.time,
          label: `BOS Bullish (${prevHigh.price.toFixed(2)})`,
          description: 'Break of Structure: Upward continuation break exceeding previous swing high.'
        });
      }
    }

    if (swingLows.length >= 2) {
      const lastLow = swingLows[swingLows.length - 1];
      const prevLow = swingLows[swingLows.length - 2];
      if (lastLow.price < prevLow.price) {
        levels.push({
          type: 'BOS',
          direction: 'BEARISH',
          price: +prevLow.price.toFixed(2),
          time: prevLow.time,
          endTime: lastLow.time,
          label: `BOS Bearish (${prevLow.price.toFixed(2)})`,
          description: 'Break of Structure: Downward continuation break breaching previous swing low.'
        });
      }
    }

    // Order Blocks: Last opposite candle prior to impulsive displacement
    if (swingLows.length > 0) {
      const lowestSwing = swingLows[swingLows.length - 1];
      levels.push({
        type: 'ORDER_BLOCK',
        direction: 'BULLISH',
        price: +lowestSwing.price.toFixed(2),
        time: lowestSwing.time,
        label: `Bullish Order Block (${lowestSwing.price.toFixed(2)})`,
        description: 'Institutional Demand Zone: Accumulation origin before upward impulse.'
      });
    }

    if (swingHighs.length > 0) {
      const highestSwing = swingHighs[swingHighs.length - 1];
      levels.push({
        type: 'ORDER_BLOCK',
        direction: 'BEARISH',
        price: +highestSwing.price.toFixed(2),
        time: highestSwing.time,
        label: `Bearish Order Block (${highestSwing.price.toFixed(2)})`,
        description: 'Institutional Supply Zone: Distribution origin before downward impulse.'
      });
    }

    return {
      levels,
      equilibriumPrice,
      rangeHigh,
      rangeLow,
      currentZone
    };
  }
}
