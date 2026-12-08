import { Component, OnInit } from '@angular/core';
import { ExcursionItem, JournalAnalyticsService } from './services/journal-analytics.service';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';

@Component({
  selector: 'app-journal-analytics',
  templateUrl: './journal-analytics.component.html',
  styleUrls: ['./journal-analytics.component.scss']
})
export class JournalAnalyticsComponent implements OnInit {
  public excursions: ExcursionItem[] = [];
  public monteCarloData: any = null;
  public economicEvents: any[] = [];
  public hasEconomicWarning: boolean = false;
  public economicWarningMessage: string = '';

  public showChecklistModal: boolean = false;
  public isDisciplineApproved: boolean = false;
  public isLoading: boolean = true;

  public tradingAccounts: any[] = [];
  public activeTradingAccountId: number = 0; // 0 = Consolidated All Accounts
  public activeScreenshotModalUrl: string | null = null;

  public readonly availableMistakeTags: string[] = [
    'None', 'FOMO', 'Revenge Trading', 'Moved Stop Loss', 'Overleveraged', 'Early Exit', 'Chased Entry'
  ];

  constructor(
    private analyticsService: JournalAnalyticsService,
    private appService: AppService,
    private localService: LocalService
  ) {}

  ngOnInit(): void {
    this.loadAccounts();
  }

  public loadAccounts(): void {
    const req = {
      request: this.localService.encrypt(JSON.stringify({ Status: 1 })).toString()
    };
    this.appService.getTradingAccountList(req).subscribe({
      next: (res: any) => {
        if (res && res.TradingAccountList && res.TradingAccountList.length > 0) {
          this.tradingAccounts = res.TradingAccountList;
          this.activeTradingAccountId = this.tradingAccounts[0].TradingAccountId;
        }
        this.loadData();
      },
      error: () => {
        this.loadData();
      }
    });
  }

  public onAccountChange(): void {
    this.loadData();
  }

  public onMistakeTagChanged(trade: any, newTag: string): void {
    trade.mistakeTag = newTag;
    if (newTag === 'FOMO' || newTag === 'Revenge Trading') {
      trade.emotionalState = newTag.includes('FOMO') ? 'FOMO' : 'Revenge';
    }
    if (trade.tradeId > 0) {
      this.analyticsService.updateTradeTags(trade.tradeId, newTag).subscribe({
        next: () => {},
        error: () => {}
      });
    }
  }

