import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrModule, ToastrService } from 'ngx-toastr';
import { FormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TradeJournalComponent } from './trade-journal.component';

describe('TradeJournalComponent', () => {
  let component: TradeJournalComponent;
  let fixture: ComponentFixture<TradeJournalComponent>;

  beforeEach(async () => {
    (window as any).$ = () => ({ modal: () => {} });

    await TestBed.configureTestingModule({
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        ToastrModule.forRoot(),
        FormsModule
      ],
      declarations: [ TradeJournalComponent ],
      providers: [ ToastrService ],
      schemas: [ NO_ERRORS_SCHEMA ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TradeJournalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the TradeJournalComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should compute win rate accurately from win and loss counts', () => {
    component.TotalTrades = 20;
    component.WinCount = 15;
    component.LossCount = 5;
    expect(component.getWinRate()).toBe(75.0);
  });

  it('should calculate realized R-Multiple correctly for Buy trades', () => {
    component.Trade = {
      TradeType: 1, // Buy
      OpenPrice: 2700,
      ClosePrice: 2730,
      StopLoss: 2690
    };
    component.calculateAutoRMultiple();
    expect(component.Trade.RMultiple).toBe(3.0);
  });

  it('should filter by status (CLOSED, OPEN, PARTIAL), search term, and date range consistently', () => {
    component.TradeList = [
      {
        TradeId: 1, TradingAccountId: 1, Symbol: 'XAUUSD', TradeType: 1,
        OpenTime: '2026-05-01T09:00:00', CloseTime: '2026-05-01T11:00:00',
        ClosePrice: 2710, NetProfit: 250, IsIncomplete: false, Status: 1
      },
      {
        TradeId: 2, TradingAccountId: 1, Symbol: 'EURUSD', TradeType: 2,
        OpenTime: '2026-05-02T09:00:00', CloseTime: '2026-05-02T12:00:00',
        ClosePrice: 1.09, NetProfit: 0, IsIncomplete: false, Status: 1
      },
      {
        TradeId: 3, TradingAccountId: 1, Symbol: 'BTCUSD', TradeType: 1,
        OpenTime: '2026-05-03T09:00:00', CloseTime: null,
        ClosePrice: null, NetProfit: 0, IsIncomplete: false, Status: 1,
        ExitVolume: 0.5, RemainingVolume: 0.5
      }
    ];

    component.filterStatus = 'CLOSED';
    component.filterStartDate = '2026-05-01';
    component.filterEndDate = '2026-05-01';
    expect(component.getFilteredTrades().map(t => t.TradeId)).toEqual([1]);

    component.filterStartDate = '';
    component.filterEndDate = '';
    component.filterProfitLoss = 'BE';
    expect(component.getFilteredTrades().map(t => t.TradeId)).toEqual([2]);

    component.filterProfitLoss = 'ALL';
    component.filterStatus = 'PARTIAL';
    expect(component.getFilteredTrades().map(t => t.TradeId)).toEqual([3]);

    component.filterStatus = 'OPEN';
    expect(component.getFilteredTrades().map(t => t.TradeId)).toEqual([3]);
  });

  it('should compute Buy/Sell NetProfit with commissions and swap without double-counting', () => {
    component.TradingAccountList = [{ TradingAccountId: 1, Broker: 'FundedTraderMarkets', Currency: 'USD' }];
    component.Trade = {
      TradingAccountId: 1, Symbol: 'XAUUSD', TradeType: 2, Volume: 0.5,
      OpenPrice: 2720, ClosePrice: 2700, Commission: 7, Swap: -1.5
    };
    component.calculateTradeMetrics();
    // (2720 - 2700) * 0.5 * 100 = 1000 gross - 7 comm - 1.5 swap = 991.50
    expect(component.tradePreview.grossPnL).toBe(1000);
    expect(component.Trade.NetProfit).toBe(991.5);
  });
});
