import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { CandleBar } from '../../../utils/chart-data.service';

export interface SimulatedPosition {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lotSize: number;
  entryPrice: number;
  entryTime: number;
  stopLoss?: number;
  takeProfit?: number;
  currentPrice: number;
  floatingPnL: number;
  unrealizedR?: number;
  commission?: number;
  spreadPoints?: number;
  notes?: string;
  setupType?: string;
  strategy?: string;
}

export interface SimulatedTrade {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lotSize: number;
  entryPrice: number;
  exitPrice: number;
  entryTime: number;
  exitTime: number;
  stopLoss?: number;
  takeProfit?: number;
  grossPnL?: number;
  realizedPnL: number;
  commission?: number;
  spread?: number;
  rMultiple?: number;
  closeReason: 'SL Hit' | 'TP Hit' | 'Manual Close' | 'Partial Close';
  durationSeconds: number;
  notes?: string;
  setupType?: string;
  strategy?: string;
}

export interface BacktestMetrics {
  initialBalance: number;
  balance: number;
  equity: number;
  netPnL: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  maxDrawdownDollar: number;
  peakEquity: number;
  avgRMultiple: number;
}

@Injectable({
  providedIn: 'root'
})
export class BacktestEngineService {
  private initialBalance = 10000;
  private currentBalance = 10000;
  private currentEquity = 10000;
  private peakEquity = 10000;
  private maxDrawdownDollar = 0;
  private maxDrawdownPct = 0;

  private openPositions: SimulatedPosition[] = [];
  private closedTrades: SimulatedTrade[] = [];
  private equityHistory: { time: number; equity: number }[] = [];

  private readonly metricsSubject = new BehaviorSubject<BacktestMetrics>(this.getSnapshotMetrics());
  public readonly metrics$: Observable<BacktestMetrics> = this.metricsSubject.asObservable();

  private readonly openPositionsSubject = new BehaviorSubject<SimulatedPosition[]>([]);
  public readonly openPositions$: Observable<SimulatedPosition[]> = this.openPositionsSubject.asObservable();

  private readonly closedTradesSubject = new BehaviorSubject<SimulatedTrade[]>([]);
  public readonly closedTrades$: Observable<SimulatedTrade[]> = this.closedTradesSubject.asObservable();

  constructor() {
    this.loadPersistedState();
  }

  /**
   * Resets simulation to a clean starting slate.
   * Safety Guardrail: Strictly read-only simulation; zero live broker connection.
   */
  public resetSimulation(startingBalance: number = 10000): void {
    this.initialBalance = startingBalance;
    this.currentBalance = startingBalance;
    this.currentEquity = startingBalance;
    this.peakEquity = startingBalance;
    this.maxDrawdownDollar = 0;
    this.maxDrawdownPct = 0;
    this.openPositions = [];
    this.closedTrades = [];
    this.equityHistory = [];

    this.emitAll();
  }

  /**
   * Enters a virtual market position.
   * Safety Guardrail: Strictly read-only simulation; zero broker order placement.
   */
  public enterPosition(params: {
    symbol: string;
    type: 'BUY' | 'SELL';
    lotSize: number;
    entryPrice: number;
    entryTime: number;
    stopLoss?: number;
    takeProfit?: number;
    commission?: number;
    spreadPoints?: number;
    notes?: string;
    setupType?: string;
    strategy?: string;
  }): SimulatedPosition {
    const id = 'SIM_' + Math.random().toString(36).substring(2, 9).toUpperCase();

    const pos: SimulatedPosition = {
      id,
      symbol: params.symbol,
      type: params.type,
      lotSize: params.lotSize,
      entryPrice: params.entryPrice,
      entryTime: params.entryTime,
      stopLoss: params.stopLoss,
      takeProfit: params.takeProfit,
      currentPrice: params.entryPrice,
      floatingPnL: 0,
      unrealizedR: 0,
      commission: params.commission ?? 5.0 * params.lotSize,
      spreadPoints: params.spreadPoints ?? 0,
      notes: params.notes,
      setupType: params.setupType,
      strategy: params.strategy
    };

    this.openPositions.push(pos);
    this.emitAll();
    return pos;
  }

