import { Component, OnInit, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { ConstantData } from '../../utils/constant-data';
import { LocalService } from '../../utils/local.service';
import { RequestModel, StaffLoginModel } from '../../utils/interface';
declare var $: any;

@Component({
  selector: 'app-trade-journal',
  templateUrl: './trade-journal.component.html',
  styleUrls: ['./trade-journal.component.css'],
})
export class TradeJournalComponent implements OnInit {
  dataLoading: boolean = false;
  TradeList: any[] = [];
  TradingAccountList: any[] = [];
  Trade: any = {};
  isSubmitted: boolean = false;
  staffLogin: StaffLoginModel = {} as StaffLoginModel;

  // Analytics Metrics
  TotalTrades: number = 0;
  TotalPnL: number = 0;
  WinCount: number = 0;
  LossCount: number = 0;
  BreakevenCount: number = 0;
  ProfitFactor: number = 0;

  SelectedAccountId: number = 0;
  SearchSymbol: string = '';
  isSyncing: boolean = false;
  syncInfo: any = null;

  // FTM Overview & Theme State
  journalView: 'overview' | 'log' = 'overview';
  currentYear: number = new Date().getFullYear();
  currentMonth: number = new Date().getMonth(); // 0-based
  readonly monthLabels: string[] = [
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
  ];
  readonly weekDayLabels: string[] = [
    'SUN',
    'MON',
    'TUE',
    'WED',
    'THU',
    'FRI',
    'SAT',
  ];
  calendarWeeks: any[] = [];
  selectedDayTradesDetail: any = null;
  showDayModal: boolean = false;
  currentMonthTrades: any[] = [];

  // FTM 8 Top Metrics
  ftmMetrics = {
    netPnL: 0,
    tradesThisMonth: 0,
    totalFees: 0,
    winRate: 0,
    wins: 0,
    losses: 0,
    profitFactor: 0,
    grossProfit: 0,
    grossLoss: 0,
    avgWinLossRatio: 0,
    avgWin: 0,
    avgLoss: 0,
    expectancy: 0,
    dayStreak: '0W',
    tradeStreak: '0W',
  };
  sparklinePolyline: string = '';
  sparklinePolygon: string = '';

  // Filtering & Detail Inspection State
  filterStatus: string = 'CLOSED'; // 'CLOSED' (default 82 closed positions), 'ALL' (164 records), 'INCOMPLETE'
  filterTradeType: number = 0; // 0=All, 1=Buy, 2=Sell
  filterSource: string = ''; // '', 'MetaApi', 'LocalMT5', 'CSV', 'Manual'
  filterProfitLoss: string = 'ALL'; // 'ALL', 'WIN', 'LOSS'
  filterStartDate: string = '';
  filterEndDate: string = '';
  selectedTradeDetails: any = null;
  dealBreakdownList: any[] = [];

  // Gemini AI Trade Review & Behavioral Coach State
  selectedAiTrade: any = null;
  aiReviewResult: any = null;
  aiReviewLoading: boolean = false;
  aiReviewTradeId: number = 0;
  weeklyDebriefResult: any = null;
  weeklyDebriefLoading: boolean = false;

  // New Platform State
  isLogTradeOpen: boolean = false;
  instrumentsList: string[] = [
    'MNQ',
    'MES',
    'MYM',
    'MGC',
    'NQ',
    'ES',
    'YM',
    'GC',
    'XAUUSD',
    'EURUSD',
    'US30',
    'BTCUSD',
  ];
  protocolsList: string[] = ['LRLRC', 'HRLRC'];
  resultsList: string[] = ['Win', 'Loss', 'BE'];
  availableModels: any[] = [];
  availablePlans: any[] = [];
  riskCriteriaList: any[] = [];
  tradeCriteriaList: any[] = [];
  selectedRiskCriteria: { [key: number]: boolean } = {};
  selectedTradeCriteria: { [key: number]: boolean } = {};

  filterModel: string = '';
  filterProtocol: string = '';

  isLightboxOpen: boolean = false;
  lightboxImages: any[] = [];
  lightboxIndex: number = 0;

  // ICT / SMC Setup Models & Tags
  smcTags: string[] = [
    'Liquidity Sweep (BSL/SSL)',
    'Fair Value Gap (FVG)',
    'Break of Structure (BOS)',
    'Change of Character (CHOCH)',
    'Order Block (OB)',
    'Breaker Block',
    'Premium / Discount Array',
    'London Open Killzone',
    'NY AM Killzone',
  ];

  mistakeBadges: string[] = [
    'FOMO',
    'REVENGE_TRADING',
    'OVERLEVERAGED',
    'NO_STOP_LOSS',
    'CHASED_ENTRY',
    'MOVED_STOP_LOSS',
    'EARLY_EXIT',
  ];

  // Multi-Screenshot Storage
  screenshotHtfUrl: string = '';
  screenshotExitUrl: string = '';

  // Live Auto-Calculation Preview
  tradePreview: any = {
    contractSize: 100,
    grossPnL: 0,
    netPnL: 0,
    riskAmount: 0,
    rewardAmount: 0,
    plannedRR: 0,
    realizedRR: 0,
  };

  constructor(
    private service: AppService,
    private toastr: ToastrService,
    private localService: LocalService,
    private http: HttpClient,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.staffLogin = this.localService.getEmployeeDetail();
    this.route.queryParams.subscribe((params) => {
      if (params['view'] === 'log') {
        this.journalView = 'log';
      } else if (params['view'] === 'overview') {
        this.journalView = 'overview';
      }
      if (params['date']) {
        const rawDate = String(params['date']).trim();
        const match = /^(\d{4}-\d{2}-\d{2})/.exec(rawDate);
        const dateKey = match ? match[1] : this.getTradeDateKey(rawDate);
        if (dateKey) {
          this.journalView = 'log';
          this.filterStatus = 'CLOSED';
          this.filterStartDate = dateKey;
          this.filterEndDate = dateKey;
        }
      }
      if (params['model']) {
        this.journalView = 'log';
        this.filterStatus = 'CLOSED';
        this.filterModel = String(params['model']).trim();
      }
      if (params['add'] === '1') {
        setTimeout(() => this.openLogTradePanel(), 50);
      }
    });
    this.getTradingAccounts();
    this.getTradeList();
    this.loadSystemModels();
    this.loadPreMarketPlans();
    this.loadChecklistCriteria();
    this.resetForm();
  }

  @ViewChild('formTrade') formTrade!: NgForm;

  resetForm() {
    this.Trade = {
      TradeId: 0,
      TradingAccountId:
        this.TradingAccountList.length > 0
          ? this.TradingAccountList[0].TradingAccountId
          : 1,
      Symbol: 'MNQ',
      TradeType: 1, // 1=Buy, 2=Sell
      Volume: 1,
      OpenPrice: null,
      ClosePrice: null,
      StopLoss: null,
      TakeProfit: null,
      OpenTime: new Date().toISOString().substring(0, 16),
      CloseTime: new Date().toISOString().substring(0, 16),
      Commission: 0,
      Swap: 0,
      NetProfit: 0,
      RMultiple: null,
      SetupStrategy:
        this.availableModels.length > 0
          ? this.availableModels[0].Name
          : 'Liquidity Sweep + Fair Value Gap',
      SessionName: 'New York Session',
      Notes: '',
      PreMarketPlanId: null,
      Protocol: 'LRLRC',
      PerformanceRating: 8,
      Confluences: '',
      TradeManagement: '',
      TradeNotes: '',
      ScreenshotUrl: '',
      RiskChecklistJson: '',
      TradeChecklistJson: '',
      Status: 1,
    };
    this.selectedRiskCriteria = {};
    this.selectedTradeCriteria = {};
    this.tradePreview = {
      contractSize: 100,
      grossPnL: 0,
      netPnL: 0,
      riskAmount: 0,
      rewardAmount: 0,
      plannedRR: 0,
      realizedRR: 0,
    };
    if (this.formTrade) {
      this.formTrade.control.markAsPristine();
      this.formTrade.control.markAsUntouched();
    }
    this.isSubmitted = false;
  }

  private isInrAccount(acc: any): boolean {
    if (!acc) return false;
    return (
      acc.Currency === 'INR' ||
      (typeof acc.Broker === 'string' && acc.Broker.indexOf('India') >= 0) ||
      (typeof acc.AccountName === 'string' && acc.AccountName.indexOf('India') >= 0)
    );
  }

  get currencySymbol(): string {
    if (Number(this.SelectedAccountId) > 0) {
      const acc = (this.TradingAccountList || []).find(
        (a) => Number(a.TradingAccountId) === Number(this.SelectedAccountId),
      );
      if (this.isInrAccount(acc)) {
        return '₹';
      }
      return '$';
    }
    if (
      this.TradingAccountList &&
      this.TradingAccountList.length > 0 &&
      this.TradingAccountList.every((acc) => this.isInrAccount(acc))
    ) {
      return '₹';
    }
    return '$';
  }

  getTradeCurrencySymbol(trade?: any): string {
    if (trade && Number(trade.TradingAccountId) > 0) {
      const acc = (this.TradingAccountList || []).find(
        (a) => Number(a.TradingAccountId) === Number(trade.TradingAccountId),
      );
      if (acc) {
        return this.isInrAccount(acc) ? '₹' : '$';
      }
    }
    return this.currencySymbol;
  }

  isCompletedTrade(t: any): boolean {
    if (!t || t.Status === 0) return false;
    if (t.IsIncomplete === true || t.IsIncomplete === 1) return false;
    if (t.ClosePrice == null || Number(t.ClosePrice) <= 0) return false;
    if (!t.CloseTime) return false;
    const notes = String(t.Notes || '');
    if (notes.includes('<!--HOLDING:OPEN_POSITION-->') || notes.includes('"status":"OPEN"')) return false;
    return true;
  }

  isPartiallyClosedTrade(t: any): boolean {
    if (!t || t.Status === 0) return false;
    if (t.IsIncomplete === true || t.IsIncomplete === 1) return false;
    return Number(t.ExitVolume || 0) > 0 && Number(t.RemainingVolume || 0) > 0.00001;
  }

  isOpenTrade(t: any): boolean {
    if (!t || t.Status === 0) return false;
    if (this.isCompletedTrade(t)) return false;
    const notes = String(t.Notes || '');
    if (notes.includes('<!--HOLDING:OPEN_POSITION-->') || notes.includes('"status":"OPEN"')) return true;
    return !t.IsIncomplete;
  }

  isIncompleteTrade(t: any): boolean {
    if (!t || t.Status === 0) return false;
    const notes = String(t.Notes || '');
    if (notes.includes('<!--HOLDING:OPEN_POSITION-->') || notes.includes('"status":"OPEN"')) return false;
    return t.IsIncomplete === true || t.IsIncomplete === 1;
  }

  getTradeDateKey(dateVal: any, source?: string): string {
    if (!dateVal) return '';
    if (typeof dateVal === 'string') {
      const bareDate = /^(\d{4}-\d{2}-\d{2})$/.exec(dateVal.trim());
      if (bareDate) return bareDate[1];
    }
    const dt = new Date(this.getTradeDisplayTime(dateVal, source));
    if (isNaN(dt.getTime())) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  get completedTradesCount(): number {
    return (this.TradeList || []).filter((t: any) => this.isCompletedTrade(t)).length;
  }

  get openTradesCount(): number {
    return (this.TradeList || []).filter((t: any) => this.isOpenTrade(t)).length;
  }

  get partialTradesCount(): number {
    return (this.TradeList || []).filter((t: any) => this.isPartiallyClosedTrade(t)).length;
  }

  get activeTradingMonths(): {
    year: number;
    month: number;
    label: string;
    count: number;
    pnl: number;
  }[] {
    const map = new Map<
      string,
      { year: number; month: number; count: number; pnl: number }
    >();
    let trades = (this.TradeList || []).filter((t: any) => this.isCompletedTrade(t));
    if (Number(this.SelectedAccountId) > 0) {
      trades = trades.filter(
        (t: any) =>
          Number(t.TradingAccountId) === Number(this.SelectedAccountId),
      );
    }
    for (const t of trades) {
      const dt = new Date(this.getTradeDisplayTime(t.CloseTime || t.OpenTime, t.Source));
      if (isNaN(dt.getTime())) continue;
      const y = dt.getFullYear();
      const m = dt.getMonth();
      const key = `${y}-${m}`;
      if (!map.has(key)) {
        map.set(key, { year: y, month: m, count: 0, pnl: 0 });
      }
      const item = map.get(key)!;
      item.count++;
      item.pnl += Number(t.NetProfit || 0);
    }
    return Array.from(map.values())
      .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month))
      .map((x) => ({
        ...x,
        label: `${this.monthLabels[x.month]} ${x.year}`,
      }));
  }

  selectMonth(year: number, month: number): void {
    this.currentYear = year;
    this.currentMonth = month;
    this.rebuildFtmOverview();
  }

  onAccountChange(): void {
    this.rebuildFtmOverview();
    this.getTradeList();
  }

  getTradingAccounts() {
    const obj: RequestModel = {
      request: this.localService
        .encrypt(JSON.stringify({ TradingAccountId: 0, Status: 1 }))
        .toString(),
    };
    this.service.getTradingAccountList(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.TradingAccountList = r1.TradingAccountList || [];
      }
    });
  }

  getTradeList() {
    const obj: RequestModel = {
      request: this.localService
        .encrypt(
          JSON.stringify({
            TradeId: 0,
            TradingAccountId: this.SelectedAccountId,
            Symbol: '',
            Status: 0,
          }),
        )
        .toString(),
    };

    this.dataLoading = true;
    this.service.getTradeList(obj).subscribe(
      (r1: any) => {
        if (r1.Message === ConstantData.SuccessMessage) {
          this.TradeList = r1.TradeList || [];
          // Net displayed P&L = NetProfit minus brokerage/fees (losses absorb fees)
          for (const t of this.TradeList) {
            if (t && !t._pnlAdjusted) {
              const isDelta = String(t.Source || '').toLowerCase() === 'deltaexchange';
              const commAbs = Math.abs(Number(t.Commission || 0));
              const feeAbs = Math.abs(Number(t.Fee || 0));
              const fee = isDelta ? (feeAbs > 0 ? feeAbs : commAbs) : (commAbs + feeAbs);
              const pnl = Number(t.NetProfit || 0);
              t.NetProfit = pnl >= 0 ? pnl - fee : pnl + fee;
              t._pnlAdjusted = true;
            }
          }
          const completed = this.TradeList.filter((t: any) => this.isCompletedTrade(t));
          const wins = completed.filter(
            (t: any) => Number(t.NetProfit || 0) > 0,
          ).length;
          const losses = completed.filter(
            (t: any) => Number(t.NetProfit || 0) < 0,
          ).length;
          const breakevens = completed.filter(
            (t: any) => Number(t.NetProfit || 0) === 0,
          ).length;
          const grossWinSum = completed
            .filter((t: any) => Number(t.NetProfit || 0) > 0)
            .reduce((sum, t) => sum + Number(t.NetProfit || 0), 0);
          const grossLossSum = completed
            .filter((t: any) => Number(t.NetProfit || 0) < 0)
            .reduce((sum, t) => sum + Math.abs(Number(t.NetProfit || 0)), 0);

          this.TotalTrades = completed.length;
          this.WinCount = wins;
          this.LossCount = losses;
          this.BreakevenCount = breakevens;
          this.TotalPnL = +completed.reduce(
            (sum, t) => sum + Number(t.NetProfit || 0),
            0,
          ).toFixed(2);
          this.ProfitFactor =
            grossLossSum > 0
              ? +(grossWinSum / grossLossSum).toFixed(2)
              : grossWinSum > 0
                ? 99.99
                : 0;

          // Auto-navigate to latest active trading month if current month has zero trades
          const active = this.activeTradingMonths;
          if (active.length > 0) {
            const currentMonthActive = active.find(
              (a) =>
                a.year === this.currentYear && a.month === this.currentMonth,
            );
            if (!currentMonthActive || currentMonthActive.count === 0) {
              // Sort chronologically descending to get the most recent active month
              const latestMonth = [...active].sort(
                (a, b) => b.year * 12 + b.month - (a.year * 12 + a.month),
              )[0];
              if (latestMonth) {
                this.currentYear = latestMonth.year;
                this.currentMonth = latestMonth.month;
              }
            }
          }

          this.rebuildFtmOverview();
        } else {
          this.toastr.error(r1.Message);
        }
        this.dataLoading = false;
      },
      () => {
        this.toastr.error('Error while loading trade journal');
        this.dataLoading = false;
      },
    );
  }

  openNewTradeModal() {
    this.resetForm();
    if (this.TradingAccountList.length > 0) {
      this.Trade.TradingAccountId =
        this.SelectedAccountId || this.TradingAccountList[0].TradingAccountId;
    }
    this.isLogTradeOpen = true;
  }

  openLogTradePanel() {
    this.openNewTradeModal();
  }

  closeLogTradePanel() {
    this.isLogTradeOpen = false;
  }

  private toDateTimeLocalInput(val: any, source?: string): string {
    if (!val) return '';
    const d = new Date(this.getTradeDisplayTime(val, source));
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  editTrade(item: any) {
    this.Trade = { ...item };
    if (this.Trade.OpenTime) {
      this.Trade.OpenTime = this.toDateTimeLocalInput(this.Trade.OpenTime, item.Source);
    }
    if (this.Trade.CloseTime) {
      this.Trade.CloseTime = this.toDateTimeLocalInput(this.Trade.CloseTime, item.Source);
    }
    this.initCriteriaFromTrade();
    this.calculateTradeMetrics();
    this.isLogTradeOpen = true;
  }

  initCriteriaFromTrade() {
    this.selectedRiskCriteria = {};
    if (this.Trade.RiskChecklistJson) {
      try {
        const arr = JSON.parse(this.Trade.RiskChecklistJson);
        if (Array.isArray(arr)) {
          arr.forEach((id: number) => (this.selectedRiskCriteria[id] = true));
        }
      } catch (e) {}
    }
    this.selectedTradeCriteria = {};
    if (this.Trade.TradeChecklistJson) {
      try {
        const arr = JSON.parse(this.Trade.TradeChecklistJson);
        if (Array.isArray(arr)) {
          arr.forEach((id: number) => (this.selectedTradeCriteria[id] = true));
        }
      } catch (e) {}
    }
  }

  loadSystemModels() {
    this.service.getSystemModels().subscribe({
      next: (res: any) => {
        this.availableModels =
          res && res.Data
            ? res.Data
            : res && res.data
              ? res.data
              : Array.isArray(res)
                ? res
                : [];
      },
      error: (e) => console.error('Error loading models', e),
    });
  }

  loadPreMarketPlans() {
    const accId =
      this.SelectedAccountId ||
      (this.TradingAccountList.length > 0
        ? this.TradingAccountList[0].TradingAccountId
        : 0);
    this.service
      .getPlanList({ request: JSON.stringify({ TradingAccountId: accId }) })
      .subscribe({
        next: (res: any) => {
          this.availablePlans =
            res && res.data ? res.data : Array.isArray(res) ? res : [];
        },
        error: (e) => console.error('Error loading plans', e),
      });
  }

  loadChecklistCriteria() {
    this.service.getSystemCriteria('').subscribe({
      next: (res: any) => {
        const all =
          res && res.Data
            ? res.Data
            : res && res.data
              ? res.data
              : Array.isArray(res)
                ? res
                : [];
        this.riskCriteriaList = all.filter(
          (c: any) => c.Category === 'RiskManagement' && c.IsActive,
        );
        this.tradeCriteriaList = all.filter(
          (c: any) => c.Category === 'TradeChecklist' && c.IsActive,
        );
      },
      error: (e) => console.error('Error loading criteria', e),
    });
  }

  onScreenshotSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.Trade.ScreenshotUrl = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  onHtfScreenshotSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.screenshotHtfUrl = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  onExitScreenshotSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.screenshotExitUrl = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  toggleSmcTag(tag: string): void {
    const current = this.Trade.Confluences || '';
    if (current.includes(tag)) {
      this.Trade.Confluences = current
        .replace(tag, '')
        .replace(/,\s*,/g, ',')
        .replace(/^,\s*|,\s*$/g, '')
        .trim();
    } else {
      this.Trade.Confluences = current ? `${current}, ${tag}` : tag;
    }
  }

  hasSmcTag(tag: string): boolean {
    return (this.Trade.Confluences || '').includes(tag);
  }

  toggleMistakeTag(tag: string): void {
    const current = this.Trade.MistakeTags || '';
    if (current.includes(tag)) {
      this.Trade.MistakeTags = current
        .replace(tag, '')
        .replace(/,\s*,/g, ',')
        .replace(/^,\s*|,\s*$/g, '')
        .trim();
    } else {
      this.Trade.MistakeTags = current ? `${current}, ${tag}` : tag;
    }
  }

  hasMistakeTag(tag: string): boolean {
    return (this.Trade.MistakeTags || '').includes(tag);
  }

  openAllScreenshotsLightbox(t: any): void {
    const imgs: any[] = [];
    if (t.ScreenshotUrl) {
      imgs.push({
        url: this.service.resolveImageUrl(t.ScreenshotUrl),
        title: `Trade #${t.PositionTicket || t.TradeId} - Entry Trigger (${t.Symbol})`,
      });
    }
    if (this.screenshotHtfUrl) {
      imgs.push({
        url: this.service.resolveImageUrl(this.screenshotHtfUrl),
        title: `Trade #${t.PositionTicket || t.TradeId} - HTF Setup Context (${t.Symbol})`,
      });
    }
    if (this.screenshotExitUrl) {
      imgs.push({
        url: this.service.resolveImageUrl(this.screenshotExitUrl),
        title: `Trade #${t.PositionTicket || t.TradeId} - Exit Management (${t.Symbol})`,
      });
    }
    if (imgs.length === 0 && t.ScreenshotUrl) {
      imgs.push({
        url: this.service.resolveImageUrl(t.ScreenshotUrl),
        title: `Trade #${t.PositionTicket || t.TradeId} - Execution Screenshot`,
      });
    }
    if (imgs.length > 0) {
      this.lightboxImages = imgs;
      this.lightboxIndex = 0;
      this.isLightboxOpen = true;
    }
  }

  openImageLightbox(
    url: string,
    title: string = 'Trade Execution Screenshot',
  ): void {
    if (!url) return;
    this.lightboxImages = [{ url: this.service.resolveImageUrl(url), title }];
    this.lightboxIndex = 0;
    this.isLightboxOpen = true;
  }

  public resolveImageUrl(url?: string | null): string {
    return this.service.resolveImageUrl(url);
  }

  saveTrade() {
    this.isSubmitted = true;
    if (this.formTrade && this.formTrade.invalid) {
      this.toastr.error('Please fill in all required trade fields!');
      return;
    }

    const selectedRiskIds = Object.keys(this.selectedRiskCriteria)
      .filter((k) => this.selectedRiskCriteria[+k])
      .map((k) => +k);
    const selectedTradeIds = Object.keys(this.selectedTradeCriteria)
      .filter((k) => this.selectedTradeCriteria[+k])
      .map((k) => +k);
    this.Trade.RiskChecklistJson = JSON.stringify(selectedRiskIds);
    this.Trade.TradeChecklistJson = JSON.stringify(selectedTradeIds);

    const payload = { ...this.Trade };
    const nullableNums = ['StopLoss', 'TakeProfit', 'ClosePrice', 'RMultiple'];
    for (const k of nullableNums) {
      if (payload[k] === '' || payload[k] === undefined) {
        payload[k] = null;
      } else if (payload[k] !== null) {
        payload[k] = Number(payload[k]);
      }
    }

    payload.UpdatedBy = this.staffLogin?.StaffLoginId || 1;
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(payload)).toString(),
    };

    this.dataLoading = true;
    this.service.saveTrade(obj).subscribe(
      (r1: any) => {
        if (r1.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Trade logged successfully!');
          this.isLogTradeOpen = false;
          this.getTradeList();
          this.resetForm();
        } else {
          this.toastr.error(r1.Message);
        }
        this.dataLoading = false;
      },
      () => {
        this.toastr.error('Error while saving trade');
        this.dataLoading = false;
      },
    );
  }

  deleteTrade(item: any) {
    if (!confirm(`Delete trade #${item.TradeId} (${item.Symbol})?`)) {
      return;
    }

    const obj: RequestModel = {
      request: this.localService
        .encrypt(JSON.stringify({ TradeId: item.TradeId }))
        .toString(),
    };

    this.dataLoading = true;
    this.service.deleteTrade(obj).subscribe(
      (r1: any) => {
        if (r1.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Trade deleted successfully!');
          this.getTradeList();
        } else {
          this.toastr.error(r1.Message);
        }
        this.dataLoading = false;
      },
      () => {
        this.toastr.error('Error while deleting trade');
        this.dataLoading = false;
      },
    );
  }

  getContractSize(symbol: string, accountId?: number): number {
    if (!symbol) return 100;
    const s = symbol
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

    const acc = (this.TradingAccountList || []).find(
      (a) => Number(a.TradingAccountId) === Number(accountId || this.Trade?.TradingAccountId || this.SelectedAccountId),
    );
    const brokerStr = String(acc?.Broker || '').toLowerCase();
    const isDelta =
      acc?.Provider === 'DeltaExchange' ||
      acc?.Platform === 'DeltaExchange' ||
      brokerStr.includes('delta');
    const isMini = brokerStr.includes('mini');

    if (isDelta) {
      if (s === 'XAUTUSD' || s === 'PAXGUSD' || s === 'BTCUSD') return 0.001;
      if (s === 'ETHUSD') return 0.01;
      if (s === 'SOLUSD') return 0.1;
      if (s === 'XRPUSD') return 10;
    }

    if (s.includes('XAUT') || s.includes('PAXG')) return 0.001;
    if (s.includes('XAU') || s.includes('GOLD')) return isMini ? 10 : 100;
    if (s.includes('XAG') || s.includes('SILVER')) return 5000;
    if (
      s.includes('BTC') ||
      s.includes('ETH') ||
      s.includes('SOL') ||
      s.includes('CRYPTO')
    )
      return 1;
    if (
      s.includes('US30') ||
      s.includes('NAS100') ||
      s.includes('SPX500') ||
      s.includes('GER30') ||
      s.includes('GER40') ||
      s.includes('DOW')
    )
      return 1;
    if (s.includes('MNQ')) return 2;
    if (s.includes('MES')) return 5;
    if (s.includes('MYM')) return 0.5;
    if (s.includes('MGC')) return 10;
    if (s === 'NQ') return 20;
    if (s === 'ES') return 50;
    if (s === 'YM') return 5;
    if (s === 'GC') return 100;
    if (s.length === 6) return 100000; // Standard Forex pairs (EURUSD, GBPUSD, USDJPY, etc.)
    return 100;
  }

  calculateTradeMetrics(): void {
    const sym = this.Trade.Symbol || 'XAUUSD';
    const cleanSym = sym.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const isBuy = Number(this.Trade.TradeType) === 1;
    const lots = Number(this.Trade.Volume) || 0;
    const entry = Number(this.Trade.OpenPrice) || 0;
    const exit = Number(this.Trade.ClosePrice) || 0;
    const sl = Number(this.Trade.StopLoss) || 0;
    const tp = Number(this.Trade.TakeProfit) || 0;
    const comm = Number(this.Trade.Commission) || 0;
    const swap = Number(this.Trade.Swap) || 0;

    const contractSize = this.getContractSize(sym, this.Trade.TradingAccountId);

    let grossPnL = 0;
    let netPnL = 0;

    // 1. Automatically calculate Profit / Loss if Entry, Exit, and Lots are present
    if (entry > 0 && exit > 0 && lots > 0) {
      const priceDiff = isBuy ? exit - entry : entry - exit;
      grossPnL = priceDiff * lots * contractSize;
      if (cleanSym.endsWith('JPY') && exit > 0) {
        grossPnL = grossPnL / exit;
      }
      netPnL = grossPnL - Math.abs(comm) + swap;
      this.Trade.NetProfit = Math.round(netPnL * 100) / 100;
    } else if (entry > 0 && lots > 0 && (!exit || exit <= 0)) {
      this.Trade.NetProfit = 0;
    }

    // 2. Automatically calculate Risk / Reward (R-Multiple)
    if (entry > 0 && sl > 0) {
      const riskPerUnit = Math.abs(entry - sl);
      if (riskPerUnit > 0) {
        if (exit > 0) {
          // Realized R:R based on actual exit price
          const rewardPerUnit = isBuy ? exit - entry : entry - exit;
          this.Trade.RMultiple =
            Math.round((rewardPerUnit / riskPerUnit) * 100) / 100;
        } else if (tp > 0) {
          // Planned Target R:R based on TP
          const targetPerUnit = isBuy ? tp - entry : entry - tp;
          this.Trade.RMultiple =
            Math.round((targetPerUnit / riskPerUnit) * 100) / 100;
        }
      }
    }

    // 3. Populate live preview metrics for the UI badge
    const riskDollar =
      entry > 0 && sl > 0 && lots > 0
        ? Math.round(Math.abs(entry - sl) * lots * contractSize * 100) / 100
        : 0;

    const rewardDollar =
      entry > 0 && tp > 0 && lots > 0
        ? Math.round(Math.abs(tp - entry) * lots * contractSize * 100) / 100
        : 0;

    const plannedRR =
      entry > 0 && sl > 0 && tp > 0 && Math.abs(entry - sl) > 0
        ? Math.round((Math.abs(tp - entry) / Math.abs(entry - sl)) * 100) / 100
        : 0;

    this.tradePreview = {
      contractSize,
      grossPnL: Math.round(grossPnL * 100) / 100,
      netPnL: Math.round(netPnL * 100) / 100,
      riskAmount: riskDollar,
      rewardAmount: rewardDollar,
      plannedRR,
      realizedRR: this.Trade.RMultiple || 0,
    };
  }

  // Alias for backward compatibility
  calculateAutoRMultiple(): void {
    this.calculateTradeMetrics();
  }

  getWinRate(): number {
    return this.TotalTrades > 0 ? +((this.WinCount / this.TotalTrades) * 100).toFixed(2) : 0;
  }

  onImportCompleted(count: number): void {
    this.getTradeList();
    this.getTradingAccounts();
  }

  syncMt5Account(): void {
    if (this.isSyncing) return;
    this.isSyncing = true;

    // Pick target account
    let targetAccount = this.TradingAccountList.find(
      (a) => a.TradingAccountId === this.SelectedAccountId,
    );
    if (!targetAccount && this.TradingAccountList.length > 0) {
      targetAccount = this.TradingAccountList[0];
    }

    const accNum = targetAccount ? targetAccount.AccountNumber : '264597';
    this.toastr.info(
      `Querying MT5 synchronizer for account #${accNum}...`,
      'MT5 Sync',
    );

    this.http.get<any>('http://127.0.0.1:8001/api/account-sync').subscribe({
      next: (res) => {
        this.isSyncing = false;
        if (!res || !res.success) {
          const errMsg =
            res?.error ||
            'MT5 account sync file not detected. Please attach MyTradeLab_Sync EA in MetaTrader 5.';
          this.toastr.warning(errMsg, 'MT5 Synchronizer');
          this.syncInfo = {
            broker: targetAccount?.Broker || 'FundedTraderMarkets',
            server: targetAccount?.ServerName || 'FundedTraderMarkets-Server',
            accountNumber: accNum,
            error: errMsg,
          };
          $('#modalJournalSyncInstructions').modal('show');
          return;
        }

        const mt5Account = res.account;
        const matchedTrades = res.matchedTrades || [];

        // Find or verify matching account in database
        let matchedDbAccount = this.TradingAccountList.find(
          (a) => String(a.AccountNumber) === String(mt5Account.login),
        );
        if (!matchedDbAccount && targetAccount) {
          matchedDbAccount = targetAccount;
        }

        if (!matchedDbAccount) {
          this.toastr.warning(
            `Account #${mt5Account.login} not found in Trading Accounts. Please add it first.`,
            'Account Missing',
          );
          return;
        }

        // Update balance and equity on target account
        const updatedAccount = {
          ...matchedDbAccount,
          CurrentBalance:
            mt5Account.balance !== undefined
              ? mt5Account.balance
              : matchedDbAccount.CurrentBalance,
          CurrentEquity:
            mt5Account.equity !== undefined
              ? mt5Account.equity
              : matchedDbAccount.CurrentEquity,
          ServerName:
            mt5Account.server ||
            matchedDbAccount.ServerName ||
            'FundedTraderMarkets-Server',
          Broker:
            mt5Account.broker ||
            matchedDbAccount.Broker ||
            'FundedTraderMarkets',
        };

        const saveObj: RequestModel = {
          request: this.localService
            .encrypt(JSON.stringify(updatedAccount))
            .toString(),
        };

        this.service.saveTradingAccount(saveObj).subscribe(() => {
          if (matchedTrades.length > 0) {
            const bulkPayload = {
              TradingAccountId: matchedDbAccount!.TradingAccountId,
              Trades: matchedTrades.map((t: any) => ({
                TradingAccountId: matchedDbAccount!.TradingAccountId,
                Symbol: t.symbol,
                TradeType: t.tradeType,
                Volume: t.volume,
                OpenPrice: t.openPrice,
                ClosePrice: t.closePrice,
                OpenTime: t.openTime,
                CloseTime: t.closeTime,
                StopLoss: t.stopLoss,
                TakeProfit: t.takeProfit,
                Commission: t.commission,
                Swap: t.swap,
                NetProfit: t.netProfit,
                Notes: t.formattedNotes,
                SetupStrategy: 'MT5 Automated Sync',
                SessionName: 'FundedTraderMarkets',
                Status: 1,
              })),
            };

            const bulkObj: RequestModel = {
              request: this.localService
                .encrypt(JSON.stringify(bulkPayload))
                .toString(),
            };

            this.service
              .bulkImportTrades(bulkObj)
              .subscribe((importRes: any) => {
                const imported = importRes?.ImportedCount ?? 0;
                const duplicates = importRes?.DuplicateCount ?? 0;
                this.toastr.success(
                  `Account #${mt5Account.login} (${mt5Account.server}): ${imported} new trade(s) ingested, ${duplicates} duplicate(s) reconciled. Balance: $${mt5Account.balance}`,
                  'Sync Succeeded',
                );
                this.getTradeList();
                this.getTradingAccounts();
              });
          } else {
            this.toastr.success(
              `Account #${mt5Account.login} (${mt5Account.server}) synchronized. Balance: $${mt5Account.balance}. 0 new closed trades found.`,
              'Sync Succeeded',
            );
            this.getTradingAccounts();
          }
        });
      },
      error: () => {
        this.isSyncing = false;
        this.toastr.error(
          'Could not connect to MT5 Local Companion at http://127.0.0.1:8001. Ensure companion service is running.',
          'Companion Offline',
        );
      },
    });
  }

  openTradeDetailsModal(item: any): void {
    this.selectedTradeDetails = item;
    this.dealBreakdownList = [];
    if (item.ExitDetailsJson) {
      try {
        const parsed = JSON.parse(item.ExitDetailsJson);
        if (Array.isArray(parsed)) {
          this.dealBreakdownList = parsed.map((d: any) => ({
            ...d,
            DealTicket: d.DealTicket || d.OrderId || d.Id || '-',
            EntryType:
              d.EntryType ||
              (Number(d.RealizedPnl || 0) !== 0 ? 'OUT' : 'IN'),
            DealType:
              d.DealType || (d.Side ? String(d.Side).toUpperCase() : '-'),
            Volume: d.Volume != null ? d.Volume : d.Size,
            Profit: d.Profit != null ? d.Profit : (d.RealizedPnl ?? 0),
            Commission: d.Commission != null ? d.Commission : (d.Fee ?? 0),
            Swap: d.Swap ?? 0,
            Comment:
              d.Comment ||
              (d.Role ? `Order ${d.OrderId || ''} (${d.Role})`.trim() : '--'),
          }));
        }
      } catch {
        this.dealBreakdownList = [];
      }
    }
    $('#modalTradeDetails').modal('show');
  }

  // =========================================================================
  // FTM JOURNAL OVERVIEW CALENDAR & METRICS ENGINE
  // =========================================================================

  get currentFtmMonthLabel(): string {
    return `${this.monthLabels[this.currentMonth]} ${this.currentYear}`;
  }

  prevFtmMonth(): void {
    if (this.currentMonth === 0) {
      this.currentMonth = 11;
      this.currentYear--;
    } else {
      this.currentMonth--;
    }
    this.rebuildFtmOverview();
  }

  nextFtmMonth(): void {
    if (this.currentMonth === 11) {
      this.currentMonth = 0;
      this.currentYear++;
    } else {
      this.currentMonth++;
    }
    this.rebuildFtmOverview();
  }

  goToCurrentFtmMonth(): void {
    const now = new Date();
    this.currentYear = now.getFullYear();
    this.currentMonth = now.getMonth();
    this.rebuildFtmOverview();
  }

  setJournalView(v: 'overview' | 'log'): void {
    this.journalView = v;
    if (v === 'overview') {
      this.rebuildFtmOverview();
    }
  }

  openDayTradesModal(day: any): void {
    if (!day || !day.hasTrades) return;
    this.selectedDayTradesDetail = day;
    this.showDayModal = true;
  }

  closeDayTradesModal(): void {
    this.showDayModal = false;
    this.selectedDayTradesDetail = null;
  }

  rebuildFtmOverview(): void {
    // 1. Filter to completed closed trades consistently with Dashboard
    let trades = (this.TradeList || []).filter((t) => this.isCompletedTrade(t));
    if (Number(this.SelectedAccountId) > 0) {
      trades = trades.filter(
        (t) => Number(t.TradingAccountId) === Number(this.SelectedAccountId),
      );
    }

    // 2. Filter trades in current month
    const tradesInMonth = trades.filter((t) => {
      const dt = new Date(this.getTradeDisplayTime(t.CloseTime || t.OpenTime, t.Source));
      return (
        !isNaN(dt.getTime()) &&
        dt.getFullYear() === this.currentYear &&
        dt.getMonth() === this.currentMonth
      );
    });
    this.currentMonthTrades = tradesInMonth;

    let totalMonthPnL = 0;
    let grossWin = 0;
    let grossLoss = 0;
    let totalFees = 0;
    let wins = 0;
    let losses = 0;

    const dayTotalsMap = new Map<
      string,
      {
        pnl: number;
        count: number;
        wins: number;
        losses: number;
        trades: any[];
      }
    >();

    for (const t of tradesInMonth) {
      const pnl = Number(t.NetProfit || 0);
      const isDelta = String(t.Source || '').toLowerCase() === 'deltaexchange';
      const commAbs = Math.abs(Number(t.Commission || 0));
      const feeAbs = Math.abs(Number(t.Fee || 0));
      const fee = isDelta
        ? (feeAbs > 0 ? feeAbs : commAbs)
        : (commAbs + feeAbs);

      totalMonthPnL += pnl;
      totalFees += fee;

      if (pnl > 0) {
        wins++;
        grossWin += pnl;
      } else if (pnl < 0) {
        losses++;
        grossLoss += Math.abs(pnl);
      }

      const dayKey = this.getTradeDateKey(t.CloseTime || t.OpenTime, t.Source);
      if (!dayKey) continue;
      if (!dayTotalsMap.has(dayKey)) {
        dayTotalsMap.set(dayKey, {
          pnl: 0,
          count: 0,
          wins: 0,
          losses: 0,
          trades: [],
        });
      }
      const entry = dayTotalsMap.get(dayKey)!;
      entry.pnl = +(entry.pnl + pnl).toFixed(2);
      entry.count++;
      if (pnl > 0) entry.wins++;
      else if (pnl < 0) entry.losses++;
      entry.trades.push(t);
    }

    const tCount = tradesInMonth.length;
    const wr = tCount > 0 ? +((wins / tCount) * 100).toFixed(2) : 0;
    const pf =
      grossLoss > 0
        ? +(grossWin / grossLoss).toFixed(2)
        : grossWin > 0
          ? 99.99
          : 0;
    const avgW = wins > 0 ? +(grossWin / wins).toFixed(2) : 0;
    const avgL = losses > 0 ? -(grossLoss / losses).toFixed(2) : 0;
    const avgRatio =
      Math.abs(avgL) > 0 ? +(avgW / Math.abs(avgL)).toFixed(2) : 0;
    const exp = tCount > 0 ? +(totalMonthPnL / tCount).toFixed(2) : 0;

    // Day Streak & Trade Streak
    let tradeStreak = 0;
    const sortedTrades = [...tradesInMonth].sort(
      (a, b) =>
        new Date(this.getTradeDisplayTime(a.CloseTime || a.OpenTime, a.Source)).getTime() -
        new Date(this.getTradeDisplayTime(b.CloseTime || b.OpenTime, b.Source)).getTime(),
    );
    for (let i = sortedTrades.length - 1; i >= 0; i--) {
      const p = Number(sortedTrades[i].NetProfit || 0);
      if (p > 0) tradeStreak++;
      else break;
    }

    let dayStreak = 0;
    const sortedDayKeys = Array.from(dayTotalsMap.keys()).sort();
    for (let i = sortedDayKeys.length - 1; i >= 0; i--) {
      if (dayTotalsMap.get(sortedDayKeys[i])!.pnl > 0) dayStreak++;
      else break;
    }

    this.ftmMetrics = {
      netPnL: +totalMonthPnL.toFixed(2),
      tradesThisMonth: tCount,
      totalFees: +totalFees.toFixed(2),
      winRate: wr,
      wins,
      losses,
      profitFactor: pf,
      grossProfit: +grossWin.toFixed(2),
      grossLoss: +grossLoss.toFixed(2),
      avgWinLossRatio: avgRatio,
      avgWin: avgW,
      avgLoss: Math.abs(avgL),
      expectancy: exp,
      dayStreak: `${dayStreak}W`,
      tradeStreak: `${tradeStreak}W`,
    };

    // 3. Generate Sparkline SVG Paths
    this.buildSparkline(sortedTrades);

    // 4. Build Calendar Weeks (Sunday to Saturday + Week Summary)
    this.buildCalendarWeeksGrid(dayTotalsMap);
  }

  private buildSparkline(trades: any[]): void {
    if (!trades || trades.length === 0) {
      this.sparklinePolyline = '0,20 180,20';
      this.sparklinePolygon = '0,40 0,20 180,20 180,40';
      return;
    }

    let running = 0;
    const values: number[] = [0];
    for (const t of trades) {
      running += Number(t.NetProfit || 0);
      values.push(running);
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min === 0 ? 1 : max - min;
    const w = 180;
    const h = 38;

    const points: string[] = [];
    for (let i = 0; i < values.length; i++) {
      const x = Math.round((i / (values.length - 1)) * w);
      const y = Math.round(h - 4 - ((values[i] - min) / span) * (h - 10));
      points.push(`${x},${y}`);
    }

    this.sparklinePolyline = points.join(' ');
    this.sparklinePolygon = `0,${h} ${this.sparklinePolyline} ${w},${h}`;
  }

  private buildCalendarWeeksGrid(
    dayMap: Map<
      string,
      {
        pnl: number;
        count: number;
        wins: number;
        losses: number;
        trades: any[];
      }
    >,
  ): void {
    const today = new Date();
    const firstDay = new Date(this.currentYear, this.currentMonth, 1);
    const lastDay = new Date(this.currentYear, this.currentMonth + 1, 0);

    // Sunday = 0, Saturday = 6
    const startDayOfWeek = firstDay.getDay(); // Sunday is 0
    const prevMonthLastDate = new Date(
      this.currentYear,
      this.currentMonth,
      0,
    ).getDate();

    const allCells: any[] = [];

    // Prepend days from previous month
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dNum = prevMonthLastDate - i;
      const d = new Date(this.currentYear, this.currentMonth - 1, dNum);
      allCells.push(this.createFtmCalendarDay(d, false, today, dayMap));
    }

    // Current month days
    for (let i = 1; i <= lastDay.getDate(); i++) {
      const d = new Date(this.currentYear, this.currentMonth, i);
      allCells.push(this.createFtmCalendarDay(d, true, today, dayMap));
    }

    // Trailing days from next month
    const remainder = (7 - (allCells.length % 7)) % 7;
    for (let i = 1; i <= remainder; i++) {
      const d = new Date(this.currentYear, this.currentMonth + 1, i);
      allCells.push(this.createFtmCalendarDay(d, false, today, dayMap));
    }

    // Slice into rows of 7 days and compute Week Summary column
    const weeks: any[] = [];
    for (let i = 0; i < allCells.length; i += 7) {
      const weekDays = allCells.slice(i, i + 7);
      let weekNetPnL = 0;
      let weekTrades = 0;

      for (const d of weekDays) {
        if (d.isCurrentMonth && d.hasTrades) {
          weekNetPnL += d.dailyPnL;
          weekTrades += d.tradeCount;
        }
      }

      weeks.push({
        days: weekDays,
        weekSummary: {
          hasTrades: weekTrades > 0,
          pnl: +weekNetPnL.toFixed(2),
          trades: weekTrades,
        },
      });
    }

    this.calendarWeeks = weeks;
  }

  private createFtmCalendarDay(
    date: Date,
    isCurrentMonth: boolean,
    today: Date,
    dayMap: Map<string, any>,
  ): any {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${d}`;

    const entry = dayMap.get(key);
    const hasTrades = !!entry && entry.count > 0;
    const isToday =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();

    const dailyPnL = hasTrades ? +entry.pnl.toFixed(2) : 0;
    const tradeCount = hasTrades ? entry.count : 0;
    const winRate =
      hasTrades && tradeCount > 0
        ? Math.round((entry.wins / tradeCount) * 100)
        : 0;

    return {
      date,
      dateKey: key,
      dayNumber: date.getDate(),
      isCurrentMonth,
      isToday,
      hasTrades,
      dailyPnL,
      tradeCount,
      winRate,
      trades: hasTrades ? entry.trades : [],
    };
  }

  getFilteredTrades(): any[] {
    return (this.TradeList || []).filter((t) => {
      if (this.filterStatus === 'CLOSED' && !this.isCompletedTrade(t)) {
        return false;
      }
      if (this.filterStatus === 'OPEN' && !this.isOpenTrade(t)) {
        return false;
      }
      if (this.filterStatus === 'PARTIAL' && !this.isPartiallyClosedTrade(t)) {
        return false;
      }
      if (this.filterStatus === 'INCOMPLETE' && !this.isIncompleteTrade(t)) {
        return false;
      }
      if (
        this.SelectedAccountId &&
        Number(this.SelectedAccountId) > 0 &&
        Number(t.TradingAccountId) !== Number(this.SelectedAccountId)
      ) {
        return false;
      }
      if (this.SearchSymbol && this.SearchSymbol.trim() !== '') {
        const q = this.SearchSymbol.trim().toUpperCase();
        const hay = [
          t.Symbol || '',
          t.SetupStrategy || '',
          t.Notes || '',
          String(t.PositionTicket || ''),
          String(t.TicketId || ''),
          String(t.TradeId || ''),
        ]
          .join(' ')
          .toUpperCase();
        if (!hay.includes(q)) return false;
      }
      if (
        this.filterTradeType &&
        Number(this.filterTradeType) > 0 &&
        Number(t.TradeType) !== Number(this.filterTradeType)
      ) {
        return false;
      }
      if (
        this.filterSource &&
        this.filterSource !== '' &&
        (t.Source || 'Manual').toLowerCase() !== this.filterSource.toLowerCase()
      ) {
        return false;
      }
      if (this.filterProfitLoss === 'WIN' && Number(t.NetProfit || 0) <= 0) return false;
      if (this.filterProfitLoss === 'LOSS' && Number(t.NetProfit || 0) >= 0) return false;
      if (this.filterProfitLoss === 'BE' && Number(t.NetProfit || 0) !== 0) return false;

      if (this.filterStartDate || this.filterEndDate) {
        const tradeDateKey = this.getTradeDateKey(t.CloseTime || t.OpenTime, t.Source);
        if (!tradeDateKey) return false;
        if (this.filterStartDate && tradeDateKey < this.filterStartDate) return false;
        if (this.filterEndDate && tradeDateKey > this.filterEndDate) return false;
      }

      if (
        this.filterModel &&
        this.filterModel !== '' &&
        (t.SetupStrategy || 'Discretionary') !== this.filterModel
      )
        return false;
      if (
        this.filterProtocol &&
        this.filterProtocol !== '' &&
        (t.Protocol || '') !== this.filterProtocol
      )
        return false;

      return true;
    });
  }

  // =========================================================================
  // GEMINI AI TRADE ANALYSIS & BEHAVIORAL COACH
  // =========================================================================

  openAiReviewModal(trade: any): void {
    this.selectedAiTrade = trade;
    this.aiReviewResult = null;
    $('#modalAiCoachReview').modal('show');
    this.runGeminiAiReview(trade.TradeId);
  }

  runGeminiAiReview(tradeId: number): void {
    if (!tradeId || tradeId <= 0) return;
    this.aiReviewLoading = true;
    this.aiReviewTradeId = tradeId;

    this.service.analyzeTradeWithGemini(tradeId).subscribe({
      next: (res: any) => {
        this.aiReviewLoading = false;
        if (res && res.Success && res.Review) {
          this.aiReviewResult = res.Review;

          // Auto-tagging: Update the trade row in memory so the table reflects new AI tags immediately
          if (this.selectedAiTrade) {
            this.selectedAiTrade.MistakeTags = res.Review.MistakeTags;
          }
          const target = this.TradeList.find((t) => t.TradeId === tradeId);
          if (target) {
            target.MistakeTags = res.Review.MistakeTags;
          }

          this.toastr.success(
            `Playbook score: ${res.Review.PlaybookAdherenceScore}% (${res.Review.ExecutionRating})`,
            'Gemini AI Review Complete',
          );
        } else {
          this.toastr.warning(
            res?.Message || 'AI analysis did not return review data.',
            'AI Review',
          );
        }
      },
      error: (err: any) => {
        this.aiReviewLoading = false;
        const msg =
          err?.error?.Message ||
          err?.message ||
          'Could not complete AI review. Verify backend configuration.';
        this.toastr.error(msg, 'AI Review Error');
      },
    });
  }

  openWeeklyDebriefModal(): void {
    this.weeklyDebriefLoading = true;
    this.weeklyDebriefResult = null;
    $('#modalWeeklyDebrief').modal('show');

    this.service.getWeeklyDebrief().subscribe({
      next: (res: any) => {
        this.weeklyDebriefLoading = false;
        if (res && res.Success && res.Debrief) {
          this.weeklyDebriefResult = res.Debrief;
        } else {
          this.toastr.warning(
            res?.Message || 'Could not compile weekly debrief.',
            'Weekly Debrief',
          );
        }
      },
      error: (err: any) => {
        this.weeklyDebriefLoading = false;
        const msg =
          err?.error?.Message ||
          err?.message ||
          'Failed to load weekly debrief.';
        this.toastr.error(msg, 'Debrief Error');
      },
    });
  }

  getTradeDisplayTime(dateVal: any, source?: string): any {
    if (!dateVal) return dateVal;
    if (typeof dateVal !== 'string') return dateVal;
    const isUtcSource = source === 'DeltaExchange' || source === 'MetaApi';
    const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(dateVal.trim());
    if (isUtcSource && !hasTz) {
      return `${dateVal.trim()}Z`;
    }
    return dateVal;
  }

  getDisplayMistakeTags(trade: any): string[] {
    const rawTags = this.splitMistakeTags(trade?.MistakeTags || '');
    const isDelta = trade?.Source === 'DeltaExchange';
    const rMult = trade?.RMultiple;

    const cleaned = rawTags.filter((tag) => {
      if (tag.toUpperCase() === 'OVERLEVERAGED' && isDelta && (rMult === null || rMult === undefined || Number(rMult) > -2)) {
        return false;
      }
      return true;
    });

    if (cleaned.length > 0) return cleaned;

    // Derive honest execution behavior automatically when no tag is saved
    const net = Number(trade?.NetProfit || 0);
    const hasSl = Number(trade?.StopLoss || 0) > 0;
    const hasTp = Number(trade?.TakeProfit || 0) > 0;

    if (rMult !== null && rMult !== undefined && Number(rMult) <= -2) {
      return ['OVERLEVERAGED'];
    }
    if (net > 0 && hasSl && hasTp) {
      return ['SL_TP_DISCIPLINED'];
    }
    if (hasSl && net >= 0) {
      return ['SL_PROTECTED'];
    }
    if (net > 0) {
      return ['DISCIPLINED'];
    }
    if (net < 0 && !hasSl) {
      return ['NO_STOP_LOSS'];
    }
    if (net < 0) {
      return ['CONTROLLED_LOSS'];
    }
    return [];
  }

  splitMistakeTags(tagsString: string): string[] {
    if (!tagsString || typeof tagsString !== 'string') return [];
    return tagsString
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  getMistakeTagClass(tag: string): string {
    const upper = (tag || '').toUpperCase();
    if (
      upper === 'FOMO' ||
      upper === 'REVENGE_TRADING' ||
      upper === 'OVERLEVERAGED' ||
      upper === 'CHASED_ENTRY'
    ) {
      return 'badge-mistake-red';
    }
    if (
      upper === 'NO_STOP_LOSS' ||
      upper === 'PREMATURE_EXIT' ||
      upper === 'MOVED_SL' ||
      upper === 'EARLY_ENTRY' ||
      upper === 'LATE_EXIT'
    ) {
      return 'badge-mistake-amber';
    }
    if (
      upper === 'DISCIPLINED' ||
      upper === 'PLAYBOOK_COMPLIANT' ||
      upper === 'SL_PROTECTED' ||
      upper === 'SL_TP_DISCIPLINED'
    ) {
      return 'badge-mistake-green';
    }
    return 'badge-mistake-default';
  }

  getScoreGaugeColor(score: number): string {
    if (score >= 85) return '#00D6A3'; // Institutional Green
    if (score >= 70) return '#38BDF8'; // Blue
    if (score >= 50) return '#F59E0B'; // Amber
    return '#EF4444'; // Red
  }
}
