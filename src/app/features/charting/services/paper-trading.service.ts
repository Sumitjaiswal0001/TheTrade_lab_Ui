import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface PaperPosition {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  unrealizedPnL: number;
  rMultiple: number;
  openedAt: Date;
  status: 'OPEN' | 'CLOSED';
  closedAt?: Date;
  closePrice?: number;
  realizedPnL?: number;
  closeReason?: 'MANUAL' | 'TAKE_PROFIT' | 'STOP_LOSS';
}

export interface PaperAccountSummary {
  startingBalance: number;
  currentBalance: number;
  equity: number;
  unrealizedPnL: number;
  realizedPnL: number;
  winCount: number;
  lossCount: number;
  winRate: number;
  openPositionsCount: number;
}

@Injectable({
  providedIn: 'root'
})
export class PaperTradingService {
  private readonly STORAGE_KEY = 'mytradelab_paper_trading_state_v1';

  private startingBalance = 10000;
  private balance = 10000;
  private positions: PaperPosition[] = [];
  private closedPositions: PaperPosition[] = [];

  private summarySubject = new BehaviorSubject<PaperAccountSummary>(this.calculateSummary());
  public summary$: Observable<PaperAccountSummary> = this.summarySubject.asObservable();

  private openPositionsSubject = new BehaviorSubject<PaperPosition[]>([]);
  public openPositions$: Observable<PaperPosition[]> = this.openPositionsSubject.asObservable();

  private closedPositionsSubject = new BehaviorSubject<PaperPosition[]>([]);
  public closedPositions$: Observable<PaperPosition[]> = this.closedPositionsSubject.asObservable();

  constructor() {
    this.loadFromStorage();
  }