  /**
   * Updates Stop Loss and Take Profit levels for an existing virtual position.
   */
  public updatePositionSLTP(positionId: string, stopLoss?: number, takeProfit?: number): boolean {
    const pos = this.openPositions.find(p => p.id === positionId);
    if (!pos) return false;
    pos.stopLoss = stopLoss;
    pos.takeProfit = takeProfit;
    pos.unrealizedR = this.computeR(pos.type, pos.entryPrice, pos.currentPrice, pos.stopLoss);
    this.emitAll();
    return true;
  }

  /**
   * Moves Stop Loss of a position to exact entry price (Breakeven).
   */
  public moveSLToBreakeven(positionId: string): boolean {
    const pos = this.openPositions.find(p => p.id === positionId);
    if (!pos) return false;
    pos.stopLoss = pos.entryPrice;
    pos.unrealizedR = this.computeR(pos.type, pos.entryPrice, pos.currentPrice, pos.stopLoss);
    this.emitAll();
    return true;
  }

  /**
   * Partials out a percentage (e.g. 50%) of an active position at current price.
   */
  public partialClosePosition(
    positionId: string,
    fraction: number = 0.5,
    exitPrice: number,
    exitTime: number
  ): SimulatedTrade | null {
    const pos = this.openPositions.find(p => p.id === positionId);
    if (!pos || pos.lotSize <= 0.01) return null;

    const closeLots = Math.max(0.01, Math.round(pos.lotSize * fraction * 100) / 100);
    const remainingLots = Math.max(0, Math.round((pos.lotSize - closeLots) * 100) / 100);

    const tempPos: SimulatedPosition = {
      ...pos,
      lotSize: closeLots
    };

    const closed = this.finalizeTrade(tempPos, exitPrice, exitTime, 'Partial Close');

    if (remainingLots > 0.009) {
      pos.lotSize = remainingLots;
      pos.floatingPnL = this.computePnL(pos.type, pos.entryPrice, exitPrice, remainingLots, pos.symbol);
      pos.unrealizedR = this.computeR(pos.type, pos.entryPrice, exitPrice, pos.stopLoss);
    } else {
      this.openPositions = this.openPositions.filter(p => p.id !== positionId);
    }

    this.emitAll();
    return closed;
  }

  /**
   * Manually closes an open virtual position at current price.
   */
  public closePositionManually(positionId: string, exitPrice: number, exitTime: number): SimulatedTrade | null {
    const idx = this.openPositions.findIndex(p => p.id === positionId);
    if (idx === -1) return null;

    const pos = this.openPositions[idx];
    this.openPositions.splice(idx, 1);

    const closed = this.finalizeTrade(pos, exitPrice, exitTime, 'Manual Close');
    this.emitAll();
    return closed;
  }

