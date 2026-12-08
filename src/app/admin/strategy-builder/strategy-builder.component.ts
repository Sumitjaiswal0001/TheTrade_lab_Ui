import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { AppService } from '../../utils/app.service';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';

export interface LiquidityStrategy {
  strategyId: number;
  name: string;
  description: string;
  status: number; // 1 = Active, 2 = Inactive, 3 = Archived
  instrument: string;
  timeframe: string;
  higherTimeframe: string;
  lowerTimeframe: string;
  direction: 'BUY' | 'SELL' | 'BOTH';
  maxSpread: number;
  minVolatilityAtr: number;
  sessions: {
    asian: boolean;
    london: boolean;
    newYork: boolean;
  };
  orderBlocks: {
    bullishOb: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    bearishOb: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    minDisplacementAtr: number;
    mitigationMode: 'TOUCH' | '50_PERCENT' | 'FULL_CLOSE';
    invalidationMode: 'WICK' | 'BODY_CLOSE';
    freshnessBars: number;
    weight: number;
  };
  fairValueGaps: {
    bullishFvg: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    bearishFvg: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    minGapPips: number;
    fillPercentage: number;
    mitigationMode: 'TOUCH' | 'MIDPOINT' | 'FULL';
    weight: number;
  };
  liquidity: {
    buySideLiquidity: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    sellSideLiquidity: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    equalHighsLows: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    liquiditySweep: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    stopHuntDetection: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    weight: number;
  };
  marketStructure: {
    bos: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    choch: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    trendAlignment: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    premiumDiscountZone: 'MANDATORY' | 'OPTIONAL' | 'DISABLED';
    weight: number;
  };
  risk: {
    stopLossType: 'ATR_MULTIPLE' | 'SWING_EXTREME' | 'ORDER_BLOCK_LEVEL' | 'FIXED_PIPS';
    atrMultiplier: number;
    riskRewardRatio: number;
    riskPerTradePercent: number;
    maxDailyLossPercent: number;
    maxConsecutiveLosses: number;
  };
  activeVersionId?: number;
  versionNumber?: number;
  tradeCount?: number;
  createdAtUtc?: string;
  updatedAtUtc?: string;
}

@Component({
  selector: 'app-strategy-builder',
  templateUrl: './strategy-builder.component.html',
  styleUrls: ['./strategy-builder.component.css']
})
export class StrategyBuilderComponent implements OnInit {
  public strategies: LiquidityStrategy[] = [];
  public selectedStrategy: LiquidityStrategy | null = null;
  public isLoading: boolean = false;
  public isSaving: boolean = false;
  public activeTab: 'market' | 'smc' | 'risk' | 'preview' = 'market';
  public searchQuery: string = '';
  public filterStatus: 'ALL' | 'ACTIVE' | 'INACTIVE' = 'ALL';

  public availableInstruments: string[] = [
    'XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD',
    'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'US30', 'NAS100', 'SPX500', 'GER40'
  ];

