import { Component, OnInit, OnDestroy, ViewChild } from '@angular/core';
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
  selector: 'app-trading-accounts',
  templateUrl: './trading-accounts.component.html',
  styleUrls: ['./trading-accounts.component.css']
})
export class TradingAccountsComponent implements OnInit, OnDestroy {
  dataLoading: boolean = false;
  isConnectModalOpen: boolean = false;
  connectProvider: 'mt5' | 'delta' | 'metaapi' | 'manual' = 'mt5';
  TradingAccountList: any[] = [];
  TradingAccount: any = {};
  isSubmitted = false;
  PageSize = ConstantData.PageSizes;
  p: number = 1;
  Search: string = '';
  staffLogin: StaffLoginModel = {} as StaffLoginModel;
  isSyncing: boolean = false;
  syncInfo: any = null;

  // MT5 Login & Live Sync State
  isMt5LoggingIn: boolean = false;
  connectedMt5Account: any = null;
  mt5OpenPositions: any[] = [];
  mt5ClosedTrades: any[] = [];
  activeMt5Tab: 'positions' | 'history' | 'diagnostics' = 'positions';
  bridgeStatus: any = null;
  isCustomServer: boolean = false;

  // Auto-Fetch & Real-Time Sync State
  isAutoDetecting: boolean = false;
  autoDetectedInfo: any = null;
  autoDetectError: string = '';
  autoSyncEnabled: boolean = true;
  private autoSyncInterval: any = null;

  // MetaApi Cloud Integration State
  metaApiAccounts: any[] = [];
  selectedCloudAccount: any = null;
  isMetaApiLoading: boolean = false;
  isMetaApiConnecting: boolean = false;
  isMetaApiSyncing: boolean = false;
  activeCloudTab: 'positions' | 'orders' | 'trades' | 'diagnostics' = 'positions';
  cloudPositions: any[] = [];
  cloudOrders: any[] = [];
  cloudTrades: any[] = [];
  cloudDiagnostics: any = null;

  // Delta Exchange Broker & Exchange Connections State
  deltaAccounts: any[] = [];
  deltaLoading: boolean = false;
  isDeltaConnecting: boolean = false;
  isDeltaTesting: boolean = false;
  deltaTestSuccess: boolean | null = null;
  deltaTestMessage: string = '';
  deltaSyncingAccountId: number | null = null;
  deltaErrorMessage: string = '';

  // Delta Background Auto-Scanning State
  deltaAutoScanEnabled: boolean = true;
  private deltaAutoScanInterval: any = null;
  deltaLastAutoScanTime: Date | null = null;

  // Current Public IP for Delta Exchange Whitelist Guidance
  currentPublicIp: string = '';
  isDetectingIp: boolean = false;
  ipCopied: boolean = false;
  lastKnownIpKey: string = 'delta_last_known_ip';

  deltaForm = {
    AccountName: '',
    ApiKey: '',
    ApiSecret: '',
    Environment: 'IndiaProduction',
    Currency: 'INR',
    InitialBalance: 0
  };

  metaApiConnectForm: any = {
    AccountName: '',
    Login: '264597',
    Password: '',
    Server: 'FundedTraderMarkets-Server',
    Platform: 'mt5',
    Region: 'new-york',
    AccountType: 3,
    InitialBalance: 100000,
    ShowPassword: false
  };

  regionPresets = [
    { key: 'new-york', label: 'New York (Americas - Recommended)' },
    { key: 'london', label: 'London (Europe / Middle East)' },
    { key: 'singapore', label: 'Singapore (Asia Pacific)' }
  ];

  mt5LoginForm: any = {
    Login: '264597',
    Password: '',
    Server: 'FundedTraderMarkets-Server',
    Broker: 'FundedTraderMarkets',
    AccountType: 3,
    InitialBalance: 5000,
    AutoImportTrades: true,
    SetRiskRules: true,
    ShowPassword: false
  };

  serverPresets = [
    { server: 'FundedTraderMarkets-Server', broker: 'FundedTraderMarkets', label: 'FundedTraderMarkets — Prop Firm (#264597)', type: 3 },
    { server: 'XMGlobal-Real', broker: 'XM Live', label: 'XM — Real Live Account (#410995823)', type: 2 },
    { server: 'FTMO-Server', broker: 'FTMO', label: 'FTMO — Prop Firm (Live / Evaluation)', type: 3 },
    { server: 'FTMO-Demo', broker: 'FTMO Challenge', label: 'FTMO — Free Trial / Demo', type: 1 },
    { server: 'FundedNext-Server', broker: 'FundedNext', label: 'FundedNext — Stellar & Evaluation', type: 3 },
    { server: 'TheFundedTrader-Server', broker: 'The Funded Trader', label: 'The Funded Trader (TFT)', type: 3 },
    { server: 'ICMarketsSC-Live', broker: 'IC Markets', label: 'IC Markets — SC Live (Raw Spread)', type: 2 },
    { server: 'ICMarkets-Demo', broker: 'IC Markets', label: 'IC Markets — SC Demo', type: 1 },
    { server: 'Exness-Real', broker: 'Exness', label: 'Exness — Real Standard / Pro', type: 2 },
    { server: 'Eightcap-Real', broker: 'Eightcap', label: 'Eightcap — Raw Live', type: 2 },
    { server: 'MetaQuotes-Demo', broker: 'MetaQuotes', label: 'MetaQuotes — Demo Server', type: 1 },
    { server: 'Custom', broker: 'Custom', label: 'Custom Broker Server...', type: 3 }
  ];

  AccountTypes = [
    { Key: 1, Value: 'Demo Account' },
    { Key: 2, Value: 'Live Personal Account' },
    { Key: 3, Value: 'Prop Firm Evaluation' },
    { Key: 4, Value: 'Prop Firm Funded' }
  ];

  constructor(
    private service: AppService,
    private toastr: ToastrService,
    private localService: LocalService,
    private http: HttpClient,
    private route: ActivatedRoute
  ) { }

  private buildRequest(data: any = {}): RequestModel {
    return {
      request: this.localService.encrypt(JSON.stringify(data)).toString()
    };
  }