  /**
   * Evaluates all open positions against a newly stepped or replayed candle.
   * Checks candle High & Low against SL/TP orders and triggers simulated fills:
   *   - BUY: If candle.low <= StopLoss -> SL exit
   *   - BUY: If candle.high >= TakeProfit -> TP exit
   *   - SELL: If candle.high >= StopLoss -> SL exit
   *   - SELL: If candle.low <= TakeProfit -> TP exit
   */
  public evaluateOnCandle(candle: CandleBar): { closedCount: number; currentEquity: number } {
    if (!candle) return { closedCount: 0, currentEquity: this.currentEquity };

    const remainingPositions: SimulatedPosition[] = [];
    let closedCount = 0;

    for (const pos of this.openPositions) {
      let isClosed = false;
      let exitPrice = 0;
      let reason: 'SL Hit' | 'TP Hit' = 'SL Hit';

      if (pos.type === 'BUY') {
        // Long: Check SL breach (Low <= SL) and TP breach (High >= TP)
        if (pos.stopLoss != null && candle.low <= pos.stopLoss) {
          isClosed = true;
          exitPrice = pos.stopLoss;
          reason = 'SL Hit';
        } else if (pos.takeProfit != null && candle.high >= pos.takeProfit) {
          isClosed = true;
          exitPrice = pos.takeProfit;
          reason = 'TP Hit';
        }
      } else {
        // Short: Check SL breach (High >= SL) and TP breach (Low <= TP)
        if (pos.stopLoss != null && candle.high >= pos.stopLoss) {
          isClosed = true;
          exitPrice = pos.stopLoss;
          reason = 'SL Hit';
        } else if (pos.takeProfit != null && candle.low <= pos.takeProfit) {
          isClosed = true;
          exitPrice = pos.takeProfit;
          reason = 'TP Hit';
        }
      }

      if (isClosed) {
        this.finalizeTrade(pos, exitPrice, candle.time, reason);
        closedCount++;
      } else {
        // Mark to market using candle close
        pos.currentPrice = candle.close;
        pos.floatingPnL = this.computePnL(pos.type, pos.entryPrice, candle.close, pos.lotSize, pos.symbol);
        pos.unrealizedR = this.computeR(pos.type, pos.entryPrice, candle.close, pos.stopLoss);
        remainingPositions.push(pos);
      }
    }

    this.openPositions = remainingPositions;

    // Recalculate floating equity
    const totalFloating = this.openPositions.reduce((acc, p) => acc + p.floatingPnL, 0);
    this.currentEquity = Math.round((this.currentBalance + totalFloating) * 100) / 100;

    // Track peak equity and max drawdown %
    if (this.currentEquity > this.peakEquity) {
      this.peakEquity = this.currentEquity;
    }
    const currentDdDollar = this.peakEquity - this.currentEquity;
    const currentDdPct = this.peakEquity > 0 ? (currentDdDollar / this.peakEquity) * 100 : 0;

    if (currentDdDollar > this.maxDrawdownDollar) {
      this.maxDrawdownDollar = Math.round(currentDdDollar * 100) / 100;
    }
    if (currentDdPct > this.maxDrawdownPct) {
      this.maxDrawdownPct = Math.round(currentDdPct * 100) / 100;
    }

    this.equityHistory.push({ time: candle.time, equity: this.currentEquity });
    this.emitAll();

    return { closedCount, currentEquity: this.currentEquity };
  }

  /**
   * Prunes positions and trades created after a specific timestamp (e.g. on step backward).
   */
  public prunePositionsAfterTime(time: number): void {
    this.openPositions = this.openPositions.filter(p => p.entryTime <= time);
    this.closedTrades = this.closedTrades.filter(t => t.exitTime <= time);
    this.currentBalance = Math.round(
      (this.initialBalance + this.closedTrades.reduce((acc, t) => acc + t.realizedPnL, 0)) * 100
    ) / 100;
    const totalFloating = this.openPositions.reduce((acc, p) => acc + p.floatingPnL, 0);
    this.currentEquity = Math.round((this.currentBalance + totalFloating) * 100) / 100;
    this.emitAll();
  }

  public closeAllPositions(exitPrice: number, exitTime: number): number {
    const count = this.openPositions.length;
    const toClose = [...this.openPositions];
    this.openPositions = [];
    for (const pos of toClose) {
      this.finalizeTrade(pos, exitPrice, exitTime, 'Manual Close');
    }
    this.emitAll();
    return count;
  }

