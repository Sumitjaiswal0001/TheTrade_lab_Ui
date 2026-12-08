import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { RequestModel } from '../../utils/interface';

interface ModelItem {
  StrategyId: number;
  Name: string;
  Description?: string;
  Timeframe?: string;
  EntryRules?: string;
  ExitRules?: string;
  RiskRules?: string;
  MaxRiskPerTradePercent?: number;
  TargetRMultiple?: number;
  Status: number;
  TradeCount?: number;
}

interface CriterionItem {
  CriterionId: number;
  Category: string; // 'RiskManagement' | 'TradeChecklist'
  Title: string;
  Description?: string;
  SortOrder: number;
  IsActive: boolean;
}

@Component({
  selector: 'app-system-settings',
  templateUrl: './system-settings.component.html',
  styleUrls: ['./system-settings.component.css']
})
export class SystemSettingsComponent implements OnInit {
  activeTab: 'models' | 'risk-checklist' | 'trade-checklist' | 'backup' = 'models';

  tradingAccounts: any[] = [];
  selectedAccountId: number = 0;

  // Trading Models
  models: ModelItem[] = [];
  modelsLoading: boolean = false;
  isModelPanelOpen: boolean = false;
  isModelSaving: boolean = false;
  modelForm: ModelItem = this.getEmptyModel();

  // Checklists (Risk & Trade)
  riskCriteria: CriterionItem[] = [];
  tradeCriteria: CriterionItem[] = [];
  criteriaLoading: boolean = false;
  isCriterionPanelOpen: boolean = false;
  isCriterionSaving: boolean = false;
  criterionForm: CriterionItem = this.getEmptyCriterion('RiskManagement');

  // Backup & Restore
  isExporting: boolean = false;
  importPreview: any = null;
  importFileError: string = '';

