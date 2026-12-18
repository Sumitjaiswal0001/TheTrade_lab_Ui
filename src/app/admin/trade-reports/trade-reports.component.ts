import { Component, OnInit } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { ConstantData } from '../../utils/constant-data';
import { RequestModel } from '../../utils/interface';
import { LocalService } from '../../utils/local.service';

export interface ReportRow {
  key: string;
  label: string;
  order: number;
  trades: number;
  wins: number;
  losses: number;
  be: number;
  winRate: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | string;
  netPnL: number;
  profitBarPct: number;
  lossBarPct: number;
}

@Component({
  selector: 'app-trade-reports',
  templateUrl: './trade-reports.component.html',
  styleUrls: ['./trade-reports.component.scss']
})
export class TradeReportsComponent implements OnInit {
  private readonly USD_TO_INR_RATE = 85.0;

  public dataLoading: boolean = false;
  public allTrades: any[] = [];
  public filteredTrades: any[] = [];
  public tradingAccounts: any[] = [];

  // Active filters
  public selectedAccountId: number = 0;
  public selectedTimeframe: string = 'ALL'; // 'ALL', 'THIS_MONTH', 'LAST_MONTH', '3M', 'YTD'
  public activeTab: string = 'overview'; // 'overview', 'day_of_week', 'time_of_day', 'month', 'symbol', 'side', 'duration', 'lot_size', 'tags'
  public consolidatedCurrency: 'INR' | 'USD' = 'INR';

  // Overview Tab Stats
  public bestMonth: { name: string; pnl: number } = { name: '--', pnl: 0 };
  public lowestMonth: { name: string; pnl: number } = { name: '--', pnl: 0 };
  public averagePerMonth: { count: number; pnl: number } = { count: 0, pnl: 0 };

  public tradeStats = {
    totalPnL: 0,
    totalTrades: 0,
    wins: 0,
    losses: 0,
    be: 0,
    winRate: 0,
    avgWin: 0,
    avgLoss: 0,
    avgTradePnL: 0,
    largestProfit: 0,
    largestLoss: 0
  };

  public dayStats = {
    tradingDays: 0,
    winningDays: 0,
    losingDays: 0,
    beDays: 0,
    avgDailyPnL: 0,
    largestProfitableDay: 0,
    largestLosingDay: 0
  };

  // Tab Breakdown Rows
  public breakdownRows: ReportRow[] = [];
  public breakdownColumnLabel: string = 'CATEGORY';

  // AI Monthly Report State
  public aiMonthlyLoading: boolean = false;
  public aiMonthlyReport: any = null;
  public aiSelectedYear: number = new Date().getFullYear();
  public aiSelectedMonth: number = new Date().getMonth() + 1;

  constructor(
    private appService: AppService,
    private localService: LocalService,
    private toastr: ToastrService
  ) {}

  ngOnInit(): void {
    this.loadTradingAccounts();
    this.loadTrades();
  }

  public get hasMixedCurrencies(): boolean {
    if (!this.tradingAccounts || this.tradingAccounts.length <= 1) return false;
    const set = new Set(this.tradingAccounts.map(a => this.resolveAccountCurrency(a)));
    return set.size > 1;
  }

  public get activeCurrencyCode(): 'INR' | 'USD' {
    const selectedId = Number(this.selectedAccountId || 0);
    if (selectedId > 0) {
      const acc = this.tradingAccounts.find(a => Number(a.TradingAccountId) === selectedId);
      if (acc) {
        return this.resolveAccountCurrency(acc);
      }
    }

    if (this.tradingAccounts && this.tradingAccounts.length > 0) {
      const set = new Set(this.tradingAccounts.map(a => this.resolveAccountCurrency(a)));
      if (set.size === 1) {
        return set.values().next().value as 'INR' | 'USD';
      }
      return this.consolidatedCurrency;
    }

    return 'USD';
  }

  public get currencySymbol(): string {
    return this.activeCurrencyCode === 'INR' ? '₹' : '$';
  }

  private resolveAccountCurrency(acc: any): 'INR' | 'USD' {
    if (!acc) return 'USD';
    const cur = (acc.Currency || '').toString().trim().toUpperCase();
    const broker = (acc.Broker || '').toString().toLowerCase();
    const provider = (acc.Provider || '').toString().toLowerCase();
    if (cur === 'INR' || broker.includes('india') || provider === 'deltaexchange') {
      return 'INR';
    }
    return 'USD';
  }