  public onFileSelected(event: any, trade: any): void {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const base64Url = reader.result as string;
      (trade as any).screenshotUrl = base64Url;

      if (trade.tradeId > 0) {
        this.analyticsService.uploadScreenshot(trade.tradeId, base64Url).subscribe({
          next: () => {},
          error: () => {}
        });
      }
    };
    reader.readAsDataURL(file);
  }

  public viewScreenshot(url: string): void {
    this.activeScreenshotModalUrl = url;
  }

  public closeScreenshotModal(): void {
    this.activeScreenshotModalUrl = null;
  }

  public loadData(): void {
    this.isLoading = true;

    // 1. Load Economic Calendar
    this.analyticsService.getEconomicCalendar().subscribe({
      next: (res: any) => {
        if (res && res.Success) {
          this.economicEvents = res.Events || [];
          this.hasEconomicWarning = res.HasActiveWarning;
          this.economicWarningMessage = res.Warning || '';
        }
      },
      error: () => {}
    });

    // 2. Load Monte Carlo Simulation
    this.analyticsService.getMonteCarloSimulation({
      TradingAccountId: this.activeTradingAccountId,
      StartingBalance: 10000,
      Permutations: 10000,
      MaxDrawdownThresholdPct: 10.0,
      DailyLossLimitPct: 5.0
    }).subscribe({
      next: (res: any) => {
        if (res && res.Success) {
          this.monteCarloData = res.Data;
        }
      },
      error: () => {}
    });

    // 3. Load MAE / MFE Excursions
    this.analyticsService.getExcursions(this.activeTradingAccountId).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res && res.Success && res.Excursions && res.Excursions.length > 0) {
          this.excursions = res.Excursions.map((e: any) => ({
            tradeId: e.TradeId || e.tradeId,
            ticketId: e.TicketId || e.ticketId,
            symbol: e.Symbol || e.symbol,
            tradeType: e.TradeType || e.tradeType,
            volume: e.Volume || e.volume,
            openPrice: e.OpenPrice || e.openPrice,
            closePrice: e.ClosePrice || e.closePrice,
            openTime: e.OpenTime || e.openTime,
            closeTime: e.CloseTime || e.closeTime,
            OpenTime: e.OpenTime || e.openTime,
            CloseTime: e.CloseTime || e.closeTime,
            netProfit: e.NetProfit !== undefined ? e.NetProfit : e.netProfit,
            rMultiple: e.RMultiple !== undefined ? e.RMultiple : e.rMultiple,
            mfePips: e.MfePips !== undefined ? e.MfePips : e.mfePips,
            maePips: e.MaePips !== undefined ? e.MaePips : e.maePips,
            sessionName: e.SessionName || e.sessionName || 'New York',
            setupStrategy: e.SetupStrategy || e.setupStrategy || 'SMC Liquidity',
            emotionalState: e.EmotionalState || e.emotionalState || 'Calm',
            mistakeTag: e.MistakeTag || e.mistakeTag || 'None',
            screenshotUrl: e.ScreenshotUrl || e.screenshotUrl
          }));
        } else {
          this.loadTradesFromAppService();
        }
      },
      error: () => {
        this.loadTradesFromAppService();
      }
    });
  }

  private loadTradesFromAppService(): void {
    const req = {
      request: this.localService.encrypt(JSON.stringify({
        TradeId: 0,
        TradingAccountId: this.activeTradingAccountId,
        Status: 0
      })).toString()
    };
    this.appService.getTradeList(req).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res && res.TradeList && res.TradeList.length > 0) {
          const closed = res.TradeList.filter((t: any) => t.ClosePrice != null && (t.IsIncomplete == null || t.IsIncomplete === false || t.IsIncomplete === 0));
          this.excursions = closed.map((t: any) => {
            const isLong = t.TradeType === 1 || t.TradeType === 'BUY';
            const open = Number(t.OpenPrice || 0);
            const close = Number(t.ClosePrice || open);
            const sl = t.StopLoss ? Number(t.StopLoss) : (isLong ? open * 0.995 : open * 1.005);
            const tp = t.TakeProfit ? Number(t.TakeProfit) : (isLong ? open * 1.01 : open * 0.99);
            const mfePrice = isLong ? Math.max(close, tp) : Math.min(close, tp);
            const maePrice = isLong ? Math.min(close, sl) : Math.max(close, sl);
            return {
              tradeId: t.TradeId,
              ticketId: t.PositionTicket || t.TicketId || t.TradeId,
              symbol: t.Symbol,
              tradeType: isLong ? 'BUY' : 'SELL',
              volume: t.Volume,
              openPrice: open,
              closePrice: close,
              openTime: t.OpenTime,
              closeTime: t.CloseTime || t.OpenTime,
              OpenTime: t.OpenTime,
              CloseTime: t.CloseTime || t.OpenTime,
              netProfit: Number(t.NetProfit || 0),
              rMultiple: Number(t.RMultiple || 0),
              mfePips: Math.round(Math.abs(mfePrice - open) * 10 * 10) / 10,
              maePips: Math.round(Math.abs(open - maePrice) * 10 * 10) / 10,
              sessionName: t.SessionName || 'Asian Session',
              setupStrategy: t.SetupStrategy || 'Institutional MT5',
              emotionalState: 'Calm',
              mistakeTag: t.MistakeTags || 'None',
              screenshotUrl: t.ScreenshotUrl
            };
          });
        } else {
          this.excursions = this.generateSampleExcursions();
        }
      },
      error: () => {
        this.isLoading = false;
        this.excursions = this.generateSampleExcursions();
      }
    });
  }

  public openChecklistModal(): void {
    this.showChecklistModal = true;
  }

  public onChecklistCompleted(approved: boolean): void {
    this.isDisciplineApproved = approved;
    this.showChecklistModal = false;
  }

  private generateSampleExcursions(): ExcursionItem[] {
    return [
      {
        tradeId: 101,
        ticketId: '264597_01',
        symbol: 'XAUUSD',
        tradeType: 'BUY',
        volume: 0.5,
        openPrice: 2730.50,
        closePrice: 2742.10,
        openTime: '2026-10-31T09:15:00',
        closeTime: '2026-10-31T10:30:00',
        OpenTime: '2026-10-31T09:15:00',
        CloseTime: '2026-10-31T10:30:00',
        netProfit: 580.00,
        rMultiple: 2.32,
        mfePips: 142.5,
        maePips: 18.0,
        sessionName: 'London',
        setupStrategy: 'Order Block Sweep',
        emotionalState: 'Calm',
        mistakeTag: 'None'
      },
      {
        tradeId: 102,
        ticketId: '264597_02',
        symbol: 'XAUUSD',
        tradeType: 'SELL',
        volume: 0.5,
        openPrice: 2745.00,
        closePrice: 2738.50,
        openTime: '2026-10-30T14:00:00',
        closeTime: '2026-10-30T15:20:00',
        OpenTime: '2026-10-30T14:00:00',
        CloseTime: '2026-10-30T15:20:00',
        netProfit: 325.00,
        rMultiple: 1.65,
        mfePips: 85.0,
        maePips: 24.0,
        sessionName: 'New York',
        setupStrategy: 'FVG Retest',
        emotionalState: 'Confident',
        mistakeTag: 'None'
      },
      {
        tradeId: 103,
        ticketId: '264597_03',
        symbol: 'BTCUSD',
        tradeType: 'BUY',
        volume: 0.2,
        openPrice: 68500.00,
        closePrice: 68100.00,
        openTime: '2026-10-29T02:30:00',
        closeTime: '2026-10-29T04:15:00',
        OpenTime: '2026-10-29T02:30:00',
        CloseTime: '2026-10-29T04:15:00',
        netProfit: -200.00,
        rMultiple: -1.00,
        mfePips: 120.0,
        maePips: 400.0,
        sessionName: 'Asian',
        setupStrategy: 'Breakout',
        emotionalState: 'FOMO',
        mistakeTag: 'Chased Entry'
      },
      {
        tradeId: 104,
        ticketId: '264597_04',
        symbol: 'XAUUSD',
        tradeType: 'BUY',
        volume: 0.5,
        openPrice: 2725.00,
        closePrice: 2735.00,
        openTime: '2026-10-28T08:45:00',
        closeTime: '2026-10-28T09:30:00',
        OpenTime: '2026-10-28T08:45:00',
        CloseTime: '2026-10-28T09:30:00',
        netProfit: 500.00,
        rMultiple: 2.00,
        mfePips: 160.0,
        maePips: 32.0,
        sessionName: 'London',
        setupStrategy: 'Liquidity Sweep',
        emotionalState: 'Calm',
        mistakeTag: 'None'
      },
      {
        tradeId: 105,
        ticketId: '264597_05',
        symbol: 'EURUSD',
        tradeType: 'SELL',
        volume: 1.0,
        openPrice: 1.0850,
        closePrice: 1.0865,
        openTime: '2026-10-27T13:10:00',
        closeTime: '2026-10-27T14:40:00',
        OpenTime: '2026-10-27T13:10:00',
        CloseTime: '2026-10-27T14:40:00',
        netProfit: -150.00,
        rMultiple: -1.00,
        mfePips: 15.0,
        maePips: 30.0,
        sessionName: 'New York',
        setupStrategy: 'Trend Continuation',
        emotionalState: 'Revenge',
        mistakeTag: 'Oversized'
      }
    ];
  }
}