  private finalizeTrade(
    pos: SimulatedPosition,
    exitPrice: number,
    exitTime: number,
    reason: 'SL Hit' | 'TP Hit' | 'Manual Close' | 'Partial Close'
  ): SimulatedTrade {
    const gross = this.computePnL(pos.type, pos.entryPrice, exitPrice, pos.lotSize, pos.symbol);
    const comm = pos.commission ?? (5.0 * pos.lotSize);
    const net = Math.round((gross - comm) * 100) / 100;
    const r = this.computeR(pos.type, pos.entryPrice, exitPrice, pos.stopLoss);
    const duration = Math.max(0, exitTime - pos.entryTime);

    const closed: SimulatedTrade = {
      id: pos.id,
      symbol: pos.symbol,
      type: pos.type,
      lotSize: pos.lotSize,
      entryPrice: pos.entryPrice,
      exitPrice: exitPrice,
      entryTime: pos.entryTime,
      exitTime: exitTime,
      stopLoss: pos.stopLoss,
      takeProfit: pos.takeProfit,
      grossPnL: gross,
      realizedPnL: net,
      commission: comm,
      spread: pos.spreadPoints || 0,
      rMultiple: r,
      closeReason: reason,
      durationSeconds: duration,
      notes: pos.notes,
      setupType: pos.setupType,
      strategy: paramsStrategy(pos.strategy)
    };

    function paramsStrategy(s?: string): string | undefined { return s; }

    this.closedTrades.push(closed);
    this.currentBalance = Math.round((this.currentBalance + net) * 100) / 100;
    return closed;
  }

  public saveReplaySession(metadata: {
    symbol: string;
    timeframe: string;
    provider?: string;
    replayIndex?: number;
    notes?: string;
  }): void {
    try {
      const payload = {
        symbol: metadata.symbol,
        timeframe: metadata.timeframe,
        provider: metadata.provider || 'MT5 Local',
        replayIndex: metadata.replayIndex ?? -1,
        notes: metadata.notes || '',
        initialBalance: this.initialBalance,
        currentBalance: this.currentBalance,
        peakEquity: this.peakEquity,
        openPositions: this.openPositions,
        closedTrades: this.closedTrades,
        savedAt: Date.now()
      };
      localStorage.setItem('mytradelab_replay_session', JSON.stringify(payload));
    } catch (e) {
      console.warn('Failed to persist replay session state:', e);
    }
  }

