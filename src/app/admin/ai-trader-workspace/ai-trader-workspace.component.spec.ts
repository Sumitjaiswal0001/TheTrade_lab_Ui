import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { AiTraderWorkspaceComponent } from './ai-trader-workspace.component';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';

describe('AiTraderWorkspaceComponent', () => {
  let component: AiTraderWorkspaceComponent;
  let fixture: ComponentFixture<AiTraderWorkspaceComponent>;

  const mockAppService = {
    getAiSafetyStatus: jasmine.createSpy('getAiSafetyStatus').and.returnValue(of({
      Success: true,
      Data: { IsExecutionProhibited: true, IsBrokerReadOnly: true, AutoOrderPlacementEnabled: false }
    })),
    getTradingAccountList: jasmine.createSpy('getTradingAccountList').and.returnValue(of({ TradingAccountList: [] })),
    getStrategyList: jasmine.createSpy('getStrategyList').and.returnValue(of({ StrategyList: [] })),
    getPersonalBrainProfile: jasmine.createSpy('getPersonalBrainProfile').and.returnValue(of({
      Success: true,
      Data: {
        TotalClosedTradesAnalyzed: 12,
        OverallWinRate: 58.3,
        TotalNetProfit: 1450,
        ProfitFactor: 1.9,
        PreferredSession: 'London',
        LearningMaturityLevel: 'Emerging',
        LearningProgressPercent: 45,
        LearnedStrengths: ['Strong London discipline'],
        RecurringMistakes: [],
        RiskBehavior: { RiskDisciplineScore: 88 }
      }
    })),
    scanIndependentMarkets: jasmine.createSpy('scanIndependentMarkets').and.returnValue(of({
      Success: true,
      Data: { InstrumentsScanned: 1, Opportunities: [{ Symbol: 'XAUUSD', Timeframe: 'M15', HigherTimeframe: 'H1', IndependentMarketBias: 'BULLISH', TechnicalConfluenceScore: 78 }] }
    })),
    validateSetupWithAi: jasmine.createSpy('validateSetupWithAi').and.returnValue(of({
      Success: true,
      Data: { Instrument: 'XAUUSD', CurrentTimeframe: 'M15', FinalVerdict: 'Valid', Confidence: 82, Explanation: 'Aligned.' }
    })),
    monitorGuardianOpenTrades: jasmine.createSpy('monitorGuardianOpenTrades').and.returnValue(of({
      Success: true,
      Data: { IsReadOnly: true, OverallStatus: 'SAFE', OpenTradesMonitored: 0, InvalidationAlertsCount: 0, OpenTradeAlerts: [], RecentCompletedAudits: [] }
    })),
    getHistoricalSetupIntelligence: jasmine.createSpy('getHistoricalSetupIntelligence').and.returnValue(of({
      Success: true,
      Data: { PersonalJournalSetups: [], BacktestSetups: [], SeparationNotice: 'Separated' }
    })),
    getStrategyDiscovery: jasmine.createSpy('getStrategyDiscovery').and.returnValue(of({
      Success: true,
      Data: { AutoStrategyModificationAllowed: false, ImprovementSuggestions: [], RecurringProfitableSetups: [] }
    })),
    getAiLearningDashboard: jasmine.createSpy('getAiLearningDashboard').and.returnValue(of({
      Success: true,
      Data: { RiskManagementScore: 85, DisciplineScore: 90, ConsistencyScore: 82 }
    })),
    getAiTradingMemory: jasmine.createSpy('getAiTradingMemory').and.returnValue(of({
      Success: true,
      Data: { FeedbackAndMistakes: [] }
    })),
    getDecisionComparisons: jasmine.createSpy('getDecisionComparisons').and.returnValue(of({
      Success: true,
      Data: []
    })),
    recordDecisionOutcome: jasmine.createSpy('recordDecisionOutcome').and.returnValue(of({
      Success: true,
      Data: { ActualOutcome: 'WIN' }
    })),
    getLiveAiIntelligence: jasmine.createSpy('getLiveAiIntelligence').and.returnValue(of({
      Success: true,
      Data: {
        IsReadOnly: true,
        ActiveSymbol: 'XAUUSD',
        ActiveTimeframe: 'M15',
        SafetyStatus: { IsExecutionProhibited: true, IsBrokerReadOnly: true, TokenTelemetry: { MarketSnapshotCacheHits: 2, EstimatedPromptTokens: 0, EstimatedCompletionTokens: 0 } },
        LiveScanner: {
          InstrumentsScanned: 1,
          Opportunities: [{ Symbol: 'XAUUSD', Timeframe: 'M15', HigherTimeframeBias: 'BULLISH', IndependentMarketBias: 'BULLISH', SetupClassification: 'VALID', OpportunityDirection: 'BUY', TechnicalConfluenceScore: 82, DataFreshnessGrade: 'LIVE', DataSource: 'MT5LiveTick', PotentialEntryPrice: 2640, InvalidationLevel: 2630 }]
        },
        CurrentUnifiedAnalysis: {
          Instrument: 'XAUUSD',
          CurrentTimeframe: 'M15',
          HigherTimeframe: 'H1',
          HigherTimeframeBias: 'BULLISH',
          IndependentMarketBias: 'BULLISH',
          PersonalCompatibilityScore: 80,
          PersonalStrategyCompatibility: 'Aligned',
          BrainVsMarketAlignment: 'ALIGNED',
          FinalVerdict: 'Valid',
          Confidence: 84,
          DataSource: 'MT5LiveTick',
          DataFreshnessGrade: 'LIVE',
          IsDataStale: false,
          LastCandleAgeSeconds: 30,
          ChronologicalNarrative: 'HTF (H1) bullish structure -> bullish OB',
          UnifiedDecision: { FinalDecision: 'VALID', GateReason: 'All gates passed', SupportsSetup: ['HTF aligned'], ContradictsSetup: [], MissingConfirmations: [] }
        },
        OpenTradeIntelligence: {
          OverallStatus: 'SAFE',
          OpenTradesMonitored: 1,
          OpenTradeAlerts: [{ Source: 'MT5', Symbol: 'XAUUSD', Direction: 'BUY', CurrentPrice: 2645, UnrealizedPnl: 120, CurrentRMultiple: 1.5, HealthStatus: 'HEALTHY', Warnings: [] }]
        },
        AlertHistory: [{ AlertType: 'SETUP_VALIDATED', Severity: 'INFO', Symbol: 'XAUUSD', TriggerPrice: 2640, Message: 'XAUUSD BUY validated', CreatedAtUtc: '2026-12-08T10:00:00Z' }]
      }
    }))
  };

  beforeEach(async () => {
    mockAppService.getPersonalBrainProfile.and.returnValue(of({
      Success: true,
      Data: {
        TotalClosedTradesAnalyzed: 12,
        OverallWinRate: 58.3,
        TotalNetProfit: 1450,
        ProfitFactor: 1.9,
        PreferredSession: 'London',
        LearningMaturityLevel: 'Emerging',
        LearningProgressPercent: 45,
        LearnedStrengths: ['Strong London discipline'],
        RecurringMistakes: [],
        RiskBehavior: { RiskDisciplineScore: 88 },
        TradingDna: {
          ObservedFacts: ['Completed trades: 12'],
          AiHypotheses: ['Hypothesis (Small Sample n=12): Keep testing edge.'],
          MostProfitableConditions: ['XAUUSD BUY in London'],
          MostCommonLosingConditions: [],
          MostReliableEntryConfirmations: ['Liquidity Sweep OB'],
          EntryExitPatterns: [],
          HistoricalRiskRewardTendencies: ['Avg Planned R:R: 2R']
        }
      }
    }));

    await TestBed.configureTestingModule({
      declarations: [AiTraderWorkspaceComponent],
      imports: [FormsModule],
      providers: [
        { provide: AppService, useValue: mockAppService },
        { provide: LocalService, useValue: { encrypt: (v: string) => v } },
        { provide: ToastrService, useValue: { success: () => {}, warning: () => {}, error: () => {}, info: () => {} } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AiTraderWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create workspace and load read-only Personal Trading Brain', () => {
    expect(component).toBeTruthy();
    expect(component.safetyStatus.IsExecutionProhibited).toBeTrue();
    expect(component.brainProfile.PreferredSession).toBe('London');
  });

  it('should switch tabs cleanly and invoke Scanner and Setup Validator', () => {
    component.setTab('scanner');
    expect(mockAppService.scanIndependentMarkets).toHaveBeenCalled();
    expect(component.marketScanResult.Opportunities[0].Symbol).toBe('XAUUSD');

    component.setTab('validator');
    component.runSetupValidation();
    expect(mockAppService.validateSetupWithAi).toHaveBeenCalled();
    expect(component.setupAnalysisResult.FinalVerdict).toBe('Valid');
  });

  it('should record comparison outcome using user values without hardcoded defaults and surface API errors', () => {
    mockAppService.recordDecisionOutcome.calls.reset();
    component.markComparisonOutcome({
      AnalysisId: 'ANL_9',
      TradeId: 12,
      pendingOutcomePnl: null,
      pendingOutcomeR: null
    }, 'WIN');

    expect(mockAppService.recordDecisionOutcome).toHaveBeenCalledWith({
      AnalysisId: 'ANL_9',
      TradeId: 12,
      ActualOutcome: 'WIN',
      RealizedNetProfit: undefined,
      RealizedRMultiple: undefined
    });

    mockAppService.getPersonalBrainProfile.and.returnValue(of({ Success: false, Message: 'DB offline' }));
    component.loadPersonalBrain();
    expect(component.errorMessage).toBe('DB offline');
    expect(component.isLoading).toBeFalse();
  });

  it('should render Trading DNA Observed Facts separately from AI Hypotheses', () => {
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Personal Trading DNA Profile');
    expect(text).toContain('Observed Facts (Verified Data)');
    expect(text).toContain('AI Hypotheses (Require Ongoing Confirmation)');
  });

  it('should render unified Live AI Hub with Scanner, Personal vs Independent AI, Open Trade R, and Alert History', () => {
    component.setTab('live');
    fixture.detectChanges();
    expect(mockAppService.getLiveAiIntelligence).toHaveBeenCalled();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Live Market Scanner');
    expect(text).toContain('PERSONAL AI (Style Fit)');
    expect(text).toContain('INDEPENDENT AI (Market Structure)');
    expect(text).toContain('Open Trade Intelligence (Read-Only)');
    expect(text).toContain('1.5R');
    expect(text).toContain('Live Alert History (Deduplicated)');
    expect(text).toContain('SETUP_VALIDATED');
  });
});
