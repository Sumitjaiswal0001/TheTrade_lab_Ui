import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { FormsModule } from '@angular/forms';
import { ToastrModule } from 'ngx-toastr';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { AdminDashboardComponent } from './admin-dashboard.component';
import { of } from 'rxjs';
import { AppService } from '../../utils/app.service';
import { TranslatePipe } from '../../pipes/translate.pipe';

describe('AdminDashboardComponent', () => {
  let component: AdminDashboardComponent;
  let fixture: ComponentFixture<AdminDashboardComponent>;
  let mockAppService: jasmine.SpyObj<AppService>;

  beforeEach(async () => {
    mockAppService = jasmine.createSpyObj('AppService', [
      'getAnalyticsDashboard',
      'getTradingAccountList',
      'getTradeList',
      'analyzeJournal',
      'saveTradingAccount',
      'bulkImportTrades',
      'getDailyReportsHistory',
      'getLiveDeltaPositions',
      'askLivePositionGuardian'
    ]);

    mockAppService.getAnalyticsDashboard.and.returnValue(of({
      Metrics: { TotalTrades: 0, NetProfit: 0, WinRate: 0 },
      EquityCurve: []
    }));
    mockAppService.getTradingAccountList.and.returnValue(of({
      TradingAccountList: [
        {
          TradingAccountId: 1,
          AccountName: 'sumit - XM Live',
          Broker: 'XM',
          AccountNumber: '410995823',
          ServerName: 'XMGlobal-Real',
          InitialBalance: 0,
          CurrentBalance: 0,
          CurrentEquity: 0
        }
      ]
    }));
    mockAppService.getTradeList.and.returnValue(of({ TradeList: [] }));
    mockAppService.analyzeJournal.and.returnValue(of({ Summary: 'Ready', Provider: 'Quant' }));
    mockAppService.getDailyReportsHistory.and.returnValue(of([]));
    mockAppService.getLiveDeltaPositions.and.returnValue(of({ Success: true, Positions: [] }));
    mockAppService.askLivePositionGuardian.and.returnValue(of({ Success: true, Data: { DirectAnswer: 'OK' } }));

    await TestBed.configureTestingModule({
      imports: [ RouterTestingModule, HttpClientTestingModule, FormsModule, ToastrModule.forRoot() ],
      declarations: [ AdminDashboardComponent, TranslatePipe ],
      providers: [
        { provide: AppService, useValue: mockAppService }
      ],
      schemas: [ NO_ERRORS_SCHEMA ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdminDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the quantitative analytics dashboard', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize live market tickers with XAUUSD and BTCUSD', () => {
    expect(component.marketTickers.length).toBeGreaterThanOrEqual(2);
    const symbols = component.marketTickers.map(t => t.symbol);
    expect(symbols).toContain('XAUUSD');
    expect(symbols).toContain('BTCUSD');
  });

  it('should load real broker trading accounts from database and not show dummy accounts', () => {
    expect(component.monitoredAccounts.length).toBe(1);
    expect(component.monitoredAccounts[0].broker).toBe('XM');
    expect(component.monitoredAccounts[0].accountNumber).toBe('410995823');
    // Ensure no mock accounts exist
    const ftmo = component.monitoredAccounts.find(a => a.name.includes('FTMO'));
    expect(ftmo).toBeUndefined();
  });

  it('should have zero dummy trades when database trade list is empty', () => {
    expect(component.recentTrades.length).toBe(0);
    expect(component.totalTrades).toBe(0);
    expect(component.totalNetPnL).toBe(0);
  });

  it('should classify calendar days accurately and support month selection without UTC date shift', () => {
    component.calendarDays = [
      { Date: '2026-05-01', NetProfit: 150.25, TradeCount: 2, WinRate: 100 },
      { Date: '2026-05-04', NetProfit: -80.50, TradeCount: 1, WinRate: 0 },
      { Date: '2026-05-05', NetProfit: 0.00, TradeCount: 1, WinRate: 0 }
    ];

    component.onCalendarMonthInput('2026-05');
    expect(component.calendarMonthInputValue).toBe('2026-05');
    expect(component.monthlyStatsDays).toBe(3);
    expect(component.monthlyStatsTotal).toBe(69.75);

    const allDays = component.calendarWeeks.flatMap(w => w.days).filter(d => d.inMonth);
    const may1 = allDays.find(d => d.dayNum === 1);
    const may4 = allDays.find(d => d.dayNum === 4);
    const may5 = allDays.find(d => d.dayNum === 5);

    expect(may1.netProfit).toBe(150.25);
    expect(may1.winRate).toBe(100);
    expect(may4.netProfit).toBe(-80.50);
    expect(may5.netProfit).toBe(0);
  });
});
