import { Component, OnDestroy, OnInit } from '@angular/core';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { ToastrService } from 'ngx-toastr';

export type AiWorkspaceTab =
  | 'live'
  | 'brain'
  | 'scanner'
  | 'validator'
  | 'guardian'
  | 'setups'
  | 'learning'
  | 'comparison';

@Component({
  selector: 'app-ai-trader-workspace',
  templateUrl: './ai-trader-workspace.component.html',
  styleUrls: ['./ai-trader-workspace.component.css']
})
export class AiTraderWorkspaceComponent implements OnInit, OnDestroy {
  activeTab: AiWorkspaceTab = 'brain';
  isLoading: boolean = false;
  errorMessage: string = '';

  tradingAccounts: any[] = [];
  selectedAccountId: number = 0;
  strategies: any[] = [];
  safetyStatus: any = {
    IsExecutionProhibited: true,
    IsBrokerReadOnly: true,
    AutoOrderPlacementEnabled: false,
    AutoStrategyModificationEnabled: false
  };

  // Phase 10: Live AI Intelligence Hub
  liveSnapshot: any = null;
  liveSymbol: string = 'XAUUSD';
  liveTimeframe: string = 'M15';
  requireFreshFeed: boolean = false;
  autoLivePoll: boolean = false;
  private livePollTimer: any = null;

  // Module 1: Personal Trading Brain
  brainProfile: any = null;

  // Module 2: Independent Market Scanner
  scanTimeframe: string = 'M15';
  scanSymbolsText: string = 'XAUUSD, BTCUSD, ETHUSD, EURUSD, GBPUSD, USDJPY';
  marketScanResult: any = null;

  // Module 4 & 5: Setup Validator & Risk Engine
  validatorForm: any = {
    Symbol: 'XAUUSD',
    Timeframe: 'M15',
    ProposedDirection: 'BUY',
    EntryPrice: null,
    StopLoss: null,
    TakeProfit: null,
    StrategyId: 0,
    AccountBalance: 10000,
    RiskPercent: 1.0,
    SetupNotes: ''
  };
  setupAnalysisResult: any = null;
  riskEvaluationResult: any = null;

  // Module 6: Strategy Guardian
  guardianReport: any = null;
  browserAlertsEnabled: boolean = false;

  // Module 7 & 11: Historical Setup Intelligence & Strategy Discovery
  setupIntelTab: 'journal' | 'backtest' | 'discovery' = 'journal';
  setupIntelReport: any = null;
  discoveryReport: any = null;

  // Module 8 & 9: Learning Dashboard & AI Memory
  learningDashboard: any = null;
  memorySnapshot: any = null;
  feedbackForm: any = {
    Category: 'FEEDBACK',
    Symbol: 'XAUUSD',
    Timeframe: 'M15',
    Title: '',
    Notes: ''
  };

  // Module 10: Decision Comparison
  comparisons: any[] = [];

  constructor(
    private appService: AppService,
    private localService: LocalService,
    private toastr: ToastrService
  ) {}

  ngOnInit(): void {
    this.loadAccountsAndStrategies();
    this.loadSafetyStatus();
    this.loadTabData(this.activeTab);
  }

  ngOnDestroy(): void {
    this.stopLivePolling();
  }

  private buildEncryptedRequest(data: any = {}): any {
    return {
      request: this.localService.encrypt(JSON.stringify(data)).toString()
    };
  }

  setTab(tab: AiWorkspaceTab): void {
    this.activeTab = tab;
    this.errorMessage = '';
    this.loadTabData(tab);
  }

  onAccountScopeChange(): void {
    this.errorMessage = '';
    this.loadTabData(this.activeTab);
  }

  refreshCurrentTab(): void {
    this.errorMessage = '';
    if (this.activeTab === 'live') {
      this.loadLiveIntelligence();
    } else if (this.activeTab === 'scanner') {
      this.runMarketScan();
    } else if (this.activeTab === 'validator') {
      if (this.setupAnalysisResult) this.runSetupValidation();
    } else {
      this.loadTabData(this.activeTab);
    }
  }

  loadSafetyStatus(): void {
    if (typeof this.appService.getAiSafetyStatus !== 'function') return;
    this.appService.getAiSafetyStatus().subscribe({
      next: (res: any) => {
        if (res && res.Success && res.Data) {
          this.safetyStatus = res.Data;
        }
      },
      error: () => {}
    });
  }

  loadAccountsAndStrategies(): void {
    this.appService.getTradingAccountList(this.buildEncryptedRequest({ Status: 1 })).subscribe({
      next: (res: any) => {
        this.tradingAccounts = res?.TradingAccountList || res?.data || [];
      },
      error: () => {}
    });

    this.appService.getStrategyList().subscribe({
      next: (res: any) => {
        this.strategies = res?.Data || res?.StrategyList || res?.data || [];
      },
      error: () => {}
    });
  }

