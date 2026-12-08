import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrModule, ToastrService } from 'ngx-toastr';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';
import { ImportModalComponent } from './import-modal.component';
import { Mt5ParserService } from '../../services/mt5-parser.service';
import { AppService } from '../../../../utils/app.service';
import { LocalService } from '../../../../utils/local.service';
import { ChartDataService } from '../../../../utils/chart-data.service';

describe('ImportModalComponent', () => {
  let component: ImportModalComponent;
  let fixture: ComponentFixture<ImportModalComponent>;

  const mockAppService = {
    bulkImportTrades: (obj: any) => of({ Message: 'Success', ImportedCount: 2 })
  };

  const mockLocalService = {
    getEmployeeDetail: () => ({ StaffLoginId: 101, StaffName: 'Test Trader' }),
    encrypt: (t: string) => t,
    decrypt: (t: string) => t
  };

  beforeEach(async () => {
    (window as any).$ = () => ({ modal: () => {} });

    await TestBed.configureTestingModule({
      imports: [
        RouterTestingModule.withRoutes([]),
        ToastrModule.forRoot()
      ],
      declarations: [ ImportModalComponent ],
      providers: [
        Mt5ParserService,
        ChartDataService,
        ToastrService,
        { provide: AppService, useValue: mockAppService },
        { provide: LocalService, useValue: mockLocalService }
      ],
      schemas: [ NO_ERRORS_SCHEMA ]
    }).compileComponents();

    fixture = TestBed.createComponent(ImportModalComponent);
    component = fixture.componentInstance;
    component.tradingAccounts = [
      { TradingAccountId: 1, AccountName: 'Funded Acc 1', Broker: 'FTMO', AccountNumber: '123456' }
    ];
    component.selectedAccountId = 1;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create the import modal component', () => {
    expect(component).toBeTruthy();
  });

  it('should correctly flag duplicates during reconciliation', () => {
    component.existingTrades = [
      {
        Symbol: 'XAUUSD',
        TradeType: 1,
        Volume: 0.1,
        OpenPrice: 2730,
        ClosePrice: 2740,
        Notes: 'Existing deal'
      }
    ];

    const sampleDealsCsv = `Time,Deal,Symbol,Type,Direction,Volume,Price,Order,Commission,Fee,Swap,Profit,Comment
2026.10.28 10:00:00,1001,XAUUSD,buy,in,0.10,2730.00,5001,-3.50,0.00,0.00,0.00,entry
2026.10.28 12:30:00,1002,XAUUSD,sell,out,0.10,2740.00,5001,-3.50,0.00,0.00,100.00,exit
2026.10.28 10:00:00,1003,EURUSD,buy,in,1.00,1.0800,5002,-5.00,0.00,0.00,0.00,entry2
2026.10.28 14:00:00,1004,EURUSD,sell,out,1.00,1.0850,5002,-5.00,0.00,0.00,500.00,exit2`;

    component.parseContent(sampleDealsCsv, 'deals.csv');

    expect(component.parsedTrades.length).toBe(2);
    // XAUUSD matches existing -> duplicate
    expect(component.parsedTrades[0].isDuplicate).toBeTrue();
    expect(component.parsedTrades[0].selectedForImport).toBeFalse();
    // EURUSD is new -> ready for import
    expect(component.parsedTrades[1].isDuplicate).toBeFalse();
    expect(component.parsedTrades[1].selectedForImport).toBeTrue();

    expect(component.duplicateCount).toBe(1);
    expect(component.newCount).toBe(1);
    expect(component.selectedCount).toBe(1);
  });
});
