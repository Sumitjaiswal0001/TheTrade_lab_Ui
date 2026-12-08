import { Component, OnInit, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { RequestModel } from '../../utils/interface';

interface TickerItem {
  symbol: string;
  name: string;
  price: string;
  change: string;
  isPositive: boolean;
  high: string;
  low: string;
}

interface AccountCompliance {
  id: number;
  name: string;
  broker: string;
  accountNumber: string;
  server: string;
  balance: number;
  equity: number;
  dailyLossPercent: number;
  maxDailyPercent: number;
  overallDrawdownPercent: number;
  maxOverallPercent: number;
  status: 'SAFE' | 'WARNING' | 'BREACHED';
}

export interface AccountOption {
  id: number;
  name: string;
  broker: string;
  accountNumber: string;
  provider: string;
  server: string;
  currency?: string;
  initialBalance: number;
  balance: number;
  equity: number;
  metaApiAccountId?: string;
}

interface RecentTrade {
  id: number;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  entryPrice: number;
  closePrice: number;
  pnl: number;
  rMultiple: number;
  session: string;
  emotion: string;
  time: string;
  date?: string;
  accountName?: string;
}

@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css']
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  private autoRefreshTimer: any = null;
  private livePositionTimer: any = null;
  dataLoading: boolean = false;
  isSyncing: boolean = false;

  // Live Market Tickers (Midnight Quant terminal strip)
  marketTickers: TickerItem[] = [
    { symbol: 'XAUUSD', name: 'Gold Spot', price: '2,735.40', change: '+0.84%', isPositive: true, high: '2,741.20', low: '2,718.50' },
    { symbol: 'BTCUSD', name: 'Bitcoin', price: '68,450.00', change: '+2.15%', isPositive: true, high: '69,100.00', low: '66,800.00' },
    { symbol: 'ETHUSD', name: 'Ethereum', price: '2,540.20', change: '-0.42%', isPositive: false, high: '2,580.00', low: '2,510.10' },
    { symbol: 'EURUSD', name: 'Euro / US Dollar', price: '1.0825', change: '+0.12%', isPositive: true, high: '1.0840', low: '1.0810' },
    { symbol: 'DXY', name: 'US Dollar Index', price: '104.22', change: '-0.18%', isPositive: false, high: '104.55', low: '104.10' }
  ];

  // Core Performance KPI Metrics - Strictly zero initialized (NO dummy data)
  totalNetPnL: number = 0;
  totalPnLPercent: number = 0;
  winRate: number = 0;
  totalTrades: number = 0;
  winCount: number = 0;
  lossCount: number = 0;
  profitFactor: number = 0;
  avgRMultiple: number = 0;
  currentDailyDrawdown: number = 0;
  maxDailyDrawdownLimit: number = 5.00;
  maxHistoricalDrawdown: number = 0;
  startingCapital: number = 0;
  avgWinR: number = 0;
  avgLossR: number = 0;
  highWaterMark: number = 0;

  // Account filtering and multi-account selection
  selectedAccountId: number = 0;
  selectedAccount: AccountOption | null = null;
  accountOptions: AccountOption[] = [];
  activePositions: any[] = [];
  activeOrders: any[] = [];
  activePositionsLoading: boolean = false;
  activeOrdersLoading: boolean = false;
  isCloudSyncing: boolean = false;

  // Realized vs Floating Metrics
  totalFloatingPnL: number = 0;
  grossProfit: number = 0;
  grossLoss: number = 0;
  expectancy: number = 0;
  consecutiveWins: number = 0;
  consecutiveLosses: number = 0;
  longWinRate: number = 0;
  shortWinRate: number = 0;

  // Prop Firm Risk Compliance Cards - Real accounts only (NO mock data)
  monitoredAccounts: AccountCompliance[] = [];

  // Recent Logged Trades - Real trades only (NO mock data)
  recentTrades: RecentTrade[] = [];

  // AI Coaching Observations
  aiInsights: any[] = [];

  // Equity Curve Data
  equityCurvePoints: any[] = [];
  equityCurvePolyline: string = '';
  equityCurvePolygon: string = '';

  // Upgraded Platform Metrics & Analytics
  dailyWinRate: number = 0;
  bestTrade: number = 0;
  worstTrade: number = 0;
  avgWin: number = 0;
  avgLoss: number = 0;
  currentStreak: string = '0';
  calendarDays: any[] = [];
  modelPerformanceList: any[] = [];
  accountSummaryData: any = null;
  tradeBreakdownData: any = null;

  // Account Inline Name Editing
  isEditingAccountName: boolean = false;
  editableAccountName: string = '';

  // Date range filters
  dashboardStartDate: string = '';
  dashboardEndDate: string = '';
  selectedPeriod: string = 'ALL';
  consistencyScore: number = 0;

  // Daily Automated Performance Report & Strategy Intelligence
  latestDailyReport: any = null;
  dailyReportsHistory: any[] = [];
  dailyReportLoading: boolean = false;
  generatingDailyReport: boolean = false;

  // Live Delta Exchange Positions & Real-Time Position Guardian
  liveDeltaPositions: any[] = [];
  livePositionsLoading: boolean = false;
  liveGuardianSummary: any = null;
  liveLastSyncText: string = '--';
  aiGuardianAudit: any = null;
  aiGuardianLoading: boolean = false;
  aiGuardianSymbol: string | null = null;

  constructor(
    private appService: AppService,
    private localService: LocalService,
    private toastr: ToastrService,
    private http: HttpClient,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.buildMonthlyCalendar();
    this.loadRealDashboardData();
    this.loadDailyReports();
    this.loadLiveDeltaPositions(true);
    // Auto-refresh dashboard metrics every 45 seconds silently in background
    this.autoRefreshTimer = setInterval(() => {
      this.loadRealDashboardData();
    }, 45000);
    // Poll live Delta positions + Guardian risk state every 12 seconds
    this.livePositionTimer = setInterval(() => {
      this.loadLiveDeltaPositions(false);
    }, 12000);
  }

  loadDailyReports(): void {
    this.dailyReportLoading = true;
    this.appService.getDailyReportsHistory(5).subscribe({
      next: (res: any) => {
        this.dailyReportLoading = false;
        if (Array.isArray(res) && res.length > 0) {
          this.dailyReportsHistory = res;
          this.latestDailyReport = res[0];
        }
      },
      error: () => {
        this.dailyReportLoading = false;
      }
    });
  }

  generateDailyReportNow(): void {
    this.generatingDailyReport = true;
    this.appService.generateDailyReport({ tradingAccountId: this.selectedAccountId || null }).subscribe({
      next: (res: any) => {
        this.generatingDailyReport = false;
        this.toastr.success('Daily performance audit generated successfully!', 'Report Generated');
        this.latestDailyReport = res;
        this.loadDailyReports();
      },
      error: (err: any) => {
        this.generatingDailyReport = false;
        const msg = err?.error?.Message || err?.message || 'Could not generate report';
        this.toastr.error(msg, 'Report Error');
      }
    });
  }

  ngOnDestroy(): void {
    if (this.autoRefreshTimer) {
      clearInterval(this.autoRefreshTimer);
      this.autoRefreshTimer = null;
    }
    if (this.livePositionTimer) {
      clearInterval(this.livePositionTimer);
      this.livePositionTimer = null;
    }
  }

  private buildRequest(data: any = {}): RequestModel {
    return {
      request: this.localService.encrypt(JSON.stringify(data)).toString()
    };
  }

  setPeriodFilter(periodKey: string): void {
    this.selectedPeriod = periodKey;
    const now = new Date();

    if (periodKey === 'TODAY') {
      const todayStr = now.toISOString().split('T')[0];
      this.dashboardStartDate = todayStr + 'T00:00:00';
      this.dashboardEndDate = todayStr + 'T23:59:59';
    } else if (periodKey === 'YESTERDAY') {
      const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const yestStr = yest.toISOString().split('T')[0];
      this.dashboardStartDate = yestStr + 'T00:00:00';
      this.dashboardEndDate = yestStr + 'T23:59:59';
    } else if (periodKey === 'THIS_WEEK') {
      const d = new Date(now);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(d.setDate(diff));
      this.dashboardStartDate = monday.toISOString().split('T')[0] + 'T00:00:00';
      this.dashboardEndDate = now.toISOString().split('T')[0] + 'T23:59:59';
    } else if (periodKey === 'LAST_WEEK') {
      const d = new Date(now);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1) - 7;
      const monday = new Date(d.setDate(diff));
      const sunday = new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000);
      this.dashboardStartDate = monday.toISOString().split('T')[0] + 'T00:00:00';
      this.dashboardEndDate = sunday.toISOString().split('T')[0] + 'T23:59:59';
    } else if (periodKey === 'THIS_MONTH') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      this.dashboardStartDate = firstDay.toISOString().split('T')[0] + 'T00:00:00';
      this.dashboardEndDate = now.toISOString().split('T')[0] + 'T23:59:59';
    } else if (periodKey === 'LAST_MONTH') {
      const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
      this.dashboardStartDate = firstDay.toISOString().split('T')[0] + 'T00:00:00';
      this.dashboardEndDate = lastDay.toISOString().split('T')[0] + 'T23:59:59';
    } else if (periodKey === '3M') {
      const past = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      this.dashboardStartDate = past.toISOString().split('T')[0] + 'T00:00:00';
      this.dashboardEndDate = now.toISOString().split('T')[0] + 'T23:59:59';
    } else if (periodKey === '6M') {
      const past = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
      this.dashboardStartDate = past.toISOString().split('T')[0] + 'T00:00:00';
      this.dashboardEndDate = now.toISOString().split('T')[0] + 'T23:59:59';
    } else if (periodKey === 'YTD') {
      const jan1 = new Date(now.getFullYear(), 0, 1);
      this.dashboardStartDate = jan1.toISOString().split('T')[0] + 'T00:00:00';
      this.dashboardEndDate = now.toISOString().split('T')[0] + 'T23:59:59';
    } else if (periodKey === 'ALL') {
      this.dashboardStartDate = '';
      this.dashboardEndDate = '';
    }
    this.loadRealDashboardData();
  }

  applyCustomDateFilter(): void {
    this.selectedPeriod = 'CUSTOM';
    this.loadRealDashboardData();
  }

  calculateConsistencyScore(): number {
    if (this.totalTrades === 0) return 0;
    let score = 0;
    if (this.winRate >= 50 && this.winRate <= 75) score += 30;
    else if (this.winRate > 40) score += 20;
    else if (this.winRate > 30) score += 10;

    if (this.profitFactor >= 2.0) score += 35;
    else if (this.profitFactor >= 1.5) score += 28;
    else if (this.profitFactor >= 1.2) score += 20;
    else if (this.profitFactor >= 1.0) score += 10;

    if (this.maxHistoricalDrawdown < 3.0) score += 35;
    else if (this.maxHistoricalDrawdown < 5.0) score += 25;
    else if (this.maxHistoricalDrawdown < 8.0) score += 15;
    else if (this.maxHistoricalDrawdown < 10.0) score += 5;

    return Math.min(100, Math.max(0, score));
  }

  loadRealDashboardData(): void {
    this.dataLoading = true;

    const filterObj: any = {
      TradingAccountId: this.selectedAccountId || 0,
      TimezoneOffsetMinutes: new Date().getTimezoneOffset()
    };
    if (this.dashboardStartDate) {
      filterObj.StartDate = this.dashboardStartDate;
    }
    if (this.dashboardEndDate) {
      filterObj.EndDate = this.dashboardEndDate;
    }

    // 1. Fetch real analytics from backend
    this.appService.getAnalyticsDashboard(this.buildRequest(filterObj)).subscribe({
      next: (res: any) => {
        this.dataLoading = false;
        if (res && res.Metrics) {
          const m = res.Metrics;
          this.totalNetPnL = m.NetProfit || 0;
          this.winRate = m.WinRate || 0;
          this.totalTrades = m.TotalTrades || 0;
          this.winCount = m.WinningTrades || 0;
          this.lossCount = m.LosingTrades || 0;
          this.profitFactor = m.ProfitFactor || 0;
          this.avgRMultiple = m.AverageRMultiple || 0;
          this.expectancy = m.Expectancy || 0;
          this.maxHistoricalDrawdown = m.MaxDrawdownPercent || 0;
          this.startingCapital = this.selectedAccount && this.selectedAccount.initialBalance > 0
            ? this.selectedAccount.initialBalance
            : (m.StartingBalance > 0 ? m.StartingBalance : 5000);
          this.highWaterMark = m.HighWaterMark || this.startingCapital;
          this.avgWinR = m.AverageWinR || 0;
          this.avgLossR = m.AverageLossR || 0;
          this.dailyWinRate = m.DailyWinRate || 0;
          this.bestTrade = m.BestTrade || 0;
          this.worstTrade = m.WorstTrade || 0;
          this.avgWin = m.AverageWin || 0;
          this.avgLoss = m.AverageLoss || 0;
          const curStreakVal = Number(m.CurrentStreak || 0);
          this.currentStreak = curStreakVal > 0 ? `+${curStreakVal} W` : (curStreakVal < 0 ? `${curStreakVal} L` : '0');
          this.calendarDays = res.CalendarDays || [];
          this.modelPerformanceList = res.ModelPerformance || [];
          this.accountSummaryData = res.AccountSummary || null;
          this.tradeBreakdownData = res.TradeBreakdown || null;
          this.consistencyScore = this.calculateConsistencyScore();
          if (!this.hasUserSelectedCalendarMonth) {
            this.syncCalendarMonthToData();
          }
          this.buildMonthlyCalendar();

          if (this.startingCapital > 0) {
            this.totalPnLPercent = Math.round((this.totalNetPnL / this.startingCapital) * 10000) / 100;
          }

          if (res.EquityCurve && res.EquityCurve.length > 0) {
            this.equityCurvePoints = res.EquityCurve;
            this.buildEquitySvg(res.EquityCurve);
          } else {
            this.equityCurvePoints = [];
            this.equityCurvePolyline = '';
            this.equityCurvePolygon = '';
          }
        }
      },
      error: () => {
        this.dataLoading = false;
      }
    });

    // 2. Fetch real accounts from database
    this.appService.getTradingAccountList(this.buildRequest({ Status: 1 })).subscribe({
      next: (res: any) => {
        if (res && res.TradingAccountList) {
          this.accountOptions = res.TradingAccountList.map((a: any) => {
            const brokerStr = (a.Broker || '').toLowerCase();
            const nameStr = (a.AccountName || '').toLowerCase();
            const serverStr = a.ServerName || '';
            const isDelta =
              a.Provider === 'DeltaExchange' ||
              a.Platform === 'DeltaExchange' ||
              brokerStr.includes('delta') ||
              nameStr.includes('delta') ||
              ['IndiaProduction', 'GlobalProduction', 'Testnet'].includes(serverStr);

            return {
              id: a.TradingAccountId,
              name: a.AccountName,
              broker: a.Broker || 'Broker',
              accountNumber: a.AccountNumber,
              provider: isDelta ? 'DeltaExchange' : (a.Provider || (a.MetaApiAccountId ? 'MetaApi' : 'Local')),
              server: a.ServerName || 'Live Server',
              currency: a.Currency || 'USD',
              initialBalance: a.InitialBalance || (a.Currency === 'INR' ? 500 : 5000),
              balance: a.CurrentBalance !== null && a.CurrentBalance !== undefined ? a.CurrentBalance : (a.InitialBalance || 0),
              equity: a.CurrentEquity !== null && a.CurrentEquity !== undefined ? a.CurrentEquity : (a.CurrentBalance || a.InitialBalance || 0),
              metaApiAccountId: a.MetaApiAccountId
            };
          });

          if (this.selectedAccountId === 0 && this.accountOptions.length === 1) {
            this.selectedAccountId = this.accountOptions[0].id;
            this.selectedAccount = this.accountOptions[0];
          } else if (this.selectedAccountId > 0) {
            this.selectedAccount = this.accountOptions.find(a => a.id === this.selectedAccountId) || null;
          }

          this.monitoredAccounts = res.TradingAccountList.map((a: any) => {
            const initBal = a.InitialBalance || 0;
            const curEq = a.CurrentEquity !== null && a.CurrentEquity !== undefined ? a.CurrentEquity : (a.CurrentBalance || initBal);
            const drawdown = initBal > 0 && curEq < initBal
              ? Math.round(((initBal - curEq) / initBal) * 1000) / 10
              : 0;
            return {
              id: a.TradingAccountId,
              name: a.AccountName,
              broker: a.Broker || 'Broker',
              accountNumber: a.AccountNumber,
              server: a.ServerName || 'Live Server',
              balance: a.CurrentBalance || initBal,
              equity: curEq,
              dailyLossPercent: 0,
              maxDailyPercent: 5.0,
              overallDrawdownPercent: drawdown,
              maxOverallPercent: 10.0,
              status: (drawdown >= 8.0 ? 'BREACHED' : (drawdown >= 4.0 ? 'WARNING' : 'SAFE')) as any
            };
          });

          if (this.startingCapital === 0 && this.monitoredAccounts.length > 0) {
            this.startingCapital = this.monitoredAccounts.reduce((sum, acc) => sum + (acc.balance || 0), 0);
          }
        } else {
          this.monitoredAccounts = [];
          this.accountOptions = [];
        }
      }
    });

    // 3. Fetch real trades from database (filtered by selected account)
    this.appService.getTradeList(this.buildRequest({ TradingAccountId: this.selectedAccountId || 0, Status: 0 })).subscribe({
      next: (res: any) => {
        if (res && res.TradeList && res.TradeList.length > 0) {
          const closedOnly = res.TradeList.filter((t: any) =>
            t.Status !== 0 && !t.IsIncomplete && t.ClosePrice != null && Number(t.ClosePrice) > 0 && t.CloseTime != null
          );
          this.recentTrades = closedOnly.slice(0, 15).map((t: any) => {
            const toDate = (val: any, src?: string) => {
              if (!val) return null;
              if (typeof val === 'string' && (src === 'DeltaExchange' || src === 'MetaApi') && !/([zZ]|[+-]\d{2}:?\d{2})$/.test(val.trim())) {
                return new Date(`${val.trim()}Z`);
              }
              return new Date(val);
            };
            const displayDt = toDate(t.CloseTime || t.OpenTime, t.Source);
            return {
              id: t.TradeId,
              symbol: t.Symbol,
              type: t.TradeType === 1 ? 'BUY' : 'SELL',
              lots: t.Volume || 0.01,
              entryPrice: t.OpenPrice,
              closePrice: t.ClosePrice || t.OpenPrice,
              pnl: t.NetProfit || 0,
              rMultiple: t.RMultiple || 0,
              session: t.SessionName || 'Broker Sync',
              emotion: t.EmotionTag || 'Disciplined',
              time: displayDt && !isNaN(displayDt.getTime()) ? displayDt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--',
              date: displayDt && !isNaN(displayDt.getTime()) ? displayDt.toLocaleDateString([], { month: 'short', day: 'numeric' }) : '--',
              accountName: t.AccountName || ''
            };
          });
        } else {
          this.recentTrades = [];
        }
      }
    });

    // 4. Fetch AI observations
    this.appService.analyzeJournal(this.buildRequest({})).subscribe({
      next: (res: any) => {
        if (res && res.Summary && res.Provider) {
          this.aiInsights = [
            {
              title: res.Provider + ' Audit',
              category: 'Performance Review',
              severity: 'positive',
              icon: 'bi-cpu-fill',
              text: res.Summary
            }
          ];
        } else {
          this.aiInsights = [
            {
              title: 'Awaiting Closed Trades',
              category: 'AI Coach',
              severity: 'positive',
              icon: 'bi-robot',
              text: 'Log or import your completed trades from MetaTrader 5 or your broker to unlock automated psychological and risk analysis.'
            }
          ];
        }
      },
      error: () => {
        this.aiInsights = [
          {
            title: 'AI Trading Coach Ready',
            category: 'System',
            severity: 'positive',
            icon: 'bi-robot',
            text: 'Connect your broker account or run MT5 sync to analyze trade psychology and execution discipline.'
          }
        ];
      }
    });
  }

  /**
   * Sync accounts and trade history directly from MetaTrader 5 / Local Companion
   */
  syncBrokerAccounts(): void {
    if (this.isSyncing) return;
    this.isSyncing = true;
    this.toastr.info('Connecting to MT5 to synchronize live balance, equity & trade history...', 'MT5 Sync');

    const req: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({
        Login: '2094182',
        Server: 'FTMO-Server',
        Broker: 'FTMO',
        AccountType: 3,
        InitialBalance: 100000,
        AutoImportTrades: true,
        SetRiskRules: true
      })).toString()
    };

    this.appService.mt5Login(req).subscribe({
      next: (res: any) => {
        this.isSyncing = false;
        if (res && res.Success) {
          const acc = res.Account;
          const imported = res.ImportedCount ?? 0;
          this.toastr.success(
            `Synchronized MT5 #${acc.AccountNumber} (${acc.ServerName}). Balance: $${acc.CurrentBalance.toLocaleString()} | Equity: $${acc.CurrentEquity.toLocaleString()} (${imported} new trades).`,
            'MT5 Sync Succeeded'
          );
          this.loadRealDashboardData();
        } else {
          this.toastr.warning(res?.Message || 'MT5 snapshot not found.', 'MT5 Sync');
        }
      },
      error: (err) => {
        this.isSyncing = false;
        const msg = err?.error?.Message || 'Could not reach MT5 bridge. Ensure local terminal or companion is active.';
        this.toastr.warning(msg, 'MT5 Offline');
      }
    });
  }

  private buildEquitySvg(curve: any[]): void {
    if (!curve || curve.length < 2) {
      this.equityCurvePolyline = '';
      this.equityCurvePolygon = '';
      return;
    }

    const equities = curve.map(p => Number(p.Equity || 0));
    const minEq = Math.min(...equities);
    const maxEq = Math.max(...equities);
    const range = (maxEq - minEq) || 1;

    const width = 700;
    const height = 240;
    const padding = 20;

    const points: string[] = [];
    for (let i = 0; i < curve.length; i++) {
      const x = Math.round((i / (curve.length - 1)) * (width - 2 * padding) + padding);
      const normalizedY = (equities[i] - minEq) / range;
      const y = Math.round(height - padding - (normalizedY * (height - 2 * padding)));
      points.push(`${x},${y}`);
    }

    this.equityCurvePolyline = points.join(' ');
    this.equityCurvePolygon = `${padding},${height} ` + points.join(' ') + ` ${width - padding},${height}`;

    const midEq = (minEq + maxEq) / 2;
    this.equityYLabels = [
      this.formatCompactCurrency(maxEq),
      this.formatCompactCurrency(midEq),
      this.formatCompactCurrency(minEq)
    ];
    const firstDt = curve[0]?.Date ? new Date(curve[0].Date) : null;
    const lastDt = curve[curve.length - 1]?.Date ? new Date(curve[curve.length - 1].Date) : null;
    this.equityDateStart = firstDt && !isNaN(firstDt.getTime()) ? firstDt.toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
    this.equityDateEnd = lastDt && !isNaN(lastDt.getTime()) ? lastDt.toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
  }

  onAccountChange(accountId: number): void {
    this.selectedAccountId = Number(accountId);
    this.aiGuardianAudit = null;
    if (!this.selectedAccountId || this.selectedAccountId === 0) {
      this.selectedAccount = null;
      this.activePositions = [];
      this.activeOrders = [];
      this.totalFloatingPnL = 0;
      this.loadRealDashboardData();
      this.loadLiveDeltaPositions(true);
      return;
    }

    this.selectedAccount = this.accountOptions.find(a => a.id === this.selectedAccountId) || null;
    this.loadRealDashboardData();
    this.loadLiveDeltaPositions(true);
    if (this.selectedAccount?.metaApiAccountId || this.selectedAccount?.provider === 'DeltaExchange') {
      this.loadAccountPositionsAndOrders(this.selectedAccountId);
    }
  }

  loadAccountSpecificMetrics(accountId: number): void {
    this.dataLoading = true;
    this.appService.getMetaApiAnalytics(this.buildRequest({ TradingAccountId: accountId })).subscribe({
      next: (res: any) => {
        this.dataLoading = false;
        if (res && res.Success && res.Report) {
          const r = res.Report;
          this.totalNetPnL = r.NetProfit || 0;
          this.grossProfit = r.GrossProfit || 0;
          this.grossLoss = r.GrossLoss || 0;
          this.winRate = r.WinRate || 0;
          this.totalTrades = r.TotalTrades || 0;
          this.winCount = r.WinningTrades || 0;
          this.lossCount = r.LosingTrades || 0;
          this.profitFactor = r.ProfitFactor || 0;
          this.expectancy = r.Expectancy || 0;
          this.avgRMultiple = r.AverageRMultiple || 0;
          this.maxHistoricalDrawdown = r.MaxDrawdownPercent || 0;
          this.consecutiveWins = r.ConsecutiveWins || 0;
          this.consecutiveLosses = r.ConsecutiveLosses || 0;
          this.longWinRate = r.LongWinRate || 0;
          this.shortWinRate = r.ShortWinRate || 0;

          if (this.selectedAccount && this.selectedAccount.balance > 0) {
            this.startingCapital = this.selectedAccount.balance;
            this.totalPnLPercent = Math.round((this.totalNetPnL / this.startingCapital) * 10000) / 100;
          }

          if (r.EquityCurve && r.EquityCurve.length > 0) {
            this.equityCurvePoints = r.EquityCurve;
            this.buildEquitySvg(r.EquityCurve);
          } else if (res.Snapshots && res.Snapshots.length > 0) {
            const mapped = res.Snapshots.map((s: any) => ({
              Date: s.SnapshotTimeUtc,
              Equity: s.Equity,
              Balance: s.Balance
            }));
            this.equityCurvePoints = mapped;
            this.buildEquitySvg(mapped);
          } else {
            this.equityCurvePoints = [];
            this.equityCurvePolyline = '';
            this.equityCurvePolygon = '';
          }
        }
      },
      error: () => {
        this.dataLoading = false;
      }
    });
  }

  loadAccountPositionsAndOrders(accountId: number): void {
    this.activePositionsLoading = true;
    this.activeOrdersLoading = true;

    if (this.selectedAccount?.provider === 'DeltaExchange') {
      this.appService.getDeltaPositions(this.buildRequest({ TradingAccountId: accountId })).subscribe({
        next: (res: any) => {
          this.activePositionsLoading = false;
          if (res && res.Success && res.Positions) {
            this.activePositions = res.Positions.map((p: any) => ({
              Symbol: p.ProductSymbol,
              Volume: p.Size,
              OpenPrice: p.EntryPrice,
              CurrentPrice: p.MarkPrice,
              FloatingProfit: p.UnrealizedPnl,
              PositionType: p.Size >= 0 ? 'LONG' : 'SHORT'
            }));
            this.totalFloatingPnL = this.activePositions.reduce((acc: number, p: any) => acc + (p.FloatingProfit || 0), 0);
          } else {
            this.activePositions = [];
            this.totalFloatingPnL = 0;
          }
        },
        error: () => {
          this.activePositionsLoading = false;
          this.activePositions = [];
          this.totalFloatingPnL = 0;
        }
      });

      this.activeOrdersLoading = false;
      this.activeOrders = [];
      return;
    }

    this.appService.getMetaApiPositions(this.buildRequest({ TradingAccountId: accountId })).subscribe({
      next: (res: any) => {
        this.activePositionsLoading = false;
        if (res && res.Success && res.Positions) {
          this.activePositions = res.Positions;
          this.totalFloatingPnL = res.TotalFloatingProfit !== undefined
            ? res.TotalFloatingProfit
            : this.activePositions.reduce((acc: number, p: any) => acc + (p.FloatingProfit || p.Profit || 0), 0);
        } else {
          this.activePositions = [];
          this.totalFloatingPnL = 0;
        }
      },
      error: () => {
        this.activePositionsLoading = false;
        this.activePositions = [];
        this.totalFloatingPnL = 0;
      }
    });

    this.appService.getMetaApiOrders(this.buildRequest({ TradingAccountId: accountId })).subscribe({
      next: (res: any) => {
        this.activeOrdersLoading = false;
        if (res && res.Success && res.Orders) {
          this.activeOrders = res.Orders;
        } else {
          this.activeOrders = [];
        }
      },
      error: () => {
        this.activeOrdersLoading = false;
        this.activeOrders = [];
      }
    });
  }

  private isSelectedDeltaAccount(): boolean {
    if (!this.selectedAccount) return false;
    if (this.selectedAccount.provider === 'DeltaExchange') return true;
    const broker = (this.selectedAccount.broker || '').toLowerCase();
    const name = (this.selectedAccount.name || '').toLowerCase();
    const server = this.selectedAccount.server || '';
    return broker.includes('delta') || name.includes('delta') || ['IndiaProduction', 'GlobalProduction', 'Testnet'].includes(server);
  }

  syncCurrentSelectedAccount(): void {
    if (!this.selectedAccountId || this.isCloudSyncing) return;
    this.isCloudSyncing = true;

    if (this.isSelectedDeltaAccount()) {
      this.toastr.info('Triggering Delta Exchange synchronization...', 'Delta Exchange Sync');
      this.appService.syncDeltaAccount(this.buildRequest({ TradingAccountId: this.selectedAccountId, ForceInitial: false })).subscribe({
        next: (res: any) => {
          this.isCloudSyncing = false;
          if (res && res.Success) {
            this.toastr.success(res.Message || 'Delta Exchange synchronized successfully', 'Exchange Sync');
            this.onAccountChange(this.selectedAccountId);
            this.loadLiveDeltaPositions(false);
          } else {
            this.toastr.warning(res?.Message || 'Synchronization warning', 'Exchange Sync');
          }
        },
        error: (err: any) => {
          this.isCloudSyncing = false;
          this.toastr.error(err?.error?.Message || 'Sync failed. Check connection.', 'Exchange Sync Error');
        }
      });
      return;
    }

    if (this.selectedAccount?.metaApiAccountId) {
      this.toastr.info('Triggering Cloud Synchronization...', 'MetaApi Sync');

      this.appService.syncMetaApiAccount(this.buildRequest({ TradingAccountId: this.selectedAccountId })).subscribe({
        next: (res: any) => {
          this.isCloudSyncing = false;
          if (res && res.Success) {
            this.toastr.success(res.Message || 'Account synchronized successfully', 'Cloud Sync');
            this.onAccountChange(this.selectedAccountId);
          } else {
            this.toastr.warning(res?.Message || 'Synchronization warning', 'Cloud Sync');
          }
        },
        error: (err: any) => {
          this.isCloudSyncing = false;
          this.toastr.error(err?.error?.Message || 'Sync failed. Check connection.', 'Cloud Sync Error');
        }
      });
      return;
    }

    this.toastr.info('Synchronizing MT5 account data...', 'MT5 Sync');
    this.appService.mt5Sync(this.buildRequest({
      TradingAccountId: this.selectedAccountId,
      AccountNumber: this.selectedAccount?.accountNumber || ''
    })).subscribe({
      next: (res: any) => {
        this.isCloudSyncing = false;
        if (res && res.Success) {
          this.toastr.success(res.Message || 'MT5 account synchronized successfully', 'MT5 Sync');
        } else {
          this.toastr.info(res?.Message || 'Refreshed dashboard metrics.', 'Sync');
        }
        this.loadRealDashboardData();
      },
      error: () => {
        this.isCloudSyncing = false;
        this.loadRealDashboardData();
      }
    });
  }

  // Account Inline Name Editing
  startEditingAccountName(): void {
    if (!this.selectedAccount) return;
    this.editableAccountName = this.selectedAccount.name;
    this.isEditingAccountName = true;
  }

  cancelEditingAccountName(): void {
    this.isEditingAccountName = false;
  }

  saveAccountName(): void {
    if (!this.selectedAccount || !this.editableAccountName.trim()) {
      this.isEditingAccountName = false;
      return;
    }

    const payload = {
      TradingAccountId: this.selectedAccount.id,
      AccountName: this.editableAccountName.trim()
    };

    this.appService.updateAccountName({ request: JSON.stringify(payload) }).subscribe({
      next: (res: any) => {
        if (this.selectedAccount) {
          this.selectedAccount.name = this.editableAccountName.trim();
        }
        const accInList = this.accountOptions.find(a => a.id === this.selectedAccount?.id);
        if (accInList) {
          accInList.name = this.editableAccountName.trim();
        }
        this.isEditingAccountName = false;
        this.toastr.success('Account name updated successfully.');
      },
      error: (err: any) => {
        this.toastr.error('Failed to update account name: ' + (err.error?.Message || err.message));
      }
    });
  }

  // Monthly Trading Calendar & Bottom Tabs State
  calendarMonthDate: Date = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  hasUserSelectedCalendarMonth: boolean = false;
  calendarWeeks: any[] = [];
  monthlyStatsTotal: number = 0;
  monthlyStatsDays: number = 0;
  activeBottomTab: 'trades' | 'models' | 'live' = 'trades';
  equityYLabels: string[] = [];
  equityDateStart: string = '';
  equityDateEnd: string = '';

  get calendarMonthInputValue(): string {
    const y = this.calendarMonthDate.getFullYear();
    const m = String(this.calendarMonthDate.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  onCalendarMonthInput(monthValue: string): void {
    if (!monthValue || !/^\d{4}-\d{2}$/.test(monthValue)) return;
    const [yStr, mStr] = monthValue.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10) - 1;
    if (isNaN(year) || isNaN(month) || month < 0 || month > 11) return;
    this.hasUserSelectedCalendarMonth = true;
    this.calendarMonthDate = new Date(year, month, 1);
    this.buildMonthlyCalendar();
  }

  loadLiveDeltaPositions(refreshIfStale: boolean = false): void {
    if (typeof this.appService.getLiveDeltaPositions !== 'function') return;
    if (this.livePositionsLoading) return;

    this.livePositionsLoading = true;
    const payload = {
      TradingAccountId: this.selectedAccountId || 0,
      RefreshIfStale: refreshIfStale
    };

    this.appService.getLiveDeltaPositions(this.buildRequest(payload)).subscribe({
      next: (res: any) => {
        this.livePositionsLoading = false;
        if (res && res.Success) {
          this.liveDeltaPositions = Array.isArray(res.Positions) ? res.Positions : [];
          this.liveGuardianSummary = res.Guardian || null;
          this.totalFloatingPnL = res.TotalFloatingPnl !== undefined
            ? res.TotalFloatingPnl
            : this.liveDeltaPositions.reduce((acc: number, p: any) => acc + (p.UnrealizedPnl || 0), 0);

          if (res.LastSyncTimeUtc) {
            const dtStr = typeof res.LastSyncTimeUtc === 'string' && !/([zZ]|[+-]\d{2}:?\d{2})$/.test(res.LastSyncTimeUtc.trim())
              ? `${res.LastSyncTimeUtc.trim()}Z`
              : res.LastSyncTimeUtc;
            const dt = new Date(dtStr);
            this.liveLastSyncText = !isNaN(dt.getTime())
              ? dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
              : '--';
          }
        }
      },
      error: () => {
        this.livePositionsLoading = false;
      }
    });
  }

  runAiPositionGuardian(productSymbol?: string): void {
    if (typeof this.appService.askLivePositionGuardian !== 'function' || this.aiGuardianLoading) return;

    this.aiGuardianLoading = true;
    this.aiGuardianSymbol = productSymbol || null;

    this.appService.askLivePositionGuardian(this.selectedAccountId || undefined, productSymbol).subscribe({
      next: (res: any) => {
        this.aiGuardianLoading = false;
        if (res && res.Success && res.Data) {
          this.aiGuardianAudit = res.Data;
        } else {
          this.toastr.warning(res?.Message || 'AI Guardian returned no data.');
        }
      },
      error: (err: any) => {
        this.aiGuardianLoading = false;
        this.toastr.error(err?.error?.Message || 'Could not reach AI Live Guardian.');
      }
    });
  }

  getGuardianStatusClass(status?: string): string {
    const s = (status || 'SAFE').toUpperCase();
    if (s === 'DANGER' || s === 'CRITICAL') return 'guardian-danger';
    if (s === 'CAUTION' || s === 'WARNING') return 'guardian-caution';
    return 'guardian-safe';
  }

  // Navigation Filters to Journal
  filterJournalByDate(dateStr: string): void {
    if (!dateStr) return;
    this.router.navigate(['/admin/trade-journal'], { queryParams: { date: dateStr } });
  }

  filterJournalByModel(modelName: string): void {
    if (!modelName) return;
    this.router.navigate(['/admin/trade-journal'], { queryParams: { model: modelName } });
  }

  syncCalendarMonthToData(): void {
    if (!this.calendarDays || this.calendarDays.length === 0) return;
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const curPrefix = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;
    const hasCurrentMonth = this.calendarDays.some(d => String(d.Date || '').startsWith(curPrefix));
    if (hasCurrentMonth) {
      this.calendarMonthDate = new Date(curYear, curMonth, 1);
      return;
    }
    const validKeys = this.calendarDays
      .map(d => String(d.Date || '').slice(0, 10))
      .filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k))
      .sort()
      .reverse();
    if (validKeys.length > 0) {
      const [yStr, mStr] = validKeys[0].split('-');
      this.calendarMonthDate = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
    }
  }

  changeCalendarMonth(offset: number): void {
    this.hasUserSelectedCalendarMonth = true;
    this.calendarMonthDate = new Date(
      this.calendarMonthDate.getFullYear(),
      this.calendarMonthDate.getMonth() + offset,
      1
    );
    this.buildMonthlyCalendar();
  }

  resetCalendarToThisMonth(): void {
    this.hasUserSelectedCalendarMonth = true;
    const now = new Date();
    this.calendarMonthDate = new Date(now.getFullYear(), now.getMonth(), 1);
    this.buildMonthlyCalendar();
  }

  buildMonthlyCalendar(): void {
    const year = this.calendarMonthDate.getFullYear();
    const month = this.calendarMonthDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startWeekday = firstDayOfMonth.getDay(); // 0=Sun

    const dayMap = new Map<string, any>();
    for (const d of (this.calendarDays || [])) {
      const raw = String(d.Date || '').trim();
      const keyMatch = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
      if (keyMatch) {
        dayMap.set(keyMatch[1], d);
      } else {
        const dt = new Date(raw);
        if (isNaN(dt.getTime())) continue;
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        dayMap.set(key, d);
      }
    }

    const cells: any[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ inMonth: false, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const data = dayMap.get(key);
      const net = data ? Math.round(Number(data.NetProfit || 0) * 100) / 100 : 0;
      const count = data ? Number(data.TradeCount || 0) : 0;
      const winPct = data && data.WinRate !== undefined && data.WinRate !== null ? Number(data.WinRate) : null;
      cells.push({
        inMonth: true,
        dayNum: day,
        dateStr: key,
        rawDate: key,
        hasTrades: !!data && count > 0,
        netProfit: net,
        tradeCount: count,
        winRate: winPct
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ inMonth: false, dayNum: null });
    }

    const weeks: any[] = [];
    let totalMonthPnl = 0;
    let totalMonthDays = 0;

    for (let w = 0; w < cells.length; w += 7) {
      const row = cells.slice(w, w + 7);
      let weekNet = 0;
      let weekDays = 0;
      for (const c of row) {
        if (c.inMonth && c.hasTrades) {
          weekNet += c.netProfit;
          weekDays += 1;
        }
      }
      weekNet = Math.round(weekNet * 100) / 100;
      totalMonthPnl += weekNet;
      totalMonthDays += weekDays;
      weeks.push({
        label: `Week ${weeks.length + 1}`,
        days: row,
        netProfit: weekNet,
        tradingDays: weekDays
      });
    }

    this.calendarWeeks = weeks;
    this.monthlyStatsTotal = Math.round(totalMonthPnl * 100) / 100;
    this.monthlyStatsDays = totalMonthDays;
  }

  formatCompactCurrency(val: number): string {
    const abs = Math.abs(val || 0);
    const sign = val > 0 ? '+' : (val < 0 ? '-' : '');
    if (abs >= 1000) {
      return `${sign}${this.currencySymbol}${(abs / 1000).toFixed(2)}K`;
    }
    if (abs === 0) return `${this.currencySymbol}0`;
    return `${sign}${this.currencySymbol}${abs.toFixed(abs % 1 === 0 ? 0 : 2)}`;
  }

  getAvgWinLossRatio(): number {
    const loss = Math.abs(this.avgLoss || 0);
    if (loss === 0) return 0;
    return (this.avgWin || 0) / loss;
  }

  getWinBarPercent(): number {
    const win = Math.max(0, this.avgWin || 0);
    const loss = Math.abs(this.avgLoss || 0);
    const total = win + loss;
    if (total === 0) return 50;
    return Math.round((win / total) * 100);
  }

  // Semicircle gauge (arc length = ~125.66 for r=40)
  getWinSemiDasharray(): string {
    const totalLen = 125.66;
    const pct = Math.min(100, Math.max(0, this.winRate || 0));
    const fill = (pct / 100) * totalLen;
    return `${fill.toFixed(1)} ${totalLen}`;
  }

  // Profit factor ring (circumference = ~150.8 for r=24)
  getPfRingDasharray(): string {
    const circ = 150.8;
    const pct = Math.min(100, Math.max(8, ((this.profitFactor || 0) / 3) * 100));
    const fill = (pct / 100) * circ;
    return `${fill.toFixed(1)} ${circ}`;
  }

  // 5-axis Radar Pentagon centered at (110, 86), radius 56
  getRadarPolygonPoints(): string {
    const cx = 110;
    const cy = 86;
    const maxR = 54;
    const winScore = Math.min(100, Math.max(12, this.winRate || 0));
    const pfScore = Math.min(100, Math.max(12, ((this.profitFactor || 0) / 2.5) * 100));
    const rrScore = Math.min(100, Math.max(12, (this.getAvgWinLossRatio() / 2.5) * 100));
    const ddSafety = Math.min(100, Math.max(12, 100 - (this.maxHistoricalDrawdown || 0) * 6));
    const consScore = Math.min(100, Math.max(12, this.consistencyScore || 0));
    const values = [winScore, pfScore, rrScore, ddSafety, consScore];

    return values
      .map((v, idx) => {
        const angle = (-Math.PI / 2) + (idx * (2 * Math.PI / 5));
        const r = (v / 100) * maxR;
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  getWinLossBalanceRatio(): number {
    return this.getAvgWinLossRatio();
  }

  get currencySymbol(): string {
    if (this.selectedAccount) {
      if (this.selectedAccount.currency === 'INR' || (this.selectedAccount.broker && this.selectedAccount.broker.indexOf('India') >= 0) || this.selectedAccount.provider === 'DeltaExchange') {
        return '₹';
      }
    }
    if (this.accountOptions && this.accountOptions.length > 0) {
      const first = this.accountOptions[0];
      if (first.currency === 'INR' || (first.broker && first.broker.indexOf('India') >= 0) || first.provider === 'DeltaExchange') {
        return '₹';
      }
    }
    return '$';
  }

  getConsolidatedBalance(): number {
    if (this.selectedAccount && this.selectedAccount.balance > 0) {
      return this.selectedAccount.balance;
    }
    if (this.accountOptions && this.accountOptions.length > 0) {
      return this.accountOptions.reduce((sum, a) => sum + (a.balance || 0), 0);
    }
    return 0;
  }

  getConsolidatedEquity(): number {
    if (this.selectedAccount && this.selectedAccount.equity > 0) {
      return this.selectedAccount.equity;
    }
    if (this.accountOptions && this.accountOptions.length > 0) {
      return this.accountOptions.reduce((sum, a) => sum + (a.equity || 0), 0);
    }
    return 0;
  }
}