  ngOnInit(): void {
    this.staffLogin = this.localService.getEmployeeDetail();
    this.getTradingAccountList();
    this.loadMetaApiAccounts();
    this.loadDeltaAccounts();
    this.resetForm();
    this.checkBridgeStatus();
    this.setupBackgroundAutoSync();
    this.detectPublicIp();
    this.setupDeltaAutoScan();

    this.route.queryParams.subscribe(params => {
      if (params['connect'] === 'true' || params['tab'] === 'broker-connections' || params['tab'] === 'brokers') {
        if (params['connect'] === 'true') {
          this.openConnectModal('delta');
        }
      }
    });
  }

  ngOnDestroy(): void {
    if (this.autoSyncInterval) {
      clearInterval(this.autoSyncInterval);
      this.autoSyncInterval = null;
    }
    if (this.deltaAutoScanInterval) {
      clearInterval(this.deltaAutoScanInterval);
      this.deltaAutoScanInterval = null;
    }
  }

  openConnectModal(provider: 'mt5' | 'delta' | 'metaapi' | 'manual' = 'mt5'): void {
    this.connectProvider = provider;
    this.isConnectModalOpen = true;
    this.switchConnectProvider(provider);
  }

  switchConnectProvider(provider: 'mt5' | 'delta' | 'metaapi' | 'manual'): void {
    this.connectProvider = provider;
    if (provider === 'mt5') {
      this.checkBridgeStatus();
    } else if (provider === 'delta') {
      this.deltaTestSuccess = null;
      this.deltaTestMessage = '';
      this.deltaErrorMessage = '';
      if (!this.deltaForm.AccountName) {
        this.deltaForm = {
          AccountName: 'Delta India Main',
          ApiKey: '',
          ApiSecret: '',
          Environment: 'IndiaProduction',
          Currency: 'INR',
          InitialBalance: 0
        };
      }
      if (!this.currentPublicIp && !this.isDetectingIp) {
        this.detectPublicIp();
      }
    } else if (provider === 'manual') {
      if (!this.TradingAccount || !this.TradingAccount.TradingAccountId) {
        this.resetForm();
      }
      this.autoDetectedInfo = null;
      this.autoDetectError = '';
      if (!this.isDeltaAccount(this.TradingAccount)) {
        this.autoFetchFromMt5(true);
      }
    }
  }

  closeConnectModal(): void {
    this.isConnectModalOpen = false;
    this.deltaTestSuccess = null;
    this.deltaTestMessage = '';
  }

  getDeltaInfo(acc: any): any {
    if (!acc || !this.deltaAccounts) return null;
    return this.deltaAccounts.find(d => d.TradingAccountId === acc.TradingAccountId) || null;
  }

  getCloudInfo(acc: any): any {
    if (!acc || !this.metaApiAccounts) return null;
    return this.metaApiAccounts.find(c => c.TradingAccountId === acc.TradingAccountId) || null;
  }

  isDeltaAccount(acc: any): boolean {
    if (!acc) return false;
    if (acc.Provider === 'DeltaExchange' || acc.Platform === 'DeltaExchange') return true;
    if (this.getDeltaInfo(acc)) return true;
    const broker = (acc.Broker || '').toLowerCase();
    const server = acc.ServerName || '';
    return broker.includes('delta') || ['IndiaProduction', 'GlobalProduction', 'Testnet'].includes(server);
  }

  getAccountProvider(acc: any): 'delta' | 'cloud' | 'mt5' {
    if (this.isDeltaAccount(acc)) return 'delta';
    if (this.getCloudInfo(acc)) return 'cloud';
    return 'mt5';
  }

  getCurrencyPrefix(currency: string): string {
    if (!currency || currency === 'USD') return '$';
    if (currency === 'INR') return '₹';
    return currency + ' ';
  }

  getBrokerDisplayName(acc: any): string {
    if (!acc) return 'Trading Account';
    return acc.Broker || acc.AccountName || 'Trading Account';
  }

  isAccountConnected(acc: any): boolean {
    const provider = this.getAccountProvider(acc);
    if (provider === 'delta') {
      const info = this.getDeltaInfo(acc);
      return info?.ConnectionStatus === 'CONNECTED' || (!info?.ConnectionStatus && acc.Status === 1);
    }
    if (provider === 'cloud') {
      return this.getCloudInfo(acc)?.ConnectionStatus === 'CONNECTED';
    }
    return acc.Status === 1;
  }

  getConnectionLabel(acc: any): string {
    const provider = this.getAccountProvider(acc);
    if (provider === 'delta') {
      return this.getDeltaInfo(acc)?.ConnectionStatus || (acc.Status === 1 ? 'CONNECTED' : 'OFFLINE');
    }
    if (provider === 'cloud') {
      return this.getCloudInfo(acc)?.ConnectionStatus || 'PENDING';
    }
    return acc.Status === 1 ? 'CONNECTED' : 'OFFLINE';
  }

  getAccountBalanceValue(acc: any): number {
    if (!acc) return 0;
    if (this.getAccountProvider(acc) === 'delta') {
      return Number(this.getDeltaInfo(acc)?.CurrentBalance ?? acc.CurrentBalance ?? 0);
    }
    return Number(acc.CurrentBalance ?? acc.InitialBalance ?? 0);
  }

  getAccountEquityValue(acc: any): number {
    if (!acc) return 0;
    if (this.getAccountProvider(acc) === 'delta') {
      const info = this.getDeltaInfo(acc);
      return Number(info?.CurrentEquity ?? info?.CurrentBalance ?? acc.CurrentEquity ?? acc.CurrentBalance ?? 0);
    }
    return Number(acc.CurrentEquity ?? acc.CurrentBalance ?? acc.InitialBalance ?? 0);
  }

  getConnectedBrokersCount(): number {
    return (this.TradingAccountList || []).filter(acc => this.isAccountConnected(acc)).length;
  }

  getMt5ConnectedCount(): number {
    return (this.TradingAccountList || []).filter(acc => this.getAccountProvider(acc) !== 'delta' && this.isAccountConnected(acc)).length;
  }

  getDeltaConnectedCount(): number {
    return (this.TradingAccountList || []).filter(acc => this.getAccountProvider(acc) === 'delta' && this.isAccountConnected(acc)).length;
  }

