import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrModule, ToastrService } from 'ngx-toastr';
import { FormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TradingAccountsComponent } from './trading-accounts.component';

describe('TradingAccountsComponent', () => {
  let component: TradingAccountsComponent;
  let fixture: ComponentFixture<TradingAccountsComponent>;

  beforeEach(async () => {
    (window as any).$ = () => ({ modal: () => {} });

    await TestBed.configureTestingModule({
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        ToastrModule.forRoot(),
        FormsModule
      ],
      declarations: [ TradingAccountsComponent ],
      providers: [ ToastrService ],
      schemas: [ NO_ERRORS_SCHEMA ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TradingAccountsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the TradingAccountsComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should reset new trading account modal form with default USD currency', () => {
    component.openNewAccountModal();
    expect(component.TradingAccount.Currency).toBe('USD');
    expect(component.TradingAccount.Status).toBe(1);
    expect(component.isSubmitted).toBeFalse();
  });

  it('should return correct account type names', () => {
    expect(component.getAccountTypeName(1)).toBe('Demo Account');
    expect(component.getAccountTypeName(2)).toBe('Live Personal Account');
    expect(component.getAccountTypeName(3)).toBe('Prop Firm Evaluation');
    expect(component.getAccountTypeName(4)).toBe('Prop Firm Funded');
  });

  it('should open unified connect modal for both Broker (Delta) and MT5 providers', () => {
    component.openConnectModal('mt5');
    expect(component.isConnectModalOpen).toBeTrue();
    expect(component.connectProvider).toBe('mt5');

    component.switchConnectProvider('delta');
    expect(component.connectProvider).toBe('delta');
    expect(component.deltaForm.Environment).toBe('IndiaProduction');

    component.closeConnectModal();
    expect(component.isConnectModalOpen).toBeFalse();
  });

  it('should detect Delta vs MT5 accounts correctly', () => {
    expect(component.getAccountProvider({ TradingAccountId: 9, Broker: 'Delta Exchange India', ServerName: 'IndiaProduction' })).toBe('delta');
    expect(component.getAccountProvider({ TradingAccountId: 8, Broker: 'FundedTraderMarkets', ServerName: 'FundedTraderMarkets-Server' })).toBe('mt5');
    expect(component.getCurrencyPrefix('INR')).toBe('₹');
    expect(component.getCurrencyPrefix('USD')).toBe('$');
  });

  it('should not invoke MT5 auto-fetch when editing a Delta Exchange account', () => {
    const mt5Spy = spyOn(component, 'autoFetchFromMt5');
    component.editAccount({
      TradingAccountId: 9,
      AccountName: 'Delta India Main',
      Broker: 'Delta Exchange India',
      ServerName: 'IndiaProduction',
      CurrentBalance: 40.30,
      Currency: 'INR'
    });
    expect(component.isConnectModalOpen).toBeTrue();
    expect(component.connectProvider).toBe('manual');
    expect(mt5Spy).not.toHaveBeenCalled();
  });
});