  constructor(
    private appService: AppService,
    private localService: LocalService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  private buildRequest(data: any = {}): RequestModel {
    return {
      request: this.localService.encrypt(JSON.stringify(data)).toString()
    };
  }

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      if (params['tab'] === 'broker-connections') {
        this.router.navigate(['/admin/trading-accounts'], {
          queryParams: {
            tab: 'brokers',
            ...(params['connect'] ? { connect: params['connect'] } : {})
          },
          replaceUrl: true
        });
        return;
      }
    });

    this.loadTradingAccounts();
    this.loadModels();
    this.loadCriteria();
  }

  loadTradingAccounts(): void {
    this.appService.getTradingAccountList(this.buildRequest({ Status: 1 })).subscribe({
      next: (res: any) => {
        if (res && res.TradingAccountList && res.TradingAccountList.length > 0) {
          this.tradingAccounts = res.TradingAccountList;
          this.selectedAccountId = this.tradingAccounts[0].TradingAccountId;
        } else if (res && res.data && res.data.length > 0) {
          this.tradingAccounts = res.data;
          this.selectedAccountId = this.tradingAccounts[0].TradingAccountId;
        }
      },
      error: (err: any) => console.error('Error fetching accounts', err)
    });
  }

  setActiveTab(tab: 'models' | 'risk-checklist' | 'trade-checklist' | 'backup'): void {
    this.activeTab = tab;
    if (tab === 'models') this.loadModels();
    if (tab === 'risk-checklist' || tab === 'trade-checklist') this.loadCriteria();
  }

  // ------------------- Models -------------------
  loadModels(): void {
    this.modelsLoading = true;
    this.appService.getSystemModels().subscribe({
      next: (res: any) => {
        this.modelsLoading = false;
        if (res && res.Data) {
          this.models = res.Data;
        } else if (res && res.data) {
          this.models = res.data;
        } else if (Array.isArray(res)) {
          this.models = res;
        } else {
          this.models = [];
        }
      },
      error: (err: any) => {
        this.modelsLoading = false;
        console.error('Error loading models', err);
      }
    });
  }

  getEmptyModel(): ModelItem {
    return {
      StrategyId: 0,
      Name: '',
      Description: '',
      Timeframe: '5m',
      EntryRules: '',
      ExitRules: '',
      RiskRules: '',
      MaxRiskPerTradePercent: 1.0,
      TargetRMultiple: 2.0,
      Status: 1
    };
  }

  openCreateModelPanel(): void {
    this.modelForm = this.getEmptyModel();
    this.isModelPanelOpen = true;
  }

  openEditModelPanel(m: ModelItem): void {
    this.modelForm = { ...m };
    this.isModelPanelOpen = true;
  }

  closeModelPanel(): void {
    this.isModelPanelOpen = false;
  }

  saveModel(): void {
    if (!this.modelForm.Name.trim()) {
      alert('Model Name is required.');
      return;
    }

    this.isModelSaving = true;
    this.appService.saveSystemModel({ request: JSON.stringify(this.modelForm) }).subscribe({
      next: (res: any) => {
        this.isModelSaving = false;
        this.closeModelPanel();
        this.loadModels();
      },
      error: (err: any) => {
        this.isModelSaving = false;
        console.error('Error saving model', err);
        alert('Failed to save model: ' + (err.error?.Message || err.message));
      }
    });
  }

  deleteModel(m: ModelItem): void {
    const promptMsg = m.TradeCount && m.TradeCount > 0
      ? `Model "${m.Name}" has ${m.TradeCount} associated trades. Deleting it will deactivate it to preserve historical journals. Proceed?`
      : `Are you sure you want to delete model "${m.Name}"?`;

    if (!confirm(promptMsg)) return;

    this.appService.deleteSystemModel({ request: JSON.stringify({ StrategyId: m.StrategyId }) }).subscribe({
      next: (res: any) => {
        if (res && res.SoftDeleted) {
          alert('Model deactivated to preserve historical trade associations.');
        }
        this.loadModels();
      },
      error: (err: any) => {
        console.error('Error deleting model', err);
        alert('Failed to delete model: ' + (err.error?.Message || err.message));
      }
    });
  }

  // ------------------- Checklists -------------------
  loadCriteria(): void {
    this.criteriaLoading = true;
    this.appService.getSystemCriteria('').subscribe({
      next: (res: any) => {
        this.criteriaLoading = false;
        const all: CriterionItem[] = (res && res.Data) ? res.Data : (res && res.data) ? res.data : Array.isArray(res) ? res : [];
        this.riskCriteria = all.filter(c => c.Category === 'RiskManagement');
        this.tradeCriteria = all.filter(c => c.Category === 'TradeChecklist');
      },
      error: (err: any) => {
        this.criteriaLoading = false;
        console.error('Error loading criteria', err);
      }
    });
  }

  getEmptyCriterion(category: string): CriterionItem {
    return {
      CriterionId: 0,
      Category: category,
      Title: '',
      Description: '',
      SortOrder: 1,
      IsActive: true
    };
  }

  openCreateCriterionPanel(category: string): void {
    const list = category === 'RiskManagement' ? this.riskCriteria : this.tradeCriteria;
    this.criterionForm = this.getEmptyCriterion(category);
    this.criterionForm.SortOrder = list.length + 1;
    this.isCriterionPanelOpen = true;
  }

  openEditCriterionPanel(c: CriterionItem): void {
    this.criterionForm = { ...c };
    this.isCriterionPanelOpen = true;
  }

  closeCriterionPanel(): void {
    this.isCriterionPanelOpen = false;
  }

  saveCriterion(): void {
    if (!this.criterionForm.Title.trim()) {
      alert('Criterion Title is required.');
      return;
    }

    this.isCriterionSaving = true;
    this.appService.saveSystemCriterion({ request: JSON.stringify(this.criterionForm) }).subscribe({
      next: (res: any) => {
        this.isCriterionSaving = false;
        this.closeCriterionPanel();
        this.loadCriteria();
      },
      error: (err: any) => {
        this.isCriterionSaving = false;
        console.error('Error saving criterion', err);
        alert('Failed to save criterion.');
      }
    });
  }

  toggleCriterionActive(c: CriterionItem): void {
    const updated = { ...c, IsActive: !c.IsActive };
    this.appService.saveSystemCriterion({ request: JSON.stringify(updated) }).subscribe({
      next: () => {
        c.IsActive = updated.IsActive;
      },
      error: (err: any) => {
        console.error('Error updating criterion status', err);
      }
    });
  }

  deleteCriterion(c: CriterionItem): void {
    if (!confirm(`Are you sure you want to remove rule "${c.Title}"?`)) return;

    this.appService.deleteSystemCriterion({ request: JSON.stringify({ CriterionId: c.CriterionId }) }).subscribe({
      next: () => {
        this.loadCriteria();
      },
      error: (err: any) => {
        console.error('Error deleting criterion', err);
        alert('Failed to delete criterion.');
      }
    });
  }

  // ------------------- Backup & Restore -------------------
  exportBackup(): void {
    this.isExporting = true;
    this.appService.exportSystemBackup(this.selectedAccountId).subscribe({
      next: (res: any) => {
        this.isExporting = false;
        if (res && res.BackupData) {
          const jsonString = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(res.BackupData, null, 2));
          const downloadAnchor = document.createElement('a');
          const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
          downloadAnchor.setAttribute('href', jsonString);
          downloadAnchor.setAttribute('download', `MyTradeLab-Full-Backup-${dateStr}.json`);
          document.body.appendChild(downloadAnchor);
          downloadAnchor.click();
          downloadAnchor.remove();
        } else {
          alert('Export completed, but no backup data returned.');
        }
      },
      error: (err: any) => {
        this.isExporting = false;
        console.error('Error generating backup', err);
        alert('Failed to generate backup: ' + (err.error?.Message || err.message));
      }
    });
  }

  onFileSelected(event: any): void {
    this.importFileError = '';
    this.importPreview = null;
    const file: File = event.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
      this.importFileError = 'Please select a valid .json backup file.';
      return;
    }

    const reader = new FileReader();
    reader.onload = (e: any) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed.Version && !parsed.Accounts && !parsed.Trades) {
          this.importFileError = 'Selected file does not match a valid MyTradeLab backup structure.';
          return;
        }

        this.importPreview = {
          Version: parsed.Version || '1.0',
          ExportDateUtc: parsed.ExportDateUtc,
          AccountsCount: (parsed.Accounts || []).length,
          ModelsCount: (parsed.Models || []).length,
          CriteriaCount: (parsed.Criteria || []).length,
          PlansCount: (parsed.PreMarketPlans || []).length,
          ReflectionsCount: (parsed.Reflections || []).length,
          StudyCount: (parsed.StudyEntries || []).length,
          GoalsCount: (parsed.TradingGoals || []).length,
          TradesCount: (parsed.Trades || []).length,
          RawData: parsed
        };
      } catch (err: any) {
        this.importFileError = 'Invalid JSON syntax: ' + err.message;
      }
    };
    reader.readAsText(file);
  }
}
