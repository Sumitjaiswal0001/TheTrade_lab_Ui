import { Component, OnInit } from '@angular/core';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { RequestModel } from '../../utils/interface';

interface ChecklistItem {
  TradingGoalChecklistItemId?: number;
  Title: string;
  IsCompleted: boolean;
  SortOrder: number;
}

interface GoalItem {
  TradingGoalId: number;
  TradingAccountId: number;
  AccountName?: string;
  Currency?: string;
  Title: string;
  Period: string;
  TargetDate: string;
  Description?: string;
  SuccessMetrics?: string;
  RawSuccessMetrics?: string;
  IsAutoTracked?: boolean;
  AutoMetricType?: string;
  AutoTargetValue?: number;
  AutoCurrentValue?: number;
  IsLimitBreached?: boolean;
  Progress: number;
  IsCompleted: boolean;
  CompletedDate?: string;
  IsOverdue: boolean;
  ChecklistItems: ChecklistItem[];
}

@Component({
  selector: 'app-goals',
  templateUrl: './goals.component.html',
  styleUrls: ['./goals.component.css']
})
export class GoalsComponent implements OnInit {
  tradingAccounts: any[] = [];
  selectedAccountId: number = 0;

  activePeriodFilter: string = 'All';
  periodFilters: string[] = ['All', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Annual'];

  activeStatusFilter: string = 'Active';
  statusFilters: string[] = ['All', 'Active', 'Completed'];

  autoMetricOptions = [
    { key: 'PROFIT_PERCENT', label: 'Profit Growth Target % (Auto)', hint: 'Tracks % return on account capital (e.g. 100% to 2x account)', unit: '%' },
    { key: 'PROFIT_TARGET', label: 'Net Profit Amount Target (Auto)', hint: 'Tracks period closed Net P&L in currency', unit: 'CURRENCY' },
    { key: 'ACCOUNT_BALANCE', label: 'Grow Account Balance To (Auto)', hint: 'Tracks live balance/equity on the linked account', unit: 'CURRENCY' },
    { key: 'MAX_LOSS_AMOUNT', label: 'Daily / Period Max Loss Amount (Auto Guard)', hint: 'Alerts if period loss exceeds your exact loss cap', unit: 'CURRENCY' },
    { key: 'MAX_DRAWDOWN', label: 'Max Drawdown Limit % (Auto Guard)', hint: 'Monitors period loss % against capital limit', unit: '%' },
    { key: 'MAX_LOSS_TRADES', label: 'Max Losing Trades Limit (Auto Guard)', hint: 'Limits losing trades per day or week to prevent revenge trading', unit: 'Losses' },
    { key: 'WIN_RATE', label: 'Win Rate Target % (Auto)', hint: 'Tracks winning trade % in the selected period', unit: '%' },
    { key: 'TRADE_COUNT', label: 'Trades Executed Target (Auto)', hint: 'Tracks number of closed trades in the period', unit: 'Trades' },
    { key: 'PROFIT_FACTOR', label: 'Profit Factor Target (Auto)', hint: 'Tracks gross profit / gross loss ratio', unit: 'PF' },
    { key: 'MANUAL', label: 'Manual / Checklist Only', hint: 'Update progress manually or via action checklist items', unit: '' }
  ];

  quickPresets = [
    { label: '100% Profit Target', title: '100% Account Profit Target', type: 'PROFIT_PERCENT', target: 100, period: 'Monthly', note: 'Double account capital with strict risk rules' },
    { label: '10% Prop Challenge', title: 'Pass 10% Profit Target', type: 'PROFIT_PERCENT', target: 10, period: 'Monthly', note: 'Steady evaluation phase target' },
    { label: '2x Account Balance', title: 'Grow Account Balance 2x', type: 'ACCOUNT_BALANCE', target: 0, period: 'Quarterly', note: 'Scale account equity steadily' },
    { label: 'Daily Max Loss Limit', title: 'Respect Daily Max Loss Cap', type: 'MAX_LOSS_AMOUNT', target: 500, period: 'Daily', note: 'Stop trading immediately if daily loss cap hits' },
    { label: '3% Daily Drawdown', title: 'Keep Daily Drawdown Under 3%', type: 'MAX_DRAWDOWN', target: 3, period: 'Daily', note: 'Strict prop-firm daily risk limit' },
    { label: 'Max 2 Losses / Day', title: 'Max 2 Losing Trades Per Day', type: 'MAX_LOSS_TRADES', target: 2, period: 'Daily', note: 'Walk away after 2 losses to avoid tilt' },
    { label: '60% Win Rate', title: 'Achieve 60% Setup Win Rate', type: 'WIN_RATE', target: 60, period: 'Weekly', note: 'Only execute high-probability setups' }
  ];

  goals: GoalItem[] = [];
  dataLoading: boolean = false;
  isSyncingAccount: boolean = false;

  // Sliding panel state
  isPanelOpen: boolean = false;
  isSaving: boolean = false;

  goalForm: {
    TradingGoalId: number;
    TradingAccountId: number;
    Title: string;
    Period: string;
    TargetDate: string;
    Description: string;
    SuccessMetrics: string;
    AutoMetricType: string;
    AutoTargetValue: number | null;
    Progress: number;
    IsCompleted: boolean;
    ChecklistItems: ChecklistItem[];
  } = this.getEmptyForm();

  newChecklistText: string = '';

  constructor(
    private appService: AppService,
    private localService: LocalService
  ) {}

  private buildRequest(data: any = {}): RequestModel {
    return {
      request: this.localService.encrypt(JSON.stringify(data)).toString()
    };
  }

  ngOnInit(): void {
    this.loadTradingAccounts();
  }

  loadTradingAccounts(): void {
    this.appService.getTradingAccountList(this.buildRequest({ Status: 1 })).subscribe({
      next: (res: any) => {
        if (res && res.TradingAccountList && res.TradingAccountList.length > 0) {
          this.tradingAccounts = res.TradingAccountList;
          this.selectedAccountId = this.tradingAccounts[0].TradingAccountId;
          this.loadGoals();
        } else if (res && res.data && res.data.length > 0) {
          this.tradingAccounts = res.data;
          this.selectedAccountId = this.tradingAccounts[0].TradingAccountId;
          this.loadGoals();
        }
      },
      error: (err: any) => {
        console.error('Error fetching trading accounts', err);
      }
    });
  }

  onAccountChange(): void {
    this.loadGoals();
  }

  setPeriodFilter(period: string): void {
    this.activePeriodFilter = period;
    this.loadGoals();
  }

  setStatusFilter(status: string): void {
    this.activeStatusFilter = status;
    this.loadGoals();
  }

  loadGoals(): void {
    this.dataLoading = true;
    const filter = {
      TradingAccountId: this.selectedAccountId || 0,
      Period: this.activePeriodFilter,
      StatusFilter: this.activeStatusFilter
    };

    this.appService.getGoalList({ request: JSON.stringify(filter) }).subscribe({
      next: (res: any) => {
        this.dataLoading = false;
        if (res && (res.Data || res.data)) {
          this.goals = res.Data || res.data;
        } else if (Array.isArray(res)) {
          this.goals = res;
        } else {
          this.goals = [];
        }
      },
      error: (err: any) => {
        this.dataLoading = false;
        console.error('Error loading goals', err);
      }
    });
  }

  syncAccountAndRefresh(): void {
    const acc = this.getSelectedAccount();
    if (!acc || this.isSyncingAccount) {
      this.loadGoals();
      return;
    }

    const broker = (acc.Broker || '').toLowerCase();
    const name = (acc.AccountName || '').toLowerCase();
    const isDelta = acc.Provider === 'DeltaExchange' || broker.includes('delta') || name.includes('delta');

    if (isDelta) {
      this.isSyncingAccount = true;
      this.appService.syncDeltaAccount(this.buildRequest({ TradingAccountId: acc.TradingAccountId, ForceInitial: false })).subscribe({
        next: () => {
          this.isSyncingAccount = false;
          this.loadTradingAccounts();
        },
        error: () => {
          this.isSyncingAccount = false;
          this.loadGoals();
        }
      });
      return;
    }

    if (acc.MetaApiAccountId) {
      this.isSyncingAccount = true;
      this.appService.syncMetaApiAccount(this.buildRequest({ TradingAccountId: acc.TradingAccountId })).subscribe({
        next: () => {
          this.isSyncingAccount = false;
          this.loadTradingAccounts();
        },
        error: () => {
          this.isSyncingAccount = false;
          this.loadGoals();
        }
      });
      return;
    }

    this.loadGoals();
  }

  getSelectedAccount(): any {
    return (this.tradingAccounts || []).find(a => a.TradingAccountId === Number(this.selectedAccountId)) || this.tradingAccounts?.[0] || null;
  }

  getCurrencySymbol(currency?: string): string {
    const acc = this.getSelectedAccount();
    const cur = (currency || acc?.Currency || 'USD').toUpperCase();
    if (cur === 'INR' || (acc?.Broker || '').toLowerCase().includes('india')) return '₹';
    return '$';
  }

  getMetricOption(key?: string): any {
    return this.autoMetricOptions.find(m => m.key === (key || 'MANUAL')) || this.autoMetricOptions[0];
  }

  getMetricUnitSuffix(type?: string, currency?: string): string {
    const opt = this.getMetricOption(type);
    if (opt.unit === 'CURRENCY') return this.getCurrencySymbol(currency);
    return opt.unit;
  }

  formatMetricValue(goal: GoalItem, value: number | undefined): string {
    const num = Number(value || 0);
    const type = goal.AutoMetricType || 'MANUAL';
    const cur = this.getCurrencySymbol(goal.Currency);
    if (type === 'PROFIT_TARGET' || type === 'ACCOUNT_BALANCE' || type === 'MAX_LOSS_AMOUNT') {
      const sign = num < 0 ? '-' : '';
      return `${sign}${cur}${Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (type === 'WIN_RATE' || type === 'MAX_DRAWDOWN' || type === 'PROFIT_PERCENT') {
      return `${num.toFixed(1)}%`;
    }
    if (type === 'TRADE_COUNT') {
      return `${Math.round(num)} trades`;
    }
    if (type === 'MAX_LOSS_TRADES') {
      return `${Math.round(num)} losses`;
    }
    if (type === 'PROFIT_FACTOR') {
      return `${num.toFixed(2)} PF`;
    }
    return String(num);
  }

  isGuardMetric(type?: string): boolean {
    return type === 'MAX_DRAWDOWN' || type === 'MAX_LOSS_AMOUNT' || type === 'MAX_LOSS_TRADES';
  }

  applyQuickPreset(preset: any): void {
    const acc = this.getSelectedAccount();
    let target = preset.target;
    if (preset.type === 'ACCOUNT_BALANCE') {
      const curBal = Number(acc?.CurrentBalance || acc?.InitialBalance || 500);
      target = curBal > 0 ? Math.round(curBal * 2) : 1000;
    } else if (preset.type === 'MAX_LOSS_AMOUNT') {
      const curBal = Number(acc?.CurrentBalance || acc?.InitialBalance || 5000);
      target = curBal > 0 ? Math.max(50, Math.round(curBal * 0.05)) : 500;
    }

    this.goalForm.Title = preset.title;
    this.goalForm.AutoMetricType = preset.type;
    this.goalForm.AutoTargetValue = target;
    this.goalForm.Period = preset.period;
    this.goalForm.SuccessMetrics = preset.note;

    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + (preset.period === 'Daily' ? 1 : (preset.period === 'Monthly' ? 30 : (preset.period === 'Quarterly' ? 90 : 7))));
    this.goalForm.TargetDate = targetDate.toISOString().split('T')[0];
  }

  getAutoTrackedCount(): number {
    return (this.goals || []).filter(g => g.IsAutoTracked).length;
  }

  getCompletedGoalsCount(): number {
    return (this.goals || []).filter(g => g.IsCompleted).length;
  }

  getAverageProgress(): number {
    if (!this.goals || this.goals.length === 0) return 0;
    const sum = this.goals.reduce((s, g) => s + Number(g.Progress || 0), 0);
    return Math.round(sum / this.goals.length);
  }

  getEmptyForm() {
    const today = new Date();
    today.setDate(today.getDate() + 7);
    const dateStr = today.toISOString().split('T')[0];

    return {
      TradingGoalId: 0,
      TradingAccountId: this.selectedAccountId || 0,
      Title: '',
      Period: 'Weekly',
      TargetDate: dateStr,
      Description: '',
      SuccessMetrics: '',
      AutoMetricType: 'PROFIT_PERCENT',
      AutoTargetValue: null as number | null,
      Progress: 0,
      IsCompleted: false,
      ChecklistItems: [] as ChecklistItem[]
    };
  }

  openCreatePanel(): void {
    this.goalForm = this.getEmptyForm();
    this.goalForm.TradingAccountId = this.selectedAccountId;
    this.newChecklistText = '';
    this.isPanelOpen = true;
  }

  openEditPanel(goal: GoalItem): void {
    this.goalForm = {
      TradingGoalId: goal.TradingGoalId,
      TradingAccountId: goal.TradingAccountId,
      Title: goal.Title,
      Period: goal.Period || 'Weekly',
      TargetDate: goal.TargetDate ? goal.TargetDate.split('T')[0] : '',
      Description: goal.Description || '',
      SuccessMetrics: goal.SuccessMetrics || '',
      AutoMetricType: goal.AutoMetricType || 'MANUAL',
      AutoTargetValue: goal.AutoTargetValue && goal.AutoTargetValue > 0 ? goal.AutoTargetValue : null,
      Progress: goal.Progress || 0,
      IsCompleted: goal.IsCompleted || false,
      ChecklistItems: (goal.ChecklistItems || []).map(item => ({
        TradingGoalChecklistItemId: item.TradingGoalChecklistItemId,
        Title: item.Title,
        IsCompleted: item.IsCompleted,
        SortOrder: item.SortOrder
      }))
    };
    this.newChecklistText = '';
    this.isPanelOpen = true;
  }

  closePanel(): void {
    this.isPanelOpen = false;
  }

  addChecklistItem(): void {
    const text = this.newChecklistText.trim();
    if (!text) return;
    this.goalForm.ChecklistItems.push({
      Title: text,
      IsCompleted: false,
      SortOrder: this.goalForm.ChecklistItems.length + 1
    });
    this.newChecklistText = '';
  }

  removeChecklistItem(index: number): void {
    this.goalForm.ChecklistItems.splice(index, 1);
  }

  saveGoal(): void {
    if (!this.goalForm.Title.trim()) {
      alert('Goal Title is required.');
      return;
    }

    if (this.goalForm.AutoMetricType !== 'MANUAL' && (!this.goalForm.AutoTargetValue || this.goalForm.AutoTargetValue <= 0)) {
      alert('Please enter a positive Target Value for automatic account tracking.');
      return;
    }

    this.isSaving = true;
    const payload = {
      ...this.goalForm,
      TradingAccountId: this.goalForm.TradingAccountId || this.selectedAccountId
    };

    this.appService.saveGoal({ request: JSON.stringify(payload) }).subscribe({
      next: () => {
        this.isSaving = false;
        this.closePanel();
        this.loadGoals();
      },
      error: (err: any) => {
        this.isSaving = false;
        console.error('Error saving goal', err);
        alert('Failed to save goal. Please verify data.');
      }
    });
  }

  toggleChecklistItem(goal: GoalItem, item: ChecklistItem): void {
    if (!item.TradingGoalChecklistItemId) return;

    const newStatus = !item.IsCompleted;
    item.IsCompleted = newStatus;

    const payload = {
      TradingGoalChecklistItemId: item.TradingGoalChecklistItemId,
      IsCompleted: newStatus
    };

    this.appService.toggleGoalChecklistItem({ request: JSON.stringify(payload) }).subscribe({
      next: (res: any) => {
        const progress = res?.data?.Progress ?? res?.Progress;
        const completed = res?.data?.IsCompleted ?? res?.IsCompleted;
        if (!goal.IsAutoTracked && progress !== undefined) {
          goal.Progress = progress;
          goal.IsCompleted = Boolean(completed);
        }
      },
      error: (err: any) => {
        item.IsCompleted = !newStatus;
        console.error('Error toggling checklist item', err);
      }
    });
  }

  getCompletedCount(items: ChecklistItem[]): number {
    if (!items) return 0;
    return items.filter(i => i.IsCompleted).length;
  }

  deleteGoal(goal: GoalItem): void {
    if (!confirm(`Are you sure you want to delete goal: "${goal.Title}"?`)) {
      return;
    }

    this.appService.deleteGoal({ request: JSON.stringify({ TradingGoalId: goal.TradingGoalId }) }).subscribe({
      next: () => {
        this.loadGoals();
      },
      error: (err: any) => {
        console.error('Error deleting goal', err);
        alert('Failed to delete goal.');
      }
    });
  }
}
