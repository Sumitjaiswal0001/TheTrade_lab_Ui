import { Component, HostListener, OnInit } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { RequestModel } from '../../utils/interface';
import { ConstantData } from '../../utils/constant-data';

@Component({
  selector: 'app-study',
  templateUrl: './study.component.html',
  styleUrls: ['./study.component.css']
})
export class StudyComponent implements OnInit {
  public dataLoading: boolean = false;
  public isSubmitting: boolean = false;
  public studyEntries: any[] = [];
  public groupedStudyDates: Array<{ dateKey: string; entries: any[] }> = [];
  public tradingAccounts: any[] = [];
  public selectedAccountId: number = 0;
  public activeSessionFilter: string = 'All'; // All, New York, London, Asia
  public searchQuery: string = '';

  // Sliding Panel Form
  public isPanelOpen: boolean = false;
  public editingStudy: any = this.getEmptyStudy();

  // Full Details Modal
  public isDetailModalOpen: boolean = false;
  public selectedStudyDetail: any = null;

  // Lightbox
  public isLightboxOpen: boolean = false;
  public lightboxImages: string[] = [];
  public lightboxTitle: string = '';

  public sessionFilters: string[] = [
    'All', 'New York', 'London', 'Asia'
  ];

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

  public getEmptyStudy(): any {
    return {
      StudyEntryId: 0,
      TradingAccountId: this.selectedAccountId || 0,
      EntryDate: new Date().toISOString().substring(0, 10),
      SessionType: 'New York',
      Title: '',
      Description: '',
      ChartScreenshotUrl: ''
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
          this.loadStudyEntries();
        }
      },
      error: () => {
        this.toastr.error('Failed to load trading accounts.');
      }
    });
  }

  public loadStudyEntries(): void {
    this.dataLoading = true;
    const req = {
      TradingAccountId: this.selectedAccountId || 0,
      SessionType: this.activeSessionFilter,
      SearchQuery: this.searchQuery
    };

    this.appService.getStudyList(this.buildRequest(req)).subscribe({
      next: (res: any) => {
        this.dataLoading = false;
        if (res.Data) {
          this.studyEntries = res.Data;
          this.buildDateGroups();
        } else {
          this.studyEntries = [];
          this.groupedStudyDates = [];
        }
      },
      error: () => {
        this.dataLoading = false;
        this.toastr.error('Failed to load study entries.');
      }
    });
  }

  public onAccountChange(): void {
    this.loadStudyEntries();
  }

  public setSessionFilter(session: string): void {
    this.activeSessionFilter = session;
    this.loadStudyEntries();
  }

  public openCreatePanel(): void {
    this.editingStudy = this.getEmptyStudy();
    this.isPanelOpen = true;
  }

  public openEditPanel(entry: any): void {
    const rawSession = entry.SessionType || 'New York';
    const normalizedSession =
      rawSession === 'NYAM' || rawSession === 'NY Lunch' || rawSession === 'NYPM'
        ? 'New York'
        : (['New York', 'London', 'Asia'].includes(rawSession) ? rawSession : 'New York');

    this.editingStudy = {
      ...entry,
      SessionType: normalizedSession,
      EntryDate: entry.EntryDate ? entry.EntryDate.substring(0, 10) : new Date().toISOString().substring(0, 10)
    };
    this.isPanelOpen = true;
  }

  public closePanel(): void {
    this.isPanelOpen = false;
  }

  public onChartFileSelected(event: any): void {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        this.toastr.warning('Screenshot must be smaller than 5MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.editingStudy.ChartScreenshotUrl = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  public saveStudyEntry(): void {
    if (!this.editingStudy.TradingAccountId || this.editingStudy.TradingAccountId <= 0) {
      this.editingStudy.TradingAccountId = this.selectedAccountId;
    }
    if (!this.editingStudy.Title || !this.editingStudy.Title.trim()) {
      this.toastr.error('Title is required.');
      return;
    }

    this.isSubmitting = true;
    this.appService.saveStudyEntry(this.buildRequest(this.editingStudy)).subscribe({
      next: (res: any) => {
        this.isSubmitting = false;
        if (res.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Study entry saved!');
          this.closePanel();
          this.loadStudyEntries();
        } else {
          this.toastr.error(res.Message || 'Failed to save study entry');
        }
      },
      error: (err: any) => {
        this.isSubmitting = false;
        this.toastr.error(err.error?.Message || 'Server error while saving study');
      }
    });
  }

  public deleteStudyEntry(entry: any): void {
    if (!confirm(`Delete study entry "${entry.Title}"?`)) {
      return;
    }

    this.appService.deleteStudyEntry(this.buildRequest({ StudyEntryId: entry.StudyEntryId })).subscribe({
      next: (res: any) => {
        if (res.Message === ConstantData.SuccessMessage) {
          this.toastr.success('Study entry deleted');
          this.loadStudyEntries();
        } else {
          this.toastr.error(res.Message || 'Failed to delete study');
        }
      },
      error: () => {
        this.toastr.error('Failed to delete study entry');
      }
    });
  }

  @HostListener('document:keydown.escape')
  public onEscapeKey(): void {
    if (this.isDetailModalOpen && !this.isLightboxOpen) {
      this.closeDetailModal();
    }
  }

  public formatSessionLabel(session?: string): string {
    if (!session) return 'New York';
    if (session === 'NYAM' || session === 'NY Lunch' || session === 'NYPM') {
      return 'New York';
    }
    return session;
  }

  private buildDateGroups(): void {
    const sorted = [...this.studyEntries].sort((a, b) => {
      const da = new Date(a.EntryDate || a.CreatedDate || 0).getTime();
      const db = new Date(b.EntryDate || b.CreatedDate || 0).getTime();
      return db - da;
    });

    const map = new Map<string, any[]>();
    for (const entry of sorted) {
      const dateKey = entry.EntryDate
        ? String(entry.EntryDate).substring(0, 10)
        : (entry.CreatedDate ? String(entry.CreatedDate).substring(0, 10) : 'Unknown');
      if (!map.has(dateKey)) {
        map.set(dateKey, []);
      }
      map.get(dateKey)!.push(entry);
    }

    this.groupedStudyDates = Array.from(map.entries()).map(([dateKey, entries]) => ({
      dateKey,
      entries
    }));
  }

  public openDetailModal(entry: any): void {
    this.selectedStudyDetail = entry;
    this.isDetailModalOpen = true;
  }

  public closeDetailModal(): void {
    this.isDetailModalOpen = false;
    this.selectedStudyDetail = null;
  }

  public openLightbox(entry: any): void {
    if (!entry.ChartScreenshotUrl) return;
    this.lightboxImages = [this.resolveImageUrl(entry.ChartScreenshotUrl)];
    this.lightboxTitle = `${entry.Title} (${this.formatSessionLabel(entry.SessionType)} - ${entry.EntryDate ? entry.EntryDate.substring(0, 10) : ''})`;
    this.isLightboxOpen = true;
  }

  public resolveImageUrl(url?: string | null): string {
    return this.appService.resolveImageUrl(url);
  }

  public closeLightbox(): void {
    this.isLightboxOpen = false;
  }
}