  public availableTimeframes: string[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'];

  constructor(
    private appService: AppService,
    private toastr: ToastrService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadStrategies();
  }

  public loadStrategies(): void {
    this.isLoading = true;
    this.appService.getStrategyList().subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res && res.IsSuccess && Array.isArray(res.Data)) {
          this.strategies = res.Data;
          if (this.strategies.length > 0) {
            this.selectStrategy(this.strategies[0]);
          } else {
            this.createNewStrategy();
          }
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isLoading = false;
        console.error('Failed to load strategies', err);
        this.toastr.error('Failed to load strategies from server', 'Strategy Builder');
        this.createNewStrategy();
        this.cdr.detectChanges();
      }
    });
  }

  public selectStrategy(strategy: LiquidityStrategy): void {
    this.selectedStrategy = JSON.parse(JSON.stringify(strategy));
    this.cdr.detectChanges();
  }

  public createNewStrategy(): void {
    const newStrat: LiquidityStrategy = {
      strategyId: 0,
      name: 'Institutional Liquidity Strategy',
      description: 'SMC strategy targeting liquidity sweeps with order block and FVG confluence.',
      status: 1,
      instrument: 'XAUUSD',
      timeframe: 'M15',
      higherTimeframe: 'H1',
      lowerTimeframe: 'M5',
      direction: 'BOTH',
      maxSpread: 2.5,
      minVolatilityAtr: 0.8,
      sessions: {
        asian: false,
        london: true,
        newYork: true
      },
      orderBlocks: {
        bullishOb: 'MANDATORY',
        bearishOb: 'MANDATORY',
        minDisplacementAtr: 1.5,
        mitigationMode: 'TOUCH',
        invalidationMode: 'BODY_CLOSE',
        freshnessBars: 30,
        weight: 1.0
      },
      fairValueGaps: {
        bullishFvg: 'OPTIONAL',
        bearishFvg: 'OPTIONAL',
        minGapPips: 1.0,
        fillPercentage: 50.0,
        mitigationMode: 'MIDPOINT',
        weight: 1.0
      },
      liquidity: {
        buySideLiquidity: 'OPTIONAL',
        sellSideLiquidity: 'OPTIONAL',
        equalHighsLows: 'OPTIONAL',
        liquiditySweep: 'MANDATORY',
        stopHuntDetection: 'OPTIONAL',
        weight: 1.5
      },
      marketStructure: {
        bos: 'OPTIONAL',
        choch: 'MANDATORY',
        trendAlignment: 'MANDATORY',
        premiumDiscountZone: 'MANDATORY',
        weight: 1.0
      },
      risk: {
        stopLossType: 'ATR_MULTIPLE',
        atrMultiplier: 1.5,
        riskRewardRatio: 2.0,
        riskPerTradePercent: 1.0,
        maxDailyLossPercent: 5.0,
        maxConsecutiveLosses: 3
      },
      versionNumber: 1,
      tradeCount: 0
    };

    this.selectedStrategy = newStrat;
    this.cdr.detectChanges();
  }

  public saveStrategy(): void {
    if (!this.selectedStrategy) return;

    if (!this.selectedStrategy.name || !this.selectedStrategy.name.trim()) {
      this.toastr.warning('Please provide a valid strategy name.', 'Validation');
      return;
    }

    this.isSaving = true;
    this.appService.saveStrategy(this.selectedStrategy).subscribe({
      next: (res: any) => {
        this.isSaving = false;
        if (res && res.IsSuccess) {
          this.toastr.success('Strategy saved successfully.', 'Strategy Builder');
          this.loadStrategies();
        } else {
          this.toastr.error(res?.Message || 'Failed to save strategy.', 'Error');
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isSaving = false;
        console.error('Error saving strategy', err);
        this.toastr.error('Error saving strategy to server.', 'Error');
        this.cdr.detectChanges();
      }
    });
  }

  public duplicateStrategy(): void {
    if (!this.selectedStrategy || this.selectedStrategy.strategyId <= 0) return;

    this.isLoading = true;
    this.appService.duplicateStrategy(this.selectedStrategy.strategyId).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res && res.IsSuccess) {
          this.toastr.success('Strategy duplicated successfully.', 'Strategy Duplicated');
          this.loadStrategies();
        } else {
          this.toastr.error('Failed to duplicate strategy.', 'Error');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.toastr.error('Error duplicating strategy.', 'Error');
        this.cdr.detectChanges();
      }
    });
  }

  public toggleActive(): void {
    if (!this.selectedStrategy || this.selectedStrategy.strategyId <= 0) return;

    this.appService.toggleStrategyActive(this.selectedStrategy.strategyId).subscribe({
      next: (res: any) => {
        if (res && res.IsSuccess) {
          this.selectedStrategy!.status = res.Status;
          this.toastr.info(res.Message, 'Status Updated');
          // Also update list item
          const match = this.strategies.find(s => s.strategyId === this.selectedStrategy!.strategyId);
          if (match) match.status = res.Status;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.toastr.error('Failed to toggle strategy active status.', 'Error');
      }
    });
  }

  public deleteStrategy(): void {
    if (!this.selectedStrategy || this.selectedStrategy.strategyId <= 0) return;

    if (!confirm(`Are you sure you want to archive strategy "${this.selectedStrategy.name}"?`)) {
      return;
    }

    this.appService.deleteStrategy(this.selectedStrategy.strategyId).subscribe({
      next: (res: any) => {
        if (res && res.IsSuccess) {
          this.toastr.success('Strategy archived.', 'Strategy Builder');
          this.loadStrategies();
        } else {
          this.toastr.error('Failed to archive strategy.', 'Error');
        }
      },
      error: () => {
        this.toastr.error('Error archiving strategy.', 'Error');
      }
    });
  }

  public testOnChart(): void {
    if (!this.selectedStrategy) return;
    this.router.navigate(['/admin/chart-view'], {
      queryParams: {
        symbol: this.selectedStrategy.instrument,
        tf: this.selectedStrategy.timeframe,
        strategyId: this.selectedStrategy.strategyId
      }
    });
  }

  public get filteredStrategies(): LiquidityStrategy[] {
    return this.strategies.filter(s => {
      const matchSearch = !this.searchQuery ||
        s.name.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
        s.instrument.toLowerCase().includes(this.searchQuery.toLowerCase());

      const matchStatus = this.filterStatus === 'ALL' ||
        (this.filterStatus === 'ACTIVE' && s.status === 1) ||
        (this.filterStatus === 'INACTIVE' && s.status !== 1);

      return matchSearch && matchStatus;
    });
  }
}