  private getTradeCurrency(trade: any): 'INR' | 'USD' {
    const acc = this.tradingAccounts.find(
      a => Number(a.TradingAccountId) === Number(trade?.TradingAccountId)
    );
    if (acc) {
      return this.resolveAccountCurrency(acc);
    }
    const source = (trade?.Source || '').toString().toLowerCase();
    const accountName = (trade?.AccountName || '').toString().toLowerCase();
    if (source === 'deltaexchange' || accountName.includes('india')) {
      return 'INR';
    }
    return 'USD';
  }

  private convertAmountForDisplay(amount: number, trade: any): number {
    const val = Number(amount || 0);
    if (Number(this.selectedAccountId || 0) > 0) {
      return val;
    }
    const tradeCurrency = this.getTradeCurrency(trade);
    const targetCurrency = this.activeCurrencyCode;
    if (tradeCurrency === targetCurrency) {
      return val;
    }
    if (tradeCurrency === 'USD' && targetCurrency === 'INR') {
      return val * this.USD_TO_INR_RATE;
    }
    if (tradeCurrency === 'INR' && targetCurrency === 'USD') {
      return val / this.USD_TO_INR_RATE;
    }
    return val;
  }

  public formatMoney(value: number, showPlus: boolean = true): string {
    const num = Number(value || 0);
    const absFormatted = Math.abs(num).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    if (num < 0) {
      return `-${this.currencySymbol}${absFormatted}`;
    }
    if (num > 0 && showPlus) {
      return `+${this.currencySymbol}${absFormatted}`;
    }
    return `${this.currencySymbol}${absFormatted}`;
  }

