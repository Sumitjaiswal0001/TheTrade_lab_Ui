import { Component, OnInit } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { RequestModel } from '../../utils/interface';
import { ConstantData } from '../../utils/constant-data';

@Component({
  selector: 'app-reflections',
  templateUrl: './reflections.component.html',
  styleUrls: ['./reflections.component.css']
})
export class ReflectionsComponent implements OnInit {
  public dataLoading: boolean = false;
  public isSubmitting: boolean = false;
  public reflections: any[] = [];
  public stats: any = { DailyCount: 0, WeeklyCount: 0, MonthlyCount: 0, QuarterlyCount: 0, AverageRating: 0 };
  public tradingAccounts: any[] = [];
  public selectedAccountId: number = 0;
  public activePeriodFilter: string = 'All'; // All, Daily, Weekly, Monthly, Quarterly
  public searchQuery: string = '';

  // Sliding Panel Form
  public isPanelOpen: boolean = false;
  public editingReflection: any = this.getEmptyReflection();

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

  public getEmptyReflection(): any {
    return {
      ReflectionId: 0,
      TradingAccountId: this.selectedAccountId || 0,
      Period: 'Daily',
      ReflectionDate: new Date().toISOString().substring(0, 10),
      Rating: 8,
      Title: '',
      ReflectionText: '',
      WhatWentWell: '',
      LessonsLearned: '',
      AreasForImprovement: ''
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
          this.loadReflections();
        }
      },
      error: () => {
        this.toastr.error('Failed to load trading accounts.');
      }
    });
  }

  public loadReflections(): void {
    this.dataLoading = true;
    const req = {
      TradingAccountId: this.selectedAccountId || 0,
      Period: this.activePeriodFilter
    };

    this.appService.getReflectionList(this.buildRequest(req)).subscribe({
      next: (res: any) => {
        this.dataLoading = false;
        if (res.Data) {
          this.reflections = res.Data.map((r: any, idx: number) => ({
            ...r,
            isExpanded: idx === 0
          }));
        }
        if (res.Stats) {
          this.stats = res.Stats;
        }
      },
      error: () => {
        this.dataLoading = false;
        this.toastr.error('Failed to load reflections.');
      }
    });
  }

  public onAccountChange(): void {
    this.loadReflections();
  }

  public setPeriodFilter(period: string): void {
    this.activePeriodFilter = period;
    this.loadReflections();
  }

  get filteredReflections(): any[] {
    if (!this.searchQuery || !this.searchQuery.trim()) {
      return this.reflections;
    }
    const q = this.searchQuery.toLowerCase().trim();
    return this.reflections.filter(r => 
      (r.Title && r.Title.toLowerCase().includes(q)) ||
      (r.ReflectionText && r.ReflectionText.toLowerCase().includes(q)) ||
      (r.LessonsLearned && r.LessonsLearned.toLowerCase().includes(q)) ||
      (r.WhatWentWell && r.WhatWentWell.toLowerCase().includes(q))
    );
  }

  public openCreatePanel(): void {
    this.editingReflection = this.getEmptyReflection();
    this.isPanelOpen = true;
  }

  public openEditPanel(ref: any): void {
    this.editingReflection = {
      ...ref,
      ReflectionDate: ref.ReflectionDate ? ref.ReflectionDate.substring(0, 10) : new Date().toISOString().substring(0, 10)
    };
    this.isPanelOpen = true;
  }

  public closePanel(): void {
    this.isPanelOpen = false;
  }

  public saveReflection(): void {
    if (!this.editingReflection.TradingAccountId || this.editingReflection.TradingAccountId <= 0) {
      this.editingReflection.TradingAccountId = this.selectedAccountId;
    }
    if (!this.editingReflection.Title || !this.editingReflection.Title.trim()) {
      this.toastr.error('Title is required.');
      return;
    }

    this.isSubmitting = true;
    this.appService.saveReflection(this.buildRequest(this.editingReflection)).subscribe({
      next: (res: any) => {
        this.isSubmitting = false;
        if (res.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Reflection logged successfully!');
          this.closePanel();
          this.loadReflections();
        } else {
          this.toastr.error(res.Message || 'Failed to save reflection');
        }
      },
      error: (err: any) => {
        this.isSubmitting = false;
        this.toastr.error(err.error?.Message || 'Server error while saving reflection');
      }
    });
  }

  public deleteReflection(ref: any): void {
    if (!confirm(`Delete reflection "${ref.Title}"?`)) {
      return;
    }

    this.appService.deleteReflection(this.buildRequest({ ReflectionId: ref.ReflectionId })).subscribe({
      next: (res: any) => {
        if (res.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Reflection deleted');
          this.loadReflections();
        } else {
          this.toastr.error(res.Message || 'Failed to delete reflection');
        }
      },
      error: () => {
        this.toastr.error('Failed to delete reflection');
      }
    });
  }
}
