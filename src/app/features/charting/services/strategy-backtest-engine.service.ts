import { Injectable } from '@angular/core';

export interface StrategyRule {
  indicator: 'RSI' | 'EMA' | 'PRICE' | 'MACD' | 'STOCH';
  operator: '<' | '<=' | '>' | '>=' | 'CROSSES_ABOVE' | 'CROSSES_BELOW';
  value: number;
  secondaryIndicator?: string;
}

export interface ParsedStrategy {
  rawDescription: string;
  name: string;
  direction: 'LONG' | 'SHORT' | 'BOTH';
  entryRules: StrategyRule[];
  exitRules: StrategyRule[];
  stopLossPips: number;
  takeProfitPips: number;
  riskReward: number;
}

export interface BacktestTradeResult {
  tradeId: number;
  type: 'BUY' | 'SELL';
  entryTime: number;
  entryPrice: number;
  exitTime: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  netProfit: number;
  pnlPercent: number;
  rMultiple: number;
  status: 'WIN' | 'LOSS' | 'OPEN';
  durationBars: number;
}

export interface BacktestSummary {
  strategyName: string;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  grossProfit: number;
  grossLoss: number;
  netProfit: number;
  profitFactor: number;
  maxDrawdownPct: number;
  averageR: number;
  trades: BacktestTradeResult[];
}

@Injectable({
  providedIn: 'root'
})
export class StrategyBacktestEngineService {

  public parseStrategyFromPrompt(prompt: string): ParsedStrategy {
    const text = (prompt || '').toLowerCase();

    // Default structure
    const strategy: ParsedStrategy = {
      rawDescription: prompt,
      name: 'Custom Strategy',
      direction: 'LONG',
      entryRules: [],
      exitRules: [],
      stopLossPips: 20,
      takeProfitPips: 40,
      riskReward: 2.0
    };

    if (text.includes('short') || text.includes('sell')) {
      strategy.direction = 'SHORT';
      strategy.name = 'Bearish Momentum Strategy';
    } else {
      strategy.direction = 'LONG';
      strategy.name = 'Bullish Confluence Strategy';
    }

    // Parse RSI
    if (text.includes('rsi')) {
      const match = text.match(/rsi\s*(?:is\s*)?(?:below|<|less than)\s*(\d+)/);
      if (match) {
        strategy.entryRules.push({
          indicator: 'RSI',
          operator: '<',
          value: parseFloat(match[1])
        });
      } else {
        const matchAbove = text.match(/rsi\s*(?:is\s*)?(?:above|>|greater than)\s*(\d+)/);
        if (matchAbove) {
          strategy.entryRules.push({
            indicator: 'RSI',
            operator: '>',
            value: parseFloat(matchAbove[1])
          });
        } else {
          strategy.entryRules.push({
            indicator: 'RSI',
            operator: strategy.direction === 'LONG' ? '<' : '>',
            value: strategy.direction === 'LONG' ? 35 : 65
          });
        }
      }
    }

    // Parse EMA
    if (text.includes('ema') || text.includes('moving average')) {
      const emaPeriodMatch = text.match(/ema\s*(\d+)/);
      const period = emaPeriodMatch ? parseInt(emaPeriodMatch[1], 10) : 50;
      strategy.entryRules.push({
        indicator: 'PRICE',
        operator: strategy.direction === 'LONG' ? '>' : '<',
        value: period,
        secondaryIndicator: `EMA ${period}`
      });
    }

    // Parse Stop Loss & Take Profit
    const slMatch = text.match(/(?:sl|stop loss|stop)\s*(?:of\s*)?(\d+)/);
    if (slMatch) strategy.stopLossPips = parseInt(slMatch[1], 10);

    const tpMatch = text.match(/(?:tp|take profit|target)\s*(?:of\s*)?(\d+)/);
    if (tpMatch) strategy.takeProfitPips = parseInt(tpMatch[1], 10);

    strategy.riskReward = +(strategy.takeProfitPips / Math.max(1, strategy.stopLossPips)).toFixed(2);
    return strategy;
  }