  public openPosition(
    symbol: string,
    type: 'BUY' | 'SELL',
    lots: number,
    entryPrice: number,
    stopLoss?: number,
    takeProfit?: number
  ): PaperPosition {
    const id = `PAPER_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const pos: PaperPosition = {
      id,
      symbol: symbol.toUpperCase(),
      type,
      lots: lots > 0 ? lots : 0.1,
      entryPrice: +entryPrice.toFixed(2),
      currentPrice: +entryPrice.toFixed(2),
      stopLoss: stopLoss ? +stopLoss.toFixed(2) : undefined,
      takeProfit: takeProfit ? +takeProfit.toFixed(2) : undefined,
      unrealizedPnL: 0,
      rMultiple: 0,
      openedAt: new Date(),
      status: 'OPEN'
    };

    this.positions.push(pos);
    this.notifyChanges();
    this.saveToStorage();
    return pos;
  }

  public closePosition(id: string, currentPrice?: number, reason: 'MANUAL' | 'TAKE_PROFIT' | 'STOP_LOSS' = 'MANUAL'): void {
    const idx = this.positions.findIndex(p => p.id === id);
    if (idx === -1) return;

    const pos = this.positions[idx];
    const exitPrice = currentPrice !== undefined ? currentPrice : pos.currentPrice;
    const contractSize = pos.symbol.includes('XAU') ? 100 : (pos.symbol.includes('BTC') ? 1 : 100000);

    const priceDiff = pos.type === 'BUY' ? (exitPrice - pos.entryPrice) : (pos.entryPrice - exitPrice);
    const realizedPnL = +(priceDiff * pos.lots * contractSize).toFixed(2);

    pos.status = 'CLOSED';
    pos.closedAt = new Date();
    pos.closePrice = +exitPrice.toFixed(2);
    pos.realizedPnL = realizedPnL;
    pos.closeReason = reason;

    this.balance += realizedPnL;
    this.closedPositions.unshift(pos);
    this.positions.splice(idx, 1);

    this.notifyChanges();
    this.saveToStorage();
  }

  public setBreakEven(id: string): void {
    const pos = this.positions.find(p => p.id === id);
    if (!pos) return;
    pos.stopLoss = pos.entryPrice;
    this.notifyChanges();
    this.saveToStorage();
  }

  public updateLivePrice(symbol: string, currentPrice: number): void {
    if (!currentPrice || currentPrice <= 0) return;
    const sym = symbol.toUpperCase();
    let hasChanges = false;

    for (let i = this.positions.length - 1; i >= 0; i--) {
      const pos = this.positions[i];
      if (pos.symbol === sym) {
        pos.currentPrice = currentPrice;
        const contractSize = pos.symbol.includes('XAU') ? 100 : (pos.symbol.includes('BTC') ? 1 : 100000);
        const priceDiff = pos.type === 'BUY' ? (currentPrice - pos.entryPrice) : (pos.entryPrice - currentPrice);
        pos.unrealizedPnL = +(priceDiff * pos.lots * contractSize).toFixed(2);

        if (pos.stopLoss) {
          const riskDistance = Math.abs(pos.entryPrice - pos.stopLoss);
          pos.rMultiple = riskDistance > 0 ? +(priceDiff / riskDistance).toFixed(2) : 0;
        }

        // Automatic SL hit detection
        if (pos.stopLoss) {
          if (pos.type === 'BUY' && currentPrice <= pos.stopLoss) {
            this.closePosition(pos.id, pos.stopLoss, 'STOP_LOSS');
            hasChanges = true;
            continue;
          } else if (pos.type === 'SELL' && currentPrice >= pos.stopLoss) {
            this.closePosition(pos.id, pos.stopLoss, 'STOP_LOSS');
            hasChanges = true;
            continue;
          }
        }

        // Automatic TP hit detection
        if (pos.takeProfit) {
          if (pos.type === 'BUY' && currentPrice >= pos.takeProfit) {
            this.closePosition(pos.id, pos.takeProfit, 'TAKE_PROFIT');
            hasChanges = true;
            continue;
          } else if (pos.type === 'SELL' && currentPrice <= pos.takeProfit) {
            this.closePosition(pos.id, pos.takeProfit, 'TAKE_PROFIT');
            hasChanges = true;
            continue;
          }
        }

        hasChanges = true;
      }
    }

    if (hasChanges) {
      this.notifyChanges();
    }
  }

  public resetAccount(): void {
    this.balance = this.startingBalance;
    this.positions = [];
    this.closedPositions = [];
    this.notifyChanges();
    this.saveToStorage();
  }

  private calculateSummary(): PaperAccountSummary {
    const unrealized = this.positions.reduce((acc, p) => acc + (p.unrealizedPnL || 0), 0);
    const realized = this.closedPositions.reduce((acc, p) => acc + (p.realizedPnL || 0), 0);
    const wins = this.closedPositions.filter(p => (p.realizedPnL || 0) > 0).length;
    const losses = this.closedPositions.filter(p => (p.realizedPnL || 0) < 0).length;
    const total = this.closedPositions.length;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;

    return {
      startingBalance: this.startingBalance,
      currentBalance: +this.balance.toFixed(2),
      equity: +(this.balance + unrealized).toFixed(2),
      unrealizedPnL: +unrealized.toFixed(2),
      realizedPnL: +realized.toFixed(2),
      winCount: wins,
      lossCount: losses,
      winRate,
      openPositionsCount: this.positions.length
    };
  }

  private notifyChanges(): void {
    this.summarySubject.next(this.calculateSummary());
    this.openPositionsSubject.next([...this.positions]);
    this.closedPositionsSubject.next([...this.closedPositions]);
  }

  private saveToStorage(): void {
    try {
      const state = {
        balance: this.balance,
        positions: this.positions,
        closedPositions: this.closedPositions
      };
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable fallback
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (raw) {
        const state = JSON.parse(raw);
        this.balance = state.balance || 10000;
        this.positions = state.positions || [];
        this.closedPositions = state.closedPositions || [];
        this.notifyChanges();
      }
    } catch {
      // Clean fallback
    }
  }
}