  public loadReplaySession(): any | null {
    try {
      const raw = localStorage.getItem('mytradelab_replay_session');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.symbol && parsed.timeframe) {
        this.initialBalance = parsed.initialBalance || 10000;
        this.currentBalance = parsed.currentBalance || 10000;
        this.peakEquity = parsed.peakEquity || 10000;
        this.openPositions = Array.isArray(parsed.openPositions) ? parsed.openPositions : [];
        this.closedTrades = Array.isArray(parsed.closedTrades) ? parsed.closedTrades : [];
        const totalFloating = this.openPositions.reduce((acc, p) => acc + (p.floatingPnL || 0), 0);
        this.currentEquity = Math.round((this.currentBalance + totalFloating) * 100) / 100;
        this.emitAll();
        return parsed;
      }
    } catch (e) {
      console.warn('Failed to parse replay session state:', e);
    }
    return null;
  }

  public clearReplaySession(): void {
    try {
      localStorage.removeItem('mytradelab_replay_session');
    } catch {}
  }

  private computePnL(type: 'BUY' | 'SELL', open: number, close: number, lot: number, symbol: string): number {
    // Contract size default: 100 for XAUUSD / Metals, 1 for Crypto, 100000 for standard FX
    const sym = (symbol || '').toUpperCase();
    const multiplier = sym.includes('XAU') ? 100 : (sym.includes('BTC') ? 1 : 100000);
    const delta = type === 'BUY' ? (close - open) : (open - close);
    return Math.round(delta * lot * multiplier * 100) / 100;
  }

  private computeR(type: 'BUY' | 'SELL', open: number, close: number, sl?: number): number | undefined {
    if (sl == null) return undefined;
    if (type === 'BUY') {
      const risk = open - sl;
      if (risk <= 0) return undefined;
      return Math.round(((close - open) / risk) * 100) / 100;
    } else {
      const risk = sl - open;
      if (risk <= 0) return undefined;
      return Math.round(((open - close) / risk) * 100) / 100;
    }
  }

  private getSnapshotMetrics(): BacktestMetrics {
    const total = this.closedTrades.length;
    let wins = 0;
    let losses = 0;
    let grossWins = 0;
    let grossLosses = 0;
    let sumR = 0;
    let countR = 0;

    for (const t of this.closedTrades) {
      if (t.realizedPnL > 0) {
        wins++;
        grossWins += t.realizedPnL;
      } else if (t.realizedPnL < 0) {
        losses++;
        grossLosses += Math.abs(t.realizedPnL);
      }
      if (t.rMultiple !== undefined) {
        sumR += t.rMultiple;
        countR++;
      }
    }

    const wr = total > 0 ? Math.round((wins / total) * 100) : 0;
    const pf = grossLosses > 0 ? Math.round((grossWins / grossLosses) * 100) / 100 : (grossWins > 0 ? 999 : 0);
    const avgR = countR > 0 ? Math.round((sumR / countR) * 100) / 100 : 0;
    const totalFloating = this.openPositions.reduce((acc, p) => acc + p.floatingPnL, 0);
    const net = Math.round((this.currentBalance + totalFloating - this.initialBalance) * 100) / 100;

    return {
      initialBalance: this.initialBalance,
      balance: this.currentBalance,
      equity: this.currentEquity,
      netPnL: net,
      totalTrades: total,
      winningTrades: wins,
      losingTrades: losses,
      winRatePct: wr,
      profitFactor: pf,
      maxDrawdownPct: this.maxDrawdownPct,
      maxDrawdownDollar: this.maxDrawdownDollar,
      peakEquity: this.peakEquity,
      avgRMultiple: avgR
    };
  }

  private emitAll(): void {
    this.openPositionsSubject.next([...this.openPositions]);
    this.closedTradesSubject.next([...this.closedTrades]);
    this.metricsSubject.next(this.getSnapshotMetrics());
    this.savePersistedState();
  }

  private savePersistedState(): void {
    try {
      localStorage.setItem('mytradelab_sim_positions', JSON.stringify(this.openPositions));
      localStorage.setItem('mytradelab_sim_trades', JSON.stringify(this.closedTrades));
      localStorage.setItem('mytradelab_sim_balance', JSON.stringify({
        initialBalance: this.initialBalance,
        currentBalance: this.currentBalance,
        peakEquity: this.peakEquity
      }));
    } catch (e) {}
  }

  private loadPersistedState(): void {
    try {
      const posRaw = localStorage.getItem('mytradelab_sim_positions');
      if (posRaw) {
        const parsed = JSON.parse(posRaw);
        if (Array.isArray(parsed)) {
          this.openPositions = parsed;
        }
      }
      const tradesRaw = localStorage.getItem('mytradelab_sim_trades');
      if (tradesRaw) {
        const parsed = JSON.parse(tradesRaw);
        if (Array.isArray(parsed)) {
          this.closedTrades = parsed;
        }
      }
      const balRaw = localStorage.getItem('mytradelab_sim_balance');
      if (balRaw) {
        const parsed = JSON.parse(balRaw);
        if (parsed && parsed.currentBalance != null) {
          this.initialBalance = parsed.initialBalance || 10000;
          this.currentBalance = parsed.currentBalance;
          this.peakEquity = parsed.peakEquity || this.currentBalance;
        }
      }
      const totalFloating = this.openPositions.reduce((acc, p) => acc + (p.floatingPnL || 0), 0);
      this.currentEquity = Math.round((this.currentBalance + totalFloating) * 100) / 100;
    } catch (e) {}
  }
}