  public loadTradingAccounts(): void {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: 0, Status: 1 })).toString()
    };
    this.appService.getTradingAccountList(obj).subscribe({
      next: (res: any) => {
        if (res && res.Message === ConstantData.SuccessMessage) {
          this.tradingAccounts = res.TradingAccountList || [];
          if (this.tradingAccounts.length === 1) {
            this.selectedAccountId = Number(this.tradingAccounts[0].TradingAccountId);
          }
          if (this.allTrades.length > 0) {
            this.applyFiltersAndCalculate();
          }
        }
      },
      error: () => {
        this.toastr.error('Failed to load trading accounts');
      }
    });
  }

  public loadTrades(): void {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({
        TradeId: 0,
        TradingAccountId: 0,
        Status: 0
      })).toString()
    };

    this.dataLoading = true;
    this.appService.getTradeList(obj).subscribe({
      next: (res: any) => {
        if (res && res.Message === ConstantData.SuccessMessage) {
          const list = res.TradeList || [];
          this.allTrades = list.filter(
            (t: any) =>
              t.ClosePrice != null &&
              (t.IsIncomplete == null || t.IsIncomplete === false || t.IsIncomplete === 0)
          );
          this.applyFiltersAndCalculate();
        } else if (res && res.Message) {
          this.toastr.error(res.Message);
        }
        this.dataLoading = false;
      },
      error: () => {
        this.toastr.error('Error loading trade reports');
        this.dataLoading = false;
      }
    });
  }

  public refreshReports(): void {
    this.loadTradingAccounts();
    this.loadTrades();
  }

  public onAccountChange(): void {
    this.applyFiltersAndCalculate();
  }

  public onTimeframeChange(): void {
    this.applyFiltersAndCalculate();
  }

  public onConsolidatedCurrencyChange(): void {
    this.applyFiltersAndCalculate();
  }

  public selectTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'ai_monthly') {
      this.loadAiMonthlyReport();
      return;
    }
    this.generateBreakdownForActiveTab();
  }

  public loadAiMonthlyReport(): void {
    this.aiMonthlyLoading = true;
    this.appService.getAiMonthlyReport(this.aiSelectedYear, this.aiSelectedMonth, this.selectedAccountId).subscribe({
      next: (res: any) => {
        this.aiMonthlyLoading = false;
        this.aiMonthlyReport = res?.Data || res?.data || res;
      },
      error: (err: any) => {
        this.aiMonthlyLoading = false;
        this.toastr.error(err?.error?.Message || 'Failed to load AI Monthly Report');
      }
    });
  }

  private getValidDate(raw: any): Date | null {
    if (!raw) return null;
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d;
  }

  private applyFiltersAndCalculate(): void {
    let trades = [...this.allTrades];

    const accId = Number(this.selectedAccountId || 0);
    if (accId > 0) {
      trades = trades.filter(t => Number(t.TradingAccountId) === accId);
    }

    const now = new Date();
    if (this.selectedTimeframe === 'THIS_MONTH') {
      trades = trades.filter(t => {
        const d = this.getValidDate(t.CloseTime || t.OpenTime);
        return d ? d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() : false;
      });
    } else if (this.selectedTimeframe === 'LAST_MONTH') {
      const prevMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
      const prevYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
      trades = trades.filter(t => {
        const d = this.getValidDate(t.CloseTime || t.OpenTime);
        return d ? d.getFullYear() === prevYear && d.getMonth() === prevMonth : false;
      });
    } else if (this.selectedTimeframe === '3M') {
      const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1);
      trades = trades.filter(t => {
        const d = this.getValidDate(t.CloseTime || t.OpenTime);
        return d ? d >= threeMonthsAgo : false;
      });
    } else if (this.selectedTimeframe === 'YTD') {
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      trades = trades.filter(t => {
        const d = this.getValidDate(t.CloseTime || t.OpenTime);
        return d ? d >= startOfYear : false;
      });
    }

    this.filteredTrades = trades;
    this.calculateOverviewMetrics();
    this.generateBreakdownForActiveTab();
  }

  private calculateOverviewMetrics(): void {
    const trades = this.filteredTrades;
    if (trades.length === 0) {
      this.resetStats();
      return;
    }

    let totalPnL = 0;
    let wins = 0;
    let losses = 0;
    let be = 0;
    let grossWin = 0;
    let grossLoss = 0;
    let largestWin = 0;
    let largestLoss = 0;

    const dayMap = new Map<string, number>();
    const monthMap = new Map<string, number>();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    for (const t of trades) {
      const pnl = this.convertAmountForDisplay(Number(t.NetProfit || 0), t);
      totalPnL += pnl;

      if (pnl > 0) {
        wins++;
        grossWin += pnl;
        if (pnl > largestWin) largestWin = pnl;
      } else if (pnl < 0) {
        losses++;
        grossLoss += Math.abs(pnl);
        if (pnl < largestLoss) largestLoss = pnl;
      } else {
        be++;
      }

      const closeDt = this.getValidDate(t.CloseTime || t.OpenTime);
      if (closeDt) {
        const dayKey = `${closeDt.getFullYear()}-${String(closeDt.getMonth() + 1).padStart(2, '0')}-${String(closeDt.getDate()).padStart(2, '0')}`;
        dayMap.set(dayKey, (dayMap.get(dayKey) || 0) + pnl);

        const monthKey = `${monthNames[closeDt.getMonth()]} ${closeDt.getFullYear()}`;
        monthMap.set(monthKey, (monthMap.get(monthKey) || 0) + pnl);
      }
    }

    const totalT = trades.length;
    const wr = totalT > 0 ? +((wins / totalT) * 100).toFixed(2) : 0;
    const avgWin = wins > 0 ? +(grossWin / wins).toFixed(2) : 0;
    const avgLoss = losses > 0 ? +(-(grossLoss / losses)).toFixed(2) : 0;
    const avgTradePnL = totalT > 0 ? +(totalPnL / totalT).toFixed(2) : 0;

    this.tradeStats = {
      totalPnL: +totalPnL.toFixed(2),
      totalTrades: totalT,
      wins,
      losses,
      be,
      winRate: wr,
      avgWin,
      avgLoss,
      avgTradePnL,
      largestProfit: +largestWin.toFixed(2),
      largestLoss: +largestLoss.toFixed(2)
    };

    // Day Stats
    let winningDays = 0;
    let losingDays = 0;
    let beDays = 0;
    let maxProfitDay = 0;
    let maxLossDay = 0;

    dayMap.forEach((pnl) => {
      if (pnl > 0) {
        winningDays++;
        if (pnl > maxProfitDay) maxProfitDay = pnl;
      } else if (pnl < 0) {
        losingDays++;
        if (pnl < maxLossDay) maxLossDay = pnl;
      } else {
        beDays++;
      }
    });

    const tradingDays = dayMap.size;
    const avgDailyPnL = tradingDays > 0 ? +(totalPnL / tradingDays).toFixed(2) : 0;

    this.dayStats = {
      tradingDays,
      winningDays,
      losingDays,
      beDays,
      avgDailyPnL,
      largestProfitableDay: +maxProfitDay.toFixed(2),
      largestLosingDay: +maxLossDay.toFixed(2)
    };

    // Month Stats
    let bestM: { name: string; pnl: number } | null = null;
    let lowestM: { name: string; pnl: number } | null = null;

    monthMap.forEach((pnl, mName) => {
      const rounded = +pnl.toFixed(2);
      if (!bestM || rounded > bestM.pnl) bestM = { name: mName, pnl: rounded };
      if (!lowestM || rounded < lowestM.pnl) lowestM = { name: mName, pnl: rounded };
    });

    const monthCount = monthMap.size;
    this.bestMonth = bestM ?? { name: '--', pnl: 0 };
    this.lowestMonth = lowestM ?? { name: '--', pnl: 0 };
    this.averagePerMonth = {
      count: monthCount,
      pnl: monthCount > 0 ? +(totalPnL / monthCount).toFixed(2) : 0
    };
  }

  private resetStats(): void {
    this.bestMonth = { name: '--', pnl: 0 };
    this.lowestMonth = { name: '--', pnl: 0 };
    this.averagePerMonth = { count: 0, pnl: 0 };
    this.tradeStats = {
      totalPnL: 0,
      totalTrades: 0,
      wins: 0,
      losses: 0,
      be: 0,
      winRate: 0,
      avgWin: 0,
      avgLoss: 0,
      avgTradePnL: 0,
      largestProfit: 0,
      largestLoss: 0
    };
    this.dayStats = {
      tradingDays: 0,
      winningDays: 0,
      losingDays: 0,
      beDays: 0,
      avgDailyPnL: 0,
      largestProfitableDay: 0,
      largestLosingDay: 0
    };
    this.breakdownRows = [];
  }

  private formatTagLabel(rawTag: string): string {
    if (!rawTag) return 'Untagged';
    const trimmed = rawTag.trim();
    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr) && arr.length > 0) {
          return String(arr[0]).replace(/_/g, ' ');
        }
      } catch {}
    }
    return trimmed.replace(/_/g, ' ');
  }

  private generateBreakdownForActiveTab(): void {
    if (this.activeTab === 'overview') {
      return;
    }

    const trades = this.filteredTrades;
    const groups: { [key: string]: { label: string; order: number; trades: any[] } } = {};

    if (this.activeTab === 'day_of_week') {
      this.breakdownColumnLabel = 'DAY OF WEEK';
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      days.forEach((d, idx) => {
        const sortOrder = idx === 0 ? 7 : idx;
        groups[d] = { label: d, order: sortOrder, trades: [] };
      });

      for (const t of trades) {
        const dt = this.getValidDate(t.CloseTime || t.OpenTime);
        if (!dt) continue;
        const dName = days[dt.getDay()];
        if (groups[dName]) groups[dName].trades.push(t);
      }
    } else if (this.activeTab === 'time_of_day') {
      this.breakdownColumnLabel = 'TIME OF DAY';
      for (let h = 0; h < 24; h++) {
        const hStr = String(h).padStart(2, '0') + ':00';
        groups[hStr] = { label: hStr, order: h, trades: [] };
      }
      for (const t of trades) {
        const dt = this.getValidDate(t.OpenTime || t.CloseTime);
        if (!dt) continue;
        const hStr = String(dt.getHours()).padStart(2, '0') + ':00';
        if (groups[hStr]) groups[hStr].trades.push(t);
      }
    } else if (this.activeTab === 'month') {
      this.breakdownColumnLabel = 'MONTH';
      const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];
      for (const t of trades) {
        const dt = this.getValidDate(t.CloseTime || t.OpenTime);
        if (!dt) continue;
        const mKey = `${monthNames[dt.getMonth()]} ${dt.getFullYear()}`;
        if (!groups[mKey]) {
          groups[mKey] = { label: mKey, order: dt.getFullYear() * 100 + dt.getMonth(), trades: [] };
        }
        groups[mKey].trades.push(t);
      }
    } else if (this.activeTab === 'symbol') {
      this.breakdownColumnLabel = 'SYMBOL';
      for (const t of trades) {
        const sym = (t.Symbol || 'UNKNOWN').toUpperCase();
        if (!groups[sym]) {
          groups[sym] = { label: sym, order: 0, trades: [] };
        }
        groups[sym].trades.push(t);
      }
    } else if (this.activeTab === 'side') {
      this.breakdownColumnLabel = 'SIDE';
      groups['BUY'] = { label: 'BUY (Long)', order: 1, trades: [] };
      groups['SELL'] = { label: 'SELL (Short)', order: 2, trades: [] };
      for (const t of trades) {
        const rawSide = String(t.TradeType ?? '').trim().toUpperCase();
        const side = rawSide === '1' || rawSide === 'BUY' ? 'BUY' : 'SELL';
        if (groups[side]) groups[side].trades.push(t);
      }
    } else if (this.activeTab === 'duration') {
      this.breakdownColumnLabel = 'DURATION';
      const buckets = ['< 5 min', '5 - 15 min', '15 - 60 min', '1 - 4 hours', '> 4 hours'];
      buckets.forEach((b, idx) => {
        groups[b] = { label: b, order: idx, trades: [] };
      });
      for (const t of trades) {
        let diffMin = -1;
        if (t.TradeDurationSeconds != null && !isNaN(Number(t.TradeDurationSeconds))) {
          diffMin = Math.max(0, Number(t.TradeDurationSeconds) / 60);
        } else {
          const openDt = this.getValidDate(t.OpenTime);
          const closeDt = this.getValidDate(t.CloseTime);
          if (openDt && closeDt) {
            diffMin = Math.max(0, (closeDt.getTime() - openDt.getTime()) / 60000);
          }
        }
        if (diffMin < 0) continue;

        let b = '> 4 hours';
        if (diffMin < 5) b = '< 5 min';
        else if (diffMin <= 15) b = '5 - 15 min';
        else if (diffMin <= 60) b = '15 - 60 min';
        else if (diffMin <= 240) b = '1 - 4 hours';
        groups[b].trades.push(t);
      }
    } else if (this.activeTab === 'lot_size') {
      this.breakdownColumnLabel = 'SIZE / LOTS';
      const buckets = ['0.01 - 0.04', '0.05', '0.06 - 0.19', '0.20 - 0.99', '1 - 9', '10 - 49', '50+'];
      buckets.forEach((b, idx) => {
        groups[b] = { label: b, order: idx, trades: [] };
      });
      for (const t of trades) {
        const vol = Math.abs(Number(t.Volume || 0));
        let b = '0.01 - 0.04';
        if (vol >= 50) b = '50+';
        else if (vol >= 10) b = '10 - 49';
        else if (vol >= 1) b = '1 - 9';
        else if (vol >= 0.20) b = '0.20 - 0.99';
        else if (vol > 0.055) b = '0.06 - 0.19';
        else if (Math.abs(vol - 0.05) <= 0.005) b = '0.05';
        groups[b].trades.push(t);
      }
    } else if (this.activeTab === 'tags') {
      this.breakdownColumnLabel = 'SETUP / MISTAKE TAG';
      for (const t of trades) {
        const rawTag = t.SetupStrategy || t.MistakeTags || 'Discretionary';
        const tag = this.formatTagLabel(rawTag);
        if (!groups[tag]) {
          groups[tag] = { label: tag, order: 0, trades: [] };
        }
        groups[tag].trades.push(t);
      }
    }

    let maxGross = 0;
    const rawRows: any[] = [];

    Object.keys(groups).forEach(key => {
      const g = groups[key];
      const gTrades = g.trades;
      if (this.activeTab !== 'day_of_week' && gTrades.length === 0) {
        return;
      }

      let netPnL = 0;
      let grossProfit = 0;
      let grossLoss = 0;
      let wins = 0;
      let losses = 0;
      let be = 0;

      for (const t of gTrades) {
        const p = this.convertAmountForDisplay(Number(t.NetProfit || 0), t);
        netPnL += p;
        if (p > 0) {
          wins++;
          grossProfit += p;
        } else if (p < 0) {
          losses++;
          grossLoss += Math.abs(p);
        } else {
          be++;
        }
      }

      if (grossProfit > maxGross) maxGross = grossProfit;
      if (grossLoss > maxGross) maxGross = grossLoss;

      const totalT = gTrades.length;
      const wr = totalT > 0 ? +((wins / totalT) * 100).toFixed(2) : 0;
      const pf = grossLoss > 0 ? +(grossProfit / grossLoss).toFixed(2) : (grossProfit > 0 ? 99.99 : '-');

      rawRows.push({
        key,
        label: g.label,
        order: g.order,
        trades: totalT,
        wins,
        losses,
        be,
        winRate: wr,
        grossProfit: +grossProfit.toFixed(2),
        grossLoss: +grossLoss.toFixed(2),
        profitFactor: pf,
        netPnL: +netPnL.toFixed(2)
      });
    });

    if (maxGross === 0) maxGross = 1;

    this.breakdownRows = rawRows
      .map(r => ({
        ...r,
        profitBarPct: Math.min(100, Math.round((r.grossProfit / maxGross) * 100)),
        lossBarPct: Math.min(100, Math.round((r.grossLoss / maxGross) * 100))
      }))
      .sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        return b.trades - a.trades || b.netPnL - a.netPnL;
      });
  }
}