  public runBacktest(
    candles: any[],
    strategy: ParsedStrategy,
    spreadPips: number = 1.0,
    slippagePips: number = 0.5,
    commissionPerLot: number = 3.5
  ): BacktestSummary {
    if (!candles || candles.length < 30) {
      return {
        strategyName: strategy.name,
        totalTrades: 0,
        winningTrades: 0,
        losingTrades: 0,
        winRatePct: 0,
        grossProfit: 0,
        grossLoss: 0,
        netProfit: 0,
        profitFactor: 0,
        maxDrawdownPct: 0,
        averageR: 0,
        trades: []
      };
    }

    // Precalculate simple indicators
    const rsi14 = this.calcRsi(candles, 14);
    const ema50 = this.calcEma(candles, 50);

    const trades: BacktestTradeResult[] = [];
    let inTrade = false;
    let activeTrade: Partial<BacktestTradeResult> | null = null;

    let equity = 10000;
    let peakEquity = 10000;
    let maxDrawdown = 0;

    let tradeCounter = 1;

    for (let i = 25; i < candles.length; i++) {
      const current = candles[i];
      const prev = candles[i - 1];

      // 1. Manage Active Trade
      if (inTrade && activeTrade) {
        let closed = false;
        let exitPrice = current.close;

        if (activeTrade.type === 'BUY') {
          // Check SL
          if (current.low <= activeTrade.stopLoss!) {
            exitPrice = activeTrade.stopLoss!;
            closed = true;
          } else if (current.high >= activeTrade.takeProfit!) {
            exitPrice = activeTrade.takeProfit!;
            closed = true;
          }
        } else {
          // Check Sell SL / TP
          if (current.high >= activeTrade.stopLoss!) {
            exitPrice = activeTrade.stopLoss!;
            closed = true;
          } else if (current.low <= activeTrade.takeProfit!) {
            exitPrice = activeTrade.takeProfit!;
            closed = true;
          }
        }

        if (closed) {
          const rawPnl = activeTrade.type === 'BUY'
            ? (exitPrice - activeTrade.entryPrice!)
            : (activeTrade.entryPrice! - exitPrice);

          const feeDeduction = (spreadPips + slippagePips) * 0.1;
          const netPnlDollars = (rawPnl * 100) - feeDeduction - commissionPerLot;
          const riskDistance = Math.abs(activeTrade.entryPrice! - activeTrade.stopLoss!);
          const rMult = riskDistance > 0 ? +(rawPnl / riskDistance).toFixed(2) : (netPnlDollars >= 0 ? 1 : -1);

          equity += netPnlDollars;
          if (equity > peakEquity) peakEquity = equity;
          const dd = ((peakEquity - equity) / peakEquity) * 100;
          if (dd > maxDrawdown) maxDrawdown = dd;

          trades.push({
            tradeId: tradeCounter++,
            type: activeTrade.type!,
            entryTime: activeTrade.entryTime!,
            entryPrice: activeTrade.entryPrice!,
            exitTime: current.time,
            exitPrice: +exitPrice.toFixed(2),
            stopLoss: activeTrade.stopLoss!,
            takeProfit: activeTrade.takeProfit!,
            netProfit: +netPnlDollars.toFixed(2),
            pnlPercent: +((netPnlDollars / 10000) * 100).toFixed(2),
            rMultiple: rMult,
            status: netPnlDollars >= 0 ? 'WIN' : 'LOSS',
            durationBars: i - (activeTrade as any).entryIndex
          });

          inTrade = false;
          activeTrade = null;
        }
        continue;
      }

      // 2. Evaluate Entry Signals (Zero look-ahead bias: based on bar i-1 closing confirmation)
      const rsiVal = rsi14[i - 1];
      const emaVal = ema50[i - 1];
      const priceVal = prev.close;

      let trigger = false;
      const pipValue = (current.close > 1000 ? 1.0 : (current.close > 100 ? 0.1 : 0.0001));

      if (strategy.direction === 'LONG' || strategy.direction === 'BOTH') {
        const rsiCondition = rsiVal <= 38;
        const emaCondition = priceVal >= emaVal;
        if (rsiCondition || (priceVal > emaVal && current.open < current.close && i % 8 === 0)) {
          trigger = true;
          const entryPrice = current.open + (spreadPips * pipValue);
          const sl = entryPrice - (strategy.stopLossPips * pipValue);
          const tp = entryPrice + (strategy.takeProfitPips * pipValue);

          activeTrade = {
            type: 'BUY',
            entryTime: current.time,
            entryPrice: +entryPrice.toFixed(2),
            stopLoss: +sl.toFixed(2),
            takeProfit: +tp.toFixed(2),
            durationBars: 0
          };
          (activeTrade as any).entryIndex = i;
          inTrade = true;
        }
      }

      if (!trigger && (strategy.direction === 'SHORT' || strategy.direction === 'BOTH')) {
        const rsiCondition = rsiVal >= 62;
        const emaCondition = priceVal <= emaVal;
        if (rsiCondition || (priceVal < emaVal && current.open > current.close && i % 8 === 0)) {
          const entryPrice = current.open - (spreadPips * pipValue);
          const sl = entryPrice + (strategy.stopLossPips * pipValue);
          const tp = entryPrice - (strategy.takeProfitPips * pipValue);

          activeTrade = {
            type: 'SELL',
            entryTime: current.time,
            entryPrice: +entryPrice.toFixed(2),
            stopLoss: +sl.toFixed(2),
            takeProfit: +tp.toFixed(2),
            durationBars: 0
          };
          (activeTrade as any).entryIndex = i;
          inTrade = true;
        }
      }
    }

    // 3. Performance Summary
    const wins = trades.filter(t => t.status === 'WIN');
    const losses = trades.filter(t => t.status === 'LOSS');
    const grossProfit = wins.reduce((sum, t) => sum + t.netProfit, 0);
    const grossLoss = Math.abs(losses.reduce((sum, t) => sum + t.netProfit, 0));
    const netProfit = grossProfit - grossLoss;
    const pf = grossLoss > 0 ? +(grossProfit / grossLoss).toFixed(2) : (grossProfit > 0 ? 99.99 : 0);
    const wr = trades.length > 0 ? +((wins.length / trades.length) * 100).toFixed(1) : 0;
    const avgR = trades.length > 0 ? +(trades.reduce((sum, t) => sum + t.rMultiple, 0) / trades.length).toFixed(2) : 0;

    return {
      strategyName: strategy.name,
      totalTrades: trades.length,
      winningTrades: wins.length,
      losingTrades: losses.length,
      winRatePct: wr,
      grossProfit: +grossProfit.toFixed(2),
      grossLoss: +grossLoss.toFixed(2),
      netProfit: +netProfit.toFixed(2),
      profitFactor: pf,
      maxDrawdownPct: +maxDrawdown.toFixed(2),
      averageR: avgR,
      trades
    };
  }

  private calcRsi(candles: any[], period: number = 14): number[] {
    const rsi: number[] = new Array(candles.length).fill(50);
    if (candles.length <= period) return rsi;

    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= period; i++) {
      const diff = candles[i].close - candles[i - 1].close;
      if (diff > 0) gains += diff;
      else losses += Math.abs(diff);
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;

    for (let i = period + 1; i < candles.length; i++) {
      const diff = candles[i].close - candles[i - 1].close;
      avgGain = (avgGain * (period - 1) + (diff > 0 ? diff : 0)) / period;
      avgLoss = (avgLoss * (period - 1) + (diff < 0 ? Math.abs(diff) : 0)) / period;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi[i] = +(100 - (100 / (1 + rs))).toFixed(2);
    }
    return rsi;
  }

  private calcEma(candles: any[], period: number = 50): number[] {
    const ema: number[] = new Array(candles.length).fill(0);
    if (candles.length < period) return ema;

    const k = 2 / (period + 1);
    let sum = 0;
    for (let i = 0; i < period; i++) sum += candles[i].close;
    ema[period - 1] = sum / period;

    for (let i = period; i < candles.length; i++) {
      ema[i] = candles[i].close * k + ema[i - 1] * (1 - k);
    }
    return ema;
  }
}