  getTotalBalance(): number {
    return (this.TradingAccountList || []).reduce((sum, acc) => sum + this.getAccountBalanceValue(acc), 0);
  }

  getTotalEquity(): number {
    return (this.TradingAccountList || []).reduce((sum, acc) => sum + this.getAccountEquityValue(acc), 0);
  }

  getTotalUnrealized(): number {
    return this.getTotalEquity() - this.getTotalBalance();
  }

  getSummaryCurrencyPrefix(): string {
    const list = this.TradingAccountList || [];
    if (list.length === 0) return '$';
    const currencies = Array.from(new Set(list.map(a => (a?.Currency || 'USD').toUpperCase())));
    if (currencies.length === 1) {
      return this.getCurrencyPrefix(currencies[0]);
    }
    return '$';
  }

  formatSignedAmount(val: number): string {
    const abs = Math.abs(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const sign = (val || 0) >= 0 ? '+' : '-';
    return `${sign}${this.getSummaryCurrencyPrefix()}${abs}`;
  }

  getBrokerSubtitle(acc: any): string {
    if (!acc) return '';
    const provider = this.getAccountProvider(acc);
    if (provider === 'delta') {
      const env = this.getDeltaInfo(acc)?.Environment || acc.ServerName || 'Delta Exchange';
      const accNum = acc.AccountNumber ? `#${acc.AccountNumber}` : '';
      return [env, accNum].filter(Boolean).join(' • ');
    }
    const label = acc.Broker || acc.AccountName || 'MT5';
    return acc.AccountNumber ? `${label} #${acc.AccountNumber}` : (acc.ServerName || label);
  }

  getLastSyncText(acc: any): string {
    if (!acc) return 'Not synced yet';
    const provider = this.getAccountProvider(acc);
    const raw =
      (provider === 'delta' ? (this.getDeltaInfo(acc)?.LastSyncAt || this.getDeltaInfo(acc)?.LastSyncTime || this.getDeltaInfo(acc)?.UpdatedDate) : null) ||
      (provider === 'cloud' ? (this.getCloudInfo(acc)?.LastSyncAt || this.getCloudInfo(acc)?.UpdatedDate) : null) ||
      acc.LastSyncTime ||
      acc.LastSyncedAt ||
      acc.UpdatedDate;

    if (!raw) {
      if (provider === 'delta' && this.deltaLastAutoScanTime) {
        return this.deltaLastAutoScanTime.toLocaleString();
      }
      return this.isAccountConnected(acc) ? 'Active sync' : 'Not synced yet';
    }
    const dt = new Date(raw);
    return isNaN(dt.getTime()) ? String(raw) : dt.toLocaleString();
  }

  private failedLogoUrls = new Set<string>();

  getBrokerBrandKey(acc: any): 'delta' | 'fundedtradermarkets' | 'ftmo' | 'fundednext' | 'exness' | 'icmarkets' | 'xm' | 'eightcap' | 'mt5' {
    const text = `${acc?.Broker || ''} ${acc?.AccountName || ''} ${acc?.ServerName || ''}`.toLowerCase();
    if (this.getAccountProvider(acc) === 'delta' || text.includes('delta')) return 'delta';
    if (text.includes('fundedtradermarkets') || text.includes('funded trader markets')) return 'fundedtradermarkets';
    if (text.includes('ftmo')) return 'ftmo';
    if (text.includes('fundednext')) return 'fundednext';
    if (text.includes('exness')) return 'exness';
    if (text.includes('icmarkets') || text.includes('ic markets')) return 'icmarkets';
    if (text.includes('xm')) return 'xm';
    if (text.includes('eightcap')) return 'eightcap';
    return 'mt5';
  }

  getBrokerLogoUrl(acc: any): string {
    return `assets/img/brokers/${this.getBrokerBrandKey(acc)}.png`;
  }

  isLogoFailed(acc: any): boolean {
    return this.failedLogoUrls.has(this.getBrokerLogoUrl(acc));
  }

  markLogoFailed(acc: any): void {
    this.failedLogoUrls.add(this.getBrokerLogoUrl(acc));
  }

  getBrokerMonogram(acc: any): string {
    const name = this.getBrokerDisplayName(acc).trim();
    if (!name) return 'BR';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  }

  @ViewChild('formAccount') formAccount!: NgForm;

  resetForm() {
    this.TradingAccount = {
      TradingAccountId: 0,
      AccountName: '',
      Broker: '',
      AccountNumber: '',
      ServerName: '',
      AccountType: 3,
      InitialBalance: 0,
      CurrentBalance: 0,
      CurrentEquity: 0,
      Currency: 'USD',
      Status: 1
    };
    if (this.formAccount) {
      this.formAccount.control.markAsPristine();
      this.formAccount.control.markAsUntouched();
    }
    this.isSubmitted = false;
  }

  getTradingAccountList() {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: 0, Status: 0 })).toString()
    };
    this.dataLoading = true;
    this.service.getTradingAccountList(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.TradingAccountList = r1.TradingAccountList || [];
        // Auto-select first active MT5 account for MT5 overview if not set
        if (!this.connectedMt5Account && this.TradingAccountList.length > 0) {
          const firstMt5Acc = this.TradingAccountList.find((a: any) => !this.isDeltaAccount(a));
          if (firstMt5Acc) {
            this.viewMt5AccountDetails(firstMt5Acc, false);
          }
        }
      } else {
        this.toastr.error(r1.Message);
      }
      this.dataLoading = false;
    }, () => {
      this.toastr.error('Error while loading trading accounts');
      this.dataLoading = false;
    });
  }

  editAccount(item: any) {
    this.TradingAccount = { ...item };
    this.openConnectModal('manual');
  }

  openNewAccountModal() {
    this.resetForm();
    this.openConnectModal('manual');
  }

  saveTradingAccount() {
    this.isSubmitted = true;
    if (this.formAccount.invalid) {
      this.toastr.error('Please fill in all required fields!');
      return;
    }

    this.TradingAccount.UpdatedBy = this.staffLogin?.StaffLoginId || 1;
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(this.TradingAccount)).toString()
    };

    this.dataLoading = true;
    this.service.saveTradingAccount(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.toastr.success('Trading Account saved successfully!');
        this.closeConnectModal();
        this.getTradingAccountList();
        this.resetForm();
      } else {
        this.toastr.error(r1.Message);
      }
      this.dataLoading = false;
    }, () => {
      this.toastr.error('Error while saving trading account');
      this.dataLoading = false;
    });
  }

  deleteTradingAccount(item: any) {
    if (!confirm(`Are you sure you want to delete ${item.AccountName}?`)) {
      return;
    }

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: item.TradingAccountId })).toString()
    };

    this.dataLoading = true;
    this.service.deleteTradingAccount(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.toastr.success('Trading Account deleted successfully!');
        if (this.connectedMt5Account?.TradingAccountId === item.TradingAccountId) {
          this.connectedMt5Account = null;
          this.mt5OpenPositions = [];
          this.mt5ClosedTrades = [];
        }
        this.getTradingAccountList();
      } else {
        this.toastr.error(r1.Message);
      }
      this.dataLoading = false;
    }, () => {
      this.toastr.error('Error while deleting trading account');
      this.dataLoading = false;
    });
  }

  getAccountTypeName(type: number): string {
    const found = this.AccountTypes.find(x => x.Key === type);
    return found ? found.Value : 'Trading Account';
  }

  /* ---------------------------------------------------------------------- */
  /* MetaTrader 5 Login & Synchronization Engine                            */
  /* ---------------------------------------------------------------------- */

  checkBridgeStatus(): void {
    this.service.getMt5Status().subscribe({
      next: (res: any) => {
        this.bridgeStatus = res;
      },
      error: () => {
        this.bridgeStatus = { IsCompanionRunning: false, TicksFileExists: false };
      }
    });
  }

  openMt5LoginModal(): void {
    this.openConnectModal('mt5');
  }

  onServerPresetChange(serverVal: string): void {
    if (serverVal === 'Custom') {
      this.isCustomServer = true;
      this.mt5LoginForm.Server = '';
      this.mt5LoginForm.Broker = '';
    } else {
      this.isCustomServer = false;
      const found = this.serverPresets.find(p => p.server === serverVal);
      if (found) {
        this.mt5LoginForm.Server = found.server;
        this.mt5LoginForm.Broker = found.broker;
        this.mt5LoginForm.AccountType = found.type;
      }
    }
  }

  togglePasswordVisibility(): void {
    this.mt5LoginForm.ShowPassword = !this.mt5LoginForm.ShowPassword;
  }

  submitMt5Login(): void {
    if (!this.mt5LoginForm.Login) {
      this.toastr.error('Please enter your MT5 Account Login Number!');
      return;
    }

    if (!this.mt5LoginForm.Server) {
      this.toastr.error('Please select or specify an MT5 Broker Server!');
      return;
    }

    this.isMt5LoggingIn = true;
    this.toastr.info(`Authenticating MT5 #${this.mt5LoginForm.Login} on ${this.mt5LoginForm.Server}...`, 'MT5 Login');

    const payload = {
      Login: String(this.mt5LoginForm.Login).trim(),
      Password: this.mt5LoginForm.Password || '',
      Server: this.mt5LoginForm.Server.trim(),
      Broker: this.mt5LoginForm.Broker || 'MetaTrader 5',
      AccountType: this.mt5LoginForm.AccountType,
      InitialBalance: Number(this.mt5LoginForm.InitialBalance) || 100000,
      AutoImportTrades: this.mt5LoginForm.AutoImportTrades,
      SetRiskRules: this.mt5LoginForm.SetRiskRules
    };

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(payload)).toString()
    };

    this.service.mt5Login(obj).subscribe({
      next: (res: any) => {
        this.isMt5LoggingIn = false;
        if (res && res.Success) {
          this.connectedMt5Account = res.Account;
          this.mt5OpenPositions = res.OpenPositions || [];
          this.mt5ClosedTrades = res.ClosedTrades || [];

          if (res.WaitingForMt5) {
            this.syncInfo = {
              tradingAccountId: res.Account?.TradingAccountId || 0,
              broker: res.Account?.Broker,
              server: res.Account?.ServerName,
              accountNumber: res.Account?.AccountNumber
            };
              this.toastr.info(
              `Account #${res.Account?.AccountNumber} saved! Start the Python daemon to stream live broker data: python companions/mt5-bridge/mt5_daemon.py`,
              'MT5 Python Daemon Ready'
            );
            this.closeConnectModal();
            $('#modalSyncInstructions').modal('show');
            this.getTradingAccountList();
            return;
          }

          const imported = res.ImportedCount ?? 0;
          this.toastr.success(
            `Original MT5 Stream Connected! #${res.Account.AccountNumber} on ${res.Account.ServerName}. Ingested ${imported} real broker trade(s) with zero simulation.`,
            'Real MT5 Broker Connected'
          );

          this.closeConnectModal();
          this.getTradingAccountList();
          this.checkBridgeStatus();
        } else {
          this.toastr.error(res?.Message || 'Failed to authenticate MT5 credentials.');
        }
      },
      error: (err) => {
        this.isMt5LoggingIn = false;
        const msg = err?.error?.Message || 'Could not communicate with MT5 backend bridge.';
        this.toastr.error(msg, 'MT5 Login Failed');
      }
    });
  }

  viewMt5AccountDetails(account: any, notify: boolean = true): void {
    if (!account) return;

    this.connectedMt5Account = {
      ...account,
      FloatingPnL: (account.CurrentEquity || 0) - (account.CurrentBalance || 0),
      Leverage: 100,
      Margin: 0,
      FreeMargin: account.CurrentEquity || 0,
      MarginLevel: 0
    };

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: account.TradingAccountId })).toString()
    };

    this.service.getMt5Positions(obj).subscribe({
      next: (res: any) => {
        if (res && res.OpenPositions) {
          this.mt5OpenPositions = res.OpenPositions;
        } else {
          this.mt5OpenPositions = [];
        }
      }
    });

    // Also load genuine closed trades from database for this account
    const tradeReq: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: account.TradingAccountId })).toString()
    };
    this.service.getTradeList(tradeReq).subscribe({
      next: (res: any) => {
        if (res && res.TradeList) {
          this.mt5ClosedTrades = res.TradeList;
        } else {
          this.mt5ClosedTrades = [];
        }
        if (notify) {
          this.toastr.info(`Displaying MT5 Live Hub for #${account.AccountNumber}`, 'Real MT5 Data');
        }
      }
    });
  }

  syncMt5Live(account?: any): void {
    const target = account || this.connectedMt5Account;
    if (!target) {
      this.toastr.warning('Please select an MT5 account to synchronize.');
      return;
    }

    if (this.isSyncing) return;
    this.isSyncing = true;

    // Resolve valid database ID and account number from target or connected account
    const accId = target.TradingAccountId || target.id || target.tradingAccountId || this.connectedMt5Account?.TradingAccountId || 0;
    const accNum = target.AccountNumber || target.accountNumber || this.connectedMt5Account?.AccountNumber || '';
    const broker = target.Broker || target.broker || '';
    const server = target.ServerName || target.server || '';

    this.toastr.info(`Querying MetaTrader 5 via Python IPC daemon (#${accNum || accId})...`, 'MT5 Local Sync');

    const payload = {
      TradingAccountId: accId,
      AccountNumber: String(accNum),
      Login: String(accNum),
      Broker: broker,
      ServerName: server
    };

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(payload)).toString()
    };

    this.service.mt5Sync(obj).subscribe({
      next: (res: any) => {
        this.isSyncing = false;
        if (res && res.Success) {
          this.connectedMt5Account = res.Account;
          this.mt5OpenPositions = res.OpenPositions || [];
          this.mt5ClosedTrades = res.ClosedTrades || [];

          this.toastr.success(
            `Original MT5 Data Synced! Balance: $${res.Account.CurrentBalance.toLocaleString()} | Equity: $${res.Account.CurrentEquity.toLocaleString()} (${res.NewTradesImported} real trades).`,
            'Real MT5 Synced'
          );
          $('#modalSyncInstructions').modal('hide');
          this.getTradingAccountList();
          this.checkBridgeStatus();
        } else if (res && res.WaitingForMt5) {
          this.syncInfo = {
            tradingAccountId: accId || res.Account?.TradingAccountId || 0,
            broker: broker || res.Account?.Broker,
            server: server || res.Account?.ServerName,
            accountNumber: accNum || res.Account?.AccountNumber
          };
          this.toastr.warning(res.Message, 'MT5 Daemon Awaiting Connection');
          $('#modalSyncInstructions').modal('show');
        } else {
          this.toastr.warning(res?.Message || 'Sync failed.');
        }
      },
      error: (err) => {
        this.isSyncing = false;
        const msg = err?.error?.Message || 'MT5 Sync failed. Ensure local terminal or companion is active.';
        this.toastr.error(msg, 'Sync Failed');
      }
    });
  }

  disconnectMt5(): void {
    this.connectedMt5Account = null;
    this.mt5OpenPositions = [];
    this.mt5ClosedTrades = [];
    this.toastr.info('MT5 Live Hub closed. Accounts remain saved in database.', 'MT5 Disconnected');
  }

  syncMt5Account(account: any): void {
    this.syncMt5Live(account);
  }

  /* ---------------------------------------------------------------------- */
  /* Automatic MT5 Detection & Background Auto-Sync                         */
  /* ---------------------------------------------------------------------- */

  autoFetchFromMt5(quiet: boolean = false): void {
    this.isAutoDetecting = true;
    this.autoDetectError = '';

    const targetAccountNum = this.TradingAccount?.AccountNumber || '';
    this.service.getMt5AutoDetect(targetAccountNum).subscribe({
      next: (res: any) => {
        this.isAutoDetecting = false;
        if (res && res.Detected) {
          this.autoDetectedInfo = res;
          this.autoDetectError = '';

          // Auto-fill account form strictly from MT5
          if (res.Login) {
            this.TradingAccount.AccountNumber = String(res.Login);
          }
          if (res.Broker) {
            this.TradingAccount.Broker = res.Broker;
          }
          if (res.Server) {
            this.TradingAccount.ServerName = res.Server;
          }
          if (res.Currency) {
            this.TradingAccount.Currency = res.Currency;
          }
          if (res.Balance !== undefined && res.Balance !== null) {
            this.TradingAccount.CurrentBalance = res.Balance;
            if (!this.TradingAccount.TradingAccountId || !this.TradingAccount.InitialBalance || this.TradingAccount.InitialBalance === 100000) {
              this.TradingAccount.InitialBalance = res.Balance;
            }
          }
          if (res.Equity !== undefined && res.Equity !== null) {
            this.TradingAccount.CurrentEquity = res.Equity;
          }
          if (!this.TradingAccount.AccountName || this.TradingAccount.AccountName.trim() === '') {
            this.TradingAccount.AccountName = res.Broker ? `${res.Broker} #${res.Login}` : `MT5 #${res.Login}`;
          }

          // Auto-select matching account type
          if (res.Server) {
            const srvLower = res.Server.toLowerCase();
            if (srvLower.includes('demo') || srvLower.includes('trial')) {
              this.TradingAccount.AccountType = 1;
            } else if (srvLower.includes('ftmo') || srvLower.includes('funded') || srvLower.includes('topstep')) {
              this.TradingAccount.AccountType = 3;
            } else if (srvLower.includes('real') || srvLower.includes('live')) {
              this.TradingAccount.AccountType = 2;
            }
          }

          if (!quiet) {
            this.toastr.success(
              `Auto-fetched from MT5 #${res.Login}: Balance $${res.Balance} | ${res.Broker}`,
              'MT5 Data Auto-Fetched'
            );
          }
        } else {
          this.autoDetectedInfo = null;
          this.autoDetectError = res?.Message || 'No live MT5 terminal snapshot detected in Terminal Common Files.';
          if (!quiet) {
            this.toastr.warning(this.autoDetectError, 'MT5 Awaiting Sync EA');
          }
        }
      },
      error: () => {
        this.isAutoDetecting = false;
        this.autoDetectedInfo = null;
        this.autoDetectError = 'Could not reach MT5 local bridge. Ensure local companion service is active.';
        if (!quiet) {
          this.toastr.error(this.autoDetectError, 'MT5 Bridge Offline');
        }
      }
    });
  }

  openSyncInstructions(): void {
    $('#modalSyncInstructions').modal('show');
  }

  private setupBackgroundAutoSync(): void {
    if (this.autoSyncInterval) {
      clearInterval(this.autoSyncInterval);
    }
    this.autoSyncInterval = setInterval(() => {
      if (this.autoSyncEnabled && !this.isSyncing && this.connectedMt5Account) {
        this.silentMt5Sync();
      }
    }, 10000); // Live poll MT5 every 10 seconds
  }

  silentMt5Sync(): void {
    if (!this.connectedMt5Account || this.isSyncing) return;
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: this.connectedMt5Account.TradingAccountId })).toString()
    };
    this.service.mt5Sync(obj).subscribe({
      next: (res: any) => {
        if (res && res.Success) {
          this.connectedMt5Account = res.Account;
          this.mt5OpenPositions = res.OpenPositions || [];
          if (res.NewTradesImported > 0) {
            this.toastr.info(`Auto-ingested ${res.NewTradesImported} new trade(s) from MetaTrader 5`, 'MT5 Auto-Sync');
            this.viewMt5AccountDetails(this.connectedMt5Account, false);
            this.getTradingAccountList();
          }
        }
      },
      error: () => {}
    });
  }

  /* ---------------------------------------------------------------------- */
  /* MetaApi Cloud Integration Methods                                      */
  /* ---------------------------------------------------------------------- */

  openMetaApiConnectModal(): void {
    this.openConnectModal('metaapi');
  }

  toggleMetaApiPassword(): void {
    this.metaApiConnectForm.ShowPassword = !this.metaApiConnectForm.ShowPassword;
  }

  loadMetaApiAccounts(): void {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({})).toString()
    };
    this.isMetaApiLoading = true;
    this.service.getMetaApiAccounts(obj).subscribe({
      next: (res: any) => {
        this.isMetaApiLoading = false;
        if (res && res.Success) {
          this.metaApiAccounts = res.Accounts || [];
          if (this.selectedCloudAccount) {
            const updated = this.metaApiAccounts.find(a => a.TradingAccountId === this.selectedCloudAccount.TradingAccountId);
            if (updated) this.selectedCloudAccount = updated;
          }
        }
      },
      error: () => {
        this.isMetaApiLoading = false;
      }
    });
  }

  submitMetaApiConnect(): void {
    if (!this.metaApiConnectForm.Login || String(this.metaApiConnectForm.Login).trim() === '') {
      this.toastr.error('Please enter MT5 Account Login Number!');
      return;
    }
    if (!this.metaApiConnectForm.Server || String(this.metaApiConnectForm.Server).trim() === '') {
      this.toastr.error('Please enter Broker Server name!');
      return;
    }
    if (!this.metaApiConnectForm.Password || String(this.metaApiConnectForm.Password).trim() === '') {
      this.toastr.error('Please enter MT5 Investor Password!');
      return;
    }

    this.isMetaApiConnecting = true;
    const loginStr = String(this.metaApiConnectForm.Login).trim();
    const serverStr = String(this.metaApiConnectForm.Server).trim();
    const nameStr = this.metaApiConnectForm.AccountName || `${serverStr} #${loginStr}`;

    this.toastr.info(`Connecting #${loginStr} to MetaApi Cloud...`, 'MetaApi Cloud');

    const payload = {
      AccountName: nameStr,
      Login: loginStr,
      Password: this.metaApiConnectForm.Password.trim(),
      Server: serverStr,
      Platform: this.metaApiConnectForm.Platform || 'mt5',
      Region: this.metaApiConnectForm.Region || 'new-york',
      AccountType: this.metaApiConnectForm.AccountType || 3,
      InitialBalance: Number(this.metaApiConnectForm.InitialBalance) || 100000
    };

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(payload)).toString()
    };

    this.service.connectMetaApiAccount(obj).subscribe({
      next: (res: any) => {
        this.isMetaApiConnecting = false;
        if (res && res.Success) {
          this.toastr.success(res.Message || 'Connected to MetaApi Cloud!', 'MetaApi Success');
          this.metaApiConnectForm.Password = '';
          this.closeConnectModal();
          this.loadMetaApiAccounts();
          this.getTradingAccountList();
          if (res.Account) {
            this.viewCloudAccountDetails(res.Account);
          }
        } else {
          this.toastr.error(res?.Message || 'Failed to connect account.');
        }
      },
      error: (err: any) => {
        this.isMetaApiConnecting = false;
        this.toastr.error(err?.error?.Message || 'MetaApi connection failed. Check server and credentials.');
      }
    });
  }

  syncCloudAccount(account: any, forceInitial: boolean = false): void {
    if (!account) return;
    this.isMetaApiSyncing = true;
    this.toastr.info(`Synchronizing MT5 Cloud #${account.Login || account.AccountNumber}...`, 'MetaApi Sync');

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({
        TradingAccountId: account.TradingAccountId,
        ForceInitial: forceInitial
      })).toString()
    };

    this.service.syncMetaApiAccount(obj).subscribe({
      next: (res: any) => {
        this.isMetaApiSyncing = false;
        if (res && res.Success) {
          const r = res.Result;
          this.toastr.success(
            `${r.Message} Balance: $${r.NewBalance.toLocaleString()} | Equity: $${r.NewEquity.toLocaleString()}`,
            'MetaApi Synced'
          );
          this.loadMetaApiAccounts();
          this.getTradingAccountList();
          this.viewCloudAccountDetails(account);
        } else {
          this.toastr.warning(res?.Message || 'Sync completed with warnings.');
        }
      },
      error: (err: any) => {
        this.isMetaApiSyncing = false;
        this.toastr.error(err?.error?.Message || 'Synchronization failed. Check connection status.');
      }
    });
  }

  checkCloudStatus(account: any): void {
    if (!account) return;
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: account.TradingAccountId })).toString()
    };
    this.service.getMetaApiConnectionStatus(obj).subscribe({
      next: (res: any) => {
        if (res && res.Success && res.Status) {
          this.toastr.info(`Terminal: ${res.Status.ConnectionStatus} (${res.Status.State})`, 'MetaApi Status');
          this.loadMetaApiAccounts();
          if (this.selectedCloudAccount && this.selectedCloudAccount.TradingAccountId === account.TradingAccountId) {
            this.selectedCloudAccount = res.Status;
          }
        }
      },
      error: (err: any) => {
        this.toastr.error(err?.error?.Message || 'Failed to check status.');
      }
    });
  }

  deployCloudAccount(account: any): void {
    if (!account) return;
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: account.TradingAccountId })).toString()
    };
    this.service.deployMetaApiAccount(obj).subscribe({
      next: (res: any) => {
        this.toastr.info('Deployment container requested.', 'MetaApi Deploy');
        setTimeout(() => this.checkCloudStatus(account), 3000);
      },
      error: (err: any) => {
        this.toastr.error(err?.error?.Message || 'Deployment request failed.');
      }
    });
  }

  disconnectCloudAccount(account: any): void {
    if (!account) return;
    if (!confirm(`Disconnect MetaApi Cloud account #${account.Login || account.AccountNumber}? (Trade history remains saved)`)) {
      return;
    }
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: account.TradingAccountId })).toString()
    };
    this.service.disconnectMetaApiAccount(obj).subscribe({
      next: (res: any) => {
        this.toastr.success('Cloud container stopped and account disconnected.');
        this.loadMetaApiAccounts();
        if (this.selectedCloudAccount && this.selectedCloudAccount.TradingAccountId === account.TradingAccountId) {
          this.selectedCloudAccount = null;
        }
      },
      error: (err: any) => {
        this.toastr.error(err?.error?.Message || 'Disconnect failed.');
      }
    });
  }

  viewCloudAccountDetails(account: any): void {
    this.selectedCloudAccount = account;
    this.activeCloudTab = 'positions';
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: account.TradingAccountId })).toString()
    };

    this.service.getMetaApiPositions(obj).subscribe({
      next: (res: any) => {
        this.cloudPositions = res?.Positions || [];
      },
      error: () => { this.cloudPositions = []; }
    });

    this.service.getMetaApiOrders(obj).subscribe({
      next: (res: any) => {
        this.cloudOrders = res?.Orders || [];
      },
      error: () => { this.cloudOrders = []; }
    });

    this.service.getMetaApiConsolidatedTrades(obj).subscribe({
      next: (res: any) => {
        this.cloudTrades = res?.Trades || [];
      },
      error: () => { this.cloudTrades = []; }
    });

    this.service.getMetaApiSyncStatus(obj).subscribe({
      next: (res: any) => {
        this.cloudDiagnostics = res;
      },
      error: () => { this.cloudDiagnostics = null; }
    });
  }

  closeCloudStation(): void {
    this.selectedCloudAccount = null;
  }

  /* ---------------------------------------------------------------------- */
  /* Delta Exchange Broker & Exchange Connections Methods                   */
  /* ---------------------------------------------------------------------- */

  detectPublicIp(): void {
    this.isDetectingIp = true;
    fetch('https://api64.ipify.org?format=json')
      .then(r => r.json())
      .then(data => {
        this.currentPublicIp = data.ip || '';
        this.isDetectingIp = false;
        const lastIp = localStorage.getItem(this.lastKnownIpKey);
        if (lastIp && lastIp !== this.currentPublicIp) {
          console.warn(`[MyTradeLab] Your public IP changed from ${lastIp} to ${this.currentPublicIp}. Update Delta Exchange whitelist!`);
        }
        if (this.currentPublicIp) {
          localStorage.setItem(this.lastKnownIpKey, this.currentPublicIp);
        }
      })
      .catch(() => {
        fetch('https://api.ipify.org?format=json')
          .then(r => r.json())
          .then(data => {
            this.currentPublicIp = data.ip || '';
            this.isDetectingIp = false;
          })
          .catch(() => {
            this.isDetectingIp = false;
            this.currentPublicIp = '';
          });
      });
  }

  copyIpToClipboard(): void {
    if (!this.currentPublicIp) return;
    navigator.clipboard.writeText(this.currentPublicIp).then(() => {
      this.ipCopied = true;
      setTimeout(() => this.ipCopied = false, 2500);
    }).catch(() => {
      const el = document.createElement('textarea');
      el.value = this.currentPublicIp;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      this.ipCopied = true;
      setTimeout(() => this.ipCopied = false, 2500);
    });
  }

  getIpChangedWarning(): string {
    const lastIp = localStorage.getItem(this.lastKnownIpKey);
    if (lastIp && lastIp !== this.currentPublicIp && this.currentPublicIp) {
      return `⚠️ IP changed from ${lastIp} to ${this.currentPublicIp}. Update Delta Exchange whitelist!`;
    }
    return '';
  }

  loadDeltaAccounts(quiet: boolean = false): void {
    if (!quiet) {
      this.deltaLoading = true;
      this.deltaErrorMessage = '';
    }
    this.service.getDeltaAccounts(this.buildRequest({})).subscribe({
      next: (res: any) => {
        this.deltaLoading = false;
        if (res && res.Accounts) {
          this.deltaAccounts = res.Accounts;
        } else if (res && res.Data) {
          this.deltaAccounts = res.Data;
        } else {
          this.deltaAccounts = [];
        }

        if (!quiet && this.deltaAutoScanEnabled) {
          this.runSilentDeltaAutoScan();
        }
      },
      error: (err: any) => {
        this.deltaLoading = false;
        this.deltaErrorMessage = 'Failed to load Delta Exchange accounts: ' + (err.error?.Message || err.message);
      }
    });
  }

  setupDeltaAutoScan(): void {
    if (this.deltaAutoScanInterval) {
      clearInterval(this.deltaAutoScanInterval);
      this.deltaAutoScanInterval = null;
    }
    this.deltaAutoScanInterval = setInterval(() => {
      if (this.deltaAutoScanEnabled && !this.deltaSyncingAccountId) {
        this.runSilentDeltaAutoScan();
      }
    }, 20000);
  }

  toggleDeltaAutoScan(): void {
    this.deltaAutoScanEnabled = !this.deltaAutoScanEnabled;
    if (this.deltaAutoScanEnabled) {
      this.setupDeltaAutoScan();
      this.runSilentDeltaAutoScan();
      this.toastr.info('Delta Exchange automatic scanning activated (20s interval).', 'Auto-Scan Enabled');
    } else {
      if (this.deltaAutoScanInterval) {
        clearInterval(this.deltaAutoScanInterval);
        this.deltaAutoScanInterval = null;
      }
      this.toastr.warning('Delta Exchange automatic scanning paused.', 'Auto-Scan Paused');
    }
  }

  runSilentDeltaAutoScan(): void {
    if (!this.deltaAccounts || this.deltaAccounts.length === 0) return;
    const connected = this.deltaAccounts.filter((a: any) => a.ConnectionStatus === 'CONNECTED');
    if (connected.length === 0) return;

    for (const acc of connected) {
      const payload = {
        TradingAccountId: acc.TradingAccountId,
        ForceInitial: false
      };
      this.service.syncDeltaAccount(this.buildRequest(payload)).subscribe({
        next: (res: any) => {
          if (res && res.Success) {
            this.deltaLastAutoScanTime = new Date();
            this.loadDeltaAccounts(true);
            this.getTradingAccountList();
          }
        },
        error: () => {}
      });
    }
  }

  openDeltaModal(): void {
    this.deltaForm = {
      AccountName: 'Delta India Main',
      ApiKey: '',
      ApiSecret: '',
      Environment: 'IndiaProduction',
      Currency: 'INR',
      InitialBalance: 0
    };
    this.openConnectModal('delta');
  }

  closeDeltaModal(): void {
    this.closeConnectModal();
  }

  testDeltaConnection(): void {
    if (!this.deltaForm.ApiKey || !this.deltaForm.ApiSecret) {
      this.deltaTestSuccess = false;
      this.deltaTestMessage = 'Please enter both API Key and API Secret.';
      return;
    }

    this.isDeltaTesting = true;
    this.deltaTestSuccess = null;
    this.deltaTestMessage = '';

    const payload = {
      ApiKey: this.deltaForm.ApiKey.trim(),
      ApiSecret: this.deltaForm.ApiSecret.trim(),
      Environment: this.deltaForm.Environment
    };

    this.service.testDeltaConnection(this.buildRequest(payload)).subscribe({
      next: (res: any) => {
        this.isDeltaTesting = false;
        this.deltaTestSuccess = res.Success;
        this.deltaTestMessage = res.Message;
      },
      error: (err: any) => {
        this.isDeltaTesting = false;
        this.deltaTestSuccess = false;
        this.deltaTestMessage = 'Connection test failed: ' + (err.error?.Message || err.message);
      }
    });
  }

  connectDeltaAccount(): void {
    if (!this.deltaForm.ApiKey || !this.deltaForm.ApiSecret) {
      this.toastr.warning('Please provide both API Key and API Secret.', 'Validation');
      return;
    }

    this.isDeltaConnecting = true;
    this.deltaErrorMessage = '';

    const payload = {
      AccountName: this.deltaForm.AccountName.trim() || 'Delta Exchange',
      ApiKey: this.deltaForm.ApiKey.trim(),
      ApiSecret: this.deltaForm.ApiSecret.trim(),
      Environment: this.deltaForm.Environment,
      Currency: this.deltaForm.Currency || 'INR',
      InitialBalance: this.deltaForm.InitialBalance || 0
    };

    this.service.connectDeltaAccount(this.buildRequest(payload)).subscribe({
      next: (res: any) => {
        this.isDeltaConnecting = false;
        if (res.Success) {
          this.closeDeltaModal();
          this.loadDeltaAccounts();
          this.getTradingAccountList();
          this.toastr.success('Delta Exchange account connected successfully!', 'Connected');
        } else {
          this.deltaErrorMessage = res.Message || 'Failed to connect Delta Exchange.';
          this.toastr.error(this.deltaErrorMessage, 'Connection Error');
        }
      },
      error: (err: any) => {
        this.isDeltaConnecting = false;
        this.deltaErrorMessage = 'Connection error: ' + (err.error?.Message || err.message);
        this.toastr.error(this.deltaErrorMessage, 'Connection Failed');
      }
    });
  }

  syncDeltaAccount(acc: any, forceInitial: boolean = false): void {
    if (!acc || !acc.TradingAccountId) return;

    this.deltaSyncingAccountId = acc.TradingAccountId;
    const payload = {
      TradingAccountId: acc.TradingAccountId,
      ForceInitial: forceInitial
    };

    this.service.syncDeltaAccount(this.buildRequest(payload)).subscribe({
      next: (res: any) => {
        this.deltaSyncingAccountId = null;
        if (res.Success) {
          this.deltaLastAutoScanTime = new Date();
          this.loadDeltaAccounts(true);
          this.getTradingAccountList();
          this.toastr.success(`Synchronization completed: ${res.Result?.TradesAggregated ?? 0} trades, ${res.Result?.PositionsFetched ?? 0} positions.`, 'Sync Successful');
        } else {
          this.toastr.error('Sync failed: ' + (res.Message || 'Unknown error.'), 'Sync Error');
        }
      },
      error: (err: any) => {
        this.deltaSyncingAccountId = null;
        this.toastr.error('Sync error: ' + (err.error?.Message || err.message), 'Sync Failed');
      }
    });
  }

  disconnectDeltaAccount(acc: any): void {
    if (!acc || !acc.TradingAccountId) return;
    if (!confirm(`Are you sure you want to disconnect Delta Exchange account "${acc.AccountName}"?`)) {
      return;
    }

    const payload = { TradingAccountId: acc.TradingAccountId };
    this.service.disconnectDeltaAccount(this.buildRequest(payload)).subscribe({
      next: () => {
        this.toastr.success(`Disconnected "${acc.AccountName}".`);
        this.loadDeltaAccounts();
        this.getTradingAccountList();
      },
      error: (err: any) => {
        this.toastr.error('Failed to disconnect: ' + (err.error?.Message || err.message));
      }
    });
  }
}