  loadTabData(tab: AiWorkspaceTab): void {
    const accId = this.selectedAccountId > 0 ? this.selectedAccountId : undefined;
    switch (tab) {
      case 'live':
        this.loadLiveIntelligence(undefined, accId);
        break;
      case 'brain':
        this.loadPersonalBrain(accId);
        break;
      case 'scanner':
        if (!this.marketScanResult) this.runMarketScan();
        break;
      case 'guardian':
        this.runGuardianMonitor(accId);
        break;
      case 'setups':
        this.loadSetupIntelAndDiscovery(accId);
        break;
      case 'learning':
        this.loadLearningAndMemory(accId);
        break;
      case 'comparison':
        this.loadComparisons(accId);
        break;
      case 'validator':
        break;
    }
  }

  loadLiveIntelligence(symbolOverride?: string, accId?: number): void {
    if (symbolOverride) {
      this.liveSymbol = symbolOverride.toUpperCase();
    }
    if (typeof this.appService.getLiveAiIntelligence !== 'function') return;

    this.isLoading = true;
    this.errorMessage = '';
    const symbols = this.scanSymbolsText
      .split(',')
      .map(s => s.trim().toUpperCase())
      .filter(s => s.length > 0);

    this.appService.getLiveAiIntelligence({
      symbol: this.liveSymbol,
      timeframe: this.liveTimeframe,
      tradingAccountId: accId ?? (this.selectedAccountId > 0 ? this.selectedAccountId : undefined),
      symbols,
      requireFreshFeed: this.requireFreshFeed
    }).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success && res.Data) {
          this.liveSnapshot = res.Data;
          if (res.Data.SafetyStatus) this.safetyStatus = res.Data.SafetyStatus;
          if (res.Data.LiveScanner) this.marketScanResult = res.Data.LiveScanner;
          if (res.Data.OpenTradeIntelligence) this.guardianReport = res.Data.OpenTradeIntelligence;
          if (res.Data.CurrentUnifiedAnalysis) {
            this.setupAnalysisResult = res.Data.CurrentUnifiedAnalysis;
            this.liveSymbol = res.Data.ActiveSymbol || this.liveSymbol;
          }
        } else {
          this.errorMessage = res?.Message || 'Failed to load Live AI Intelligence snapshot.';
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.Message || 'Live AI Intelligence API request failed.';
      }
    });
  }

  toggleAutoLivePoll(): void {
    this.autoLivePoll = !this.autoLivePoll;
    this.stopLivePolling();
    if (this.autoLivePoll) {
      this.loadLiveIntelligence();
      this.livePollTimer = setInterval(() => {
        if (this.activeTab === 'live' && !this.isLoading) {
          this.loadLiveIntelligence();
        }
      }, 30000);
    }
  }

  private stopLivePolling(): void {
    if (this.livePollTimer) {
      clearInterval(this.livePollTimer);
      this.livePollTimer = null;
    }
  }

  get liveAlerts(): any[] {
    return (this.liveSnapshot?.AlertHistory || []).slice(0, 10);
  }

  loadPersonalBrain(accId?: number): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.appService.getPersonalBrainProfile(accId).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success) {
          this.brainProfile = res.Data;
        } else {
          this.errorMessage = res?.Message || 'Failed to load Personal Trading Brain profile.';
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.Message || 'Failed to reach Personal Trading Brain API.';
      }
    });
  }

  runMarketScan(): void {
    this.isLoading = true;
    this.errorMessage = '';
    const symbols = this.scanSymbolsText
      .split(',')
      .map(s => s.trim().toUpperCase())
      .filter(s => s.length > 0);
    this.appService.scanIndependentMarkets(symbols, this.scanTimeframe).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success) {
          this.marketScanResult = res.Data;
        } else {
          this.errorMessage = res?.Message || 'Market scan returned empty response.';
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.Message || 'Independent market scanner request failed.';
      }
    });
  }

  runSetupValidation(): void {
    this.isLoading = true;
    const payload = {
      ...this.validatorForm,
      StrategyId: this.validatorForm.StrategyId > 0 ? Number(this.validatorForm.StrategyId) : null,
      TradingAccountId: this.selectedAccountId > 0 ? this.selectedAccountId : null,
      UseAiNarrative: true
    };
    this.appService.validateSetupWithAi(payload).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success && res.Data) {
          this.setupAnalysisResult = res.Data;
          this.riskEvaluationResult = res.Data.RiskEvaluation || null;
        } else {
          this.toastr.warning(res?.Message || 'Validation returned no data.');
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.toastr.error(err?.error?.Message || 'Setup validation failed.');
      }
    });
  }

  runQuickRiskCheck(): void {
    this.isLoading = true;
    const payload = {
      Symbol: this.validatorForm.Symbol,
      Direction: this.validatorForm.ProposedDirection,
      EntryPrice: this.validatorForm.EntryPrice,
      StopLoss: this.validatorForm.StopLoss,
      TakeProfit: this.validatorForm.TakeProfit,
      AccountBalance: this.validatorForm.AccountBalance,
      RiskPercent: this.validatorForm.RiskPercent,
      TradingAccountId: this.selectedAccountId > 0 ? this.selectedAccountId : null
    };
    this.appService.evaluateDecisionRisk(payload).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success) this.riskEvaluationResult = res.Data;
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  runGuardianMonitor(accId?: number): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.appService.monitorGuardianOpenTrades(accId ?? (this.selectedAccountId > 0 ? this.selectedAccountId : undefined)).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success && res.Data) {
          this.guardianReport = res.Data;
          if (this.browserAlertsEnabled && res.Data.InvalidationAlertsCount > 0) {
            this.tryDispatchBrowserAlert(res.Data);
          }
        } else {
          this.errorMessage = res?.Message || 'Guardian monitor returned no data.';
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.Message || 'Strategy Guardian scan failed.';
      }
    });
  }

  enableBrowserAlerts(): void {
    if (typeof Notification === 'undefined') {
      this.toastr.info('Browser notifications are not supported in this browser.');
      return;
    }
    Notification.requestPermission().then(perm => {
      this.browserAlertsEnabled = perm === 'granted';
      if (this.browserAlertsEnabled) {
        this.toastr.success('Browser Guardian alerts enabled.');
      } else {
        this.toastr.warning('Browser notification permission denied.');
      }
    });
  }

  private tryDispatchBrowserAlert(report: any): void {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const firstAlert = (report.OpenTradeAlerts || []).find((a: any) => a.StrategyInvalidated || a.HealthStatus !== 'HEALTHY');
      if (firstAlert) {
        new Notification(`MyTradeLab Guardian: ${firstAlert.Symbol} (${firstAlert.HealthStatus})`, {
          body: (firstAlert.Warnings && firstAlert.Warnings[0]) || firstAlert.SuggestedAction
        });
      }
    }
  }

  loadSetupIntelAndDiscovery(accId?: number): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.appService.getHistoricalSetupIntelligence(accId).subscribe({
      next: (res: any) => {
        if (res?.Success) this.setupIntelReport = res.Data;
      },
      error: (err: any) => {
        this.errorMessage = err?.error?.Message || 'Failed to load setup intelligence.';
      }
    });
    this.appService.getStrategyDiscovery(accId).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success) this.discoveryReport = res.Data;
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.Message || 'Failed to load strategy discovery.';
      }
    });
  }

  loadLearningAndMemory(accId?: number): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.appService.getAiLearningDashboard(accId).subscribe({
      next: (res: any) => {
        if (res?.Success) this.learningDashboard = res.Data;
      },
      error: (err: any) => {
        this.errorMessage = err?.error?.Message || 'Failed to load AI learning dashboard.';
      }
    });
    this.appService.getAiTradingMemory().subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success) this.memorySnapshot = res.Data;
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.Message || 'Failed to load AI memory store.';
      }
    });
  }

  submitMemoryFeedback(): void {
    if (!this.feedbackForm.Title?.trim()) {
      this.toastr.warning('Please enter a feedback or lesson title.');
      return;
    }
    this.appService.addAiMemoryFeedback(this.feedbackForm).subscribe({
      next: (res: any) => {
        if (res?.Success) {
          this.toastr.success('Saved to AI Trading Memory.');
          this.feedbackForm.Title = '';
          this.feedbackForm.Notes = '';
          this.loadLearningAndMemory(this.selectedAccountId > 0 ? this.selectedAccountId : undefined);
        }
      },
      error: () => this.toastr.error('Failed to save memory feedback.')
    });
  }

  loadComparisons(accId?: number): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.appService.getDecisionComparisons(accId).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res?.Success) {
          this.comparisons = (Array.isArray(res.Data) ? res.Data : []).map((c: any) => ({
            ...c,
            pendingOutcomePnl: c.RealizedNetProfit ?? null,
            pendingOutcomeR: c.RealizedRMultiple ?? null
          }));
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.Message || 'Failed to load decision comparisons.';
      }
    });
  }

  markComparisonOutcome(item: any, outcome: 'WIN' | 'LOSS'): void {
    const parsedPnl = item.pendingOutcomePnl !== null && item.pendingOutcomePnl !== undefined && item.pendingOutcomePnl !== ''
      ? Number(item.pendingOutcomePnl)
      : undefined;
    const parsedR = item.pendingOutcomeR !== null && item.pendingOutcomeR !== undefined && item.pendingOutcomeR !== ''
      ? Number(item.pendingOutcomeR)
      : undefined;

    this.appService.recordDecisionOutcome({
      AnalysisId: item.AnalysisId,
      TradeId: item.TradeId,
      ActualOutcome: outcome,
      RealizedNetProfit: parsedPnl,
      RealizedRMultiple: parsedR
    }).subscribe({
      next: (res: any) => {
        if (res?.Success) {
          this.toastr.success(`Recorded ${outcome} outcome for comparison audit.`);
          this.loadComparisons(this.selectedAccountId > 0 ? this.selectedAccountId : undefined);
        }
      },
      error: () => this.toastr.error('Failed to record outcome.')
    });
  }
}
