import { Component, OnInit } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { RequestModel } from '../../utils/interface';
import { ConstantData } from '../../utils/constant-data';

@Component({
  selector: 'app-pre-market',
  templateUrl: './pre-market.component.html',
  styleUrls: ['./pre-market.component.css']
})
export class PreMarketPlanComponent implements OnInit {
  public dataLoading: boolean = false;
  public isSubmitting: boolean = false;
  public plans: any[] = [];
  public tradingAccounts: any[] = [];
  public selectedAccountId: number = 0;

  // Sliding Panel Form State
  public isPanelOpen: boolean = false;
  public editingPlan: any = this.getEmptyPlan();

  // Reusable Lightbox State
  public isLightboxOpen: boolean = false;
  public lightboxImages: string[] = [];
  public lightboxIndex: number = 0;
  public lightboxTitle: string = '';

  constructor(
    private appService: AppService,
    private localService: LocalService,
    private toastr: ToastrService
  ) {}

  ngOnInit(): void {
    this.loadTradingAccounts();
  }

  private buildRequest(data: any = {}): RequestModel {
    return {
      request: this.localService.encrypt(JSON.stringify(data)).toString()
    };
  }

  public getEmptyPlan(): any {
    return {
      PreMarketPlanId: 0,
      TradingAccountId: this.selectedAccountId || 0,
      PlanDate: new Date().toISOString().substring(0, 10),
      Bias: 'Bullish',
      EconomicEvents: '',
      Targets: '',
      GamePlan: '',
      Notes: '',
      DailyChartUrl: '',
      IntradayChartUrl: '',
      isExpanded: true
    };
  }

  public loadTradingAccounts(): void {
    this.appService.getTradingAccountList(this.buildRequest({ Status: 1 })).subscribe({
      next: (res: any) => {
        if (res.TradingAccountList && res.TradingAccountList.length > 0) {
          this.tradingAccounts = res.TradingAccountList;
          if (!this.selectedAccountId) {
            this.selectedAccountId = this.tradingAccounts[0].TradingAccountId;
          }
          this.loadPlans();
        }
      },
      error: () => {
        this.toastr.error('Failed to load trading accounts.');
      }
    });
  }

  public loadPlans(): void {
    this.dataLoading = true;
    const req = {
      TradingAccountId: this.selectedAccountId || 0
    };

    this.appService.getPlanList(this.buildRequest(req)).subscribe({
      next: (res: any) => {
        this.dataLoading = false;
        if (res.Data) {
          this.plans = res.Data.map((p: any, idx: number) => ({
            ...p,
            isExpanded: idx === 0 // expand first by default
          }));
        }
      },
      error: () => {
        this.dataLoading = false;
        this.toastr.error('Failed to load pre-market plans.');
      }
    });
  }

  public onAccountChange(): void {
    this.loadPlans();
  }

  public openCreatePanel(): void {
    this.editingPlan = this.getEmptyPlan();
    this.isPanelOpen = true;
  }

  public openEditPanel(plan: any): void {
    this.editingPlan = {
      ...plan,
      PlanDate: plan.PlanDate ? plan.PlanDate.substring(0, 10) : new Date().toISOString().substring(0, 10)
    };
    this.isPanelOpen = true;
  }

  public closePanel(): void {
    this.isPanelOpen = false;
  }

  public onChartFileSelected(event: any, field: 'DailyChartUrl' | 'IntradayChartUrl'): void {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        this.toastr.warning('Screenshot must be smaller than 5MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.editingPlan[field] = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  public savePlan(): void {
    if (!this.editingPlan.TradingAccountId || this.editingPlan.TradingAccountId <= 0) {
      this.editingPlan.TradingAccountId = this.selectedAccountId;
    }
    if (!this.editingPlan.TradingAccountId) {
      this.toastr.error('Please select a trading account.');
      return;
    }
    if (!this.editingPlan.PlanDate) {
      this.toastr.error('Plan date is required.');
      return;
    }

    this.isSubmitting = true;
    this.appService.savePlan(this.buildRequest(this.editingPlan)).subscribe({
      next: (res: any) => {
        this.isSubmitting = false;
        if (res.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Pre-market plan saved successfully!');
          this.closePanel();
          this.loadPlans();
        } else {
          this.toastr.error(res.Message || 'Failed to save plan');
        }
      },
      error: (err: any) => {
        this.isSubmitting = false;
        this.toastr.error(err.error?.Message || 'Server error while saving plan');
      }
    });
  }

  public deletePlan(plan: any): void {
    if (!confirm(`Are you sure you want to delete the plan for ${plan.PlanDate ? plan.PlanDate.substring(0, 10) : 'this day'}?`)) {
      return;
    }

    this.appService.deletePlan(this.buildRequest({ PreMarketPlanId: plan.PreMarketPlanId })).subscribe({
      next: (res: any) => {
        if (res.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Plan deleted successfully');
          this.loadPlans();
        } else {
          this.toastr.error(res.Message || 'Failed to delete plan');
        }
      },
      error: (err: any) => {
        this.toastr.error(err.error?.Message || 'Failed to delete plan');
      }
    });
  }

  public openLightbox(plan: any, imageIndex: number = 0): void {
    const images: string[] = [];
    if (plan.DailyChartUrl) images.push(this.resolveImageUrl(plan.DailyChartUrl));
    if (plan.IntradayChartUrl) images.push(this.resolveImageUrl(plan.IntradayChartUrl));

    if (images.length === 0) return;

    this.lightboxImages = images;
    this.lightboxIndex = Math.min(imageIndex, images.length - 1);
    this.lightboxTitle = `Pre-Market Charts — ${plan.PlanDate ? plan.PlanDate.substring(0, 10) : ''} (${plan.Bias})`;
    this.isLightboxOpen = true;
  }

  public resolveImageUrl(url?: string | null): string {
    return this.appService.resolveImageUrl(url);
  }

  public closeLightbox(): void {
    this.isLightboxOpen = false;
  }
}
