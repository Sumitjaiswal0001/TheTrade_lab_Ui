import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Router } from '@angular/router';
import { Mt5ParserService, NormalizedImportTrade, Mt5ParseResult, AccountAdjustment, CsvRowError } from '../../services/mt5-parser.service';
import { AppService } from '../../../../utils/app.service';
import { LocalService } from '../../../../utils/local.service';
import { ToastrService } from 'ngx-toastr';
import { ConstantData } from '../../../../utils/constant-data';
import { RequestModel } from '../../../../utils/interface';

declare var $: any;

@Component({
  selector: 'app-import-modal',
  templateUrl: './import-modal.component.html',
  styleUrls: ['./import-modal.component.css']
})
export class ImportModalComponent {
  @Input() tradingAccounts: any[] = [];
  @Input() existingTrades: any[] = [];
  @Input() selectedAccountId: number = 0;

  @Output() importCompleted = new EventEmitter<number>();

  public isDragging: boolean = false;
  public isLoading: boolean = false;
  public fileParsed: boolean = false;
  public isCandleBarFile: boolean = false;
  public fileName: string = '';
  public fileSize: string = '';
  public timezoneOffsetHours: number = 0;
  public selectedFile: File | null = null;

  public parseResult: Mt5ParseResult | null = null;
  public parsedTrades: NormalizedImportTrade[] = [];
  public adjustments: AccountAdjustment[] = [];
  public rowErrors: CsvRowError[] = [];

  // Multi-sheet and dynamic format metadata
  public availableWorksheets: any[] = [];
  public selectedWorksheet: string = '';
  public detectedFormat: string = '';
  public columnMappings: { [key: string]: string } = {};

  // Metrics
  public totalRowsRead: number = 0;
  public newCount: number = 0;
  public duplicateCount: number = 0;
  public failedCount: number = 0;
  public selectedCount: number = 0;

  constructor(
    private parser: Mt5ParserService,
    private appService: AppService,
    private localService: LocalService,
    private toastr: ToastrService,
    private router: Router
  ) {}

  public openModal(): void {
    this.resetState();
    $('#modalImportTrades').modal('show');
  }

  public closeModal(): void {
    $('#modalImportTrades').modal('hide');
  }

  public resetState(): void {
    this.fileParsed = false;
    this.isCandleBarFile = false;
    this.fileName = '';
    this.fileSize = '';
    this.selectedFile = null;
    this.parseResult = null;
    this.parsedTrades = [];
    this.adjustments = [];
    this.rowErrors = [];
    this.availableWorksheets = [];
    this.selectedWorksheet = '';
    this.detectedFormat = '';
    this.columnMappings = {};
    this.totalRowsRead = 0;
    this.newCount = 0;
    this.duplicateCount = 0;
    this.failedCount = 0;
    this.selectedCount = 0;
  }

  public hasColumnMappings(): boolean {
    return this.columnMappings && Object.keys(this.columnMappings).length > 0;
  }

  public getColumnMappingCount(): number {
    return this.columnMappings ? Object.keys(this.columnMappings).length : 0;
  }

  public getColumnMappingEntries(): { key: string, val: string }[] {
    if (!this.columnMappings) return [];
    return Object.keys(this.columnMappings).map(k => ({ key: k, val: this.columnMappings[k] }));
  }

  public onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
  }

  public onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
  }

  public onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
    if (event.dataTransfer && event.dataTransfer.files.length > 0) {
      this.processFile(event.dataTransfer.files[0]);
    }
  }

  public onFileSelected(event: any): void {
    if (event.target.files && event.target.files.length > 0) {
      this.processFile(event.target.files[0]);
    }
  }

  /**
   * Intelligently decodes ArrayBuffer into text, auto-detecting UTF-16LE, UTF-16BE, UTF-8 BOM, and Windows-1252.
   */
  private decodeFileBuffer(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    if (bytes.length === 0) return '';

    // 1. Check BOM
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }

    // 2. Heuristic check for UTF-16LE without BOM (every second byte is 0x00 for ASCII text)
    const checkLen = Math.min(bytes.length, 120);
    let zeroEvenCount = 0;
    for (let i = 1; i < checkLen; i += 2) {
      if (bytes[i] === 0) zeroEvenCount++;
    }
    if (zeroEvenCount > Math.floor(checkLen / 4)) {
      return new TextDecoder('utf-16le').decode(bytes);
    }

    // 3. Fallback to standard UTF-8 or Windows-1252
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder('windows-1252').decode(bytes);
    }
  }

  private peekBufferText(buffer: ArrayBuffer, maxBytes: number = 300): string {
    const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, maxBytes));
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  public processFile(file: File): void {
    this.selectedFile = file;
    this.fileName = file.name;
    this.fileSize = (file.size / 1024).toFixed(1) + ' KB';
    this.isLoading = true;
    this.isCandleBarFile = false;

    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

    if (isExcel) {
      // Delegate Excel inspection directly to NPOI on the server
      this.loadServerPreview();
      return;
    }

    const reader = new FileReader();
    reader.onload = (e: any) => {
      try {
        const buffer = e.target.result as ArrayBuffer;
        const content = this.decodeFileBuffer(buffer);
        this.parseContent(content, file.name);
      } catch (err: any) {
        this.toastr.error('Failed to decode file: ' + (err?.message || err));
      } finally {
        this.isLoading = false;
      }
    };
    reader.onerror = () => {
      this.toastr.error('Failed to read selected file.');
      this.isLoading = false;
    };

    reader.readAsArrayBuffer(file);
  }

  public loadServerPreview(targetSheet?: string): void {
    if (!this.selectedFile) return;

    const formData = new FormData();
    formData.append('file', this.selectedFile, this.selectedFile.name);
    formData.append('tradingAccountId', (this.selectedAccountId || 0).toString());
    formData.append('timezoneOffsetHours', this.timezoneOffsetHours.toString());
    formData.append('previewOnly', 'true');
    if (targetSheet) {
      formData.append('worksheetName', targetSheet);
    }

    this.isLoading = true;
    this.appService.uploadTradeCsv(formData).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res.Success) {
          this.handleServerPreviewResult(res);
        } else {
          this.toastr.error(res.Message || 'Failed to inspect Excel workbook.');
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.toastr.error(err.error?.Message || 'Failed to analyze Excel file on server. Ensure file is not password-protected.');
      }
    });
  }

  public onWorksheetChange(sheetName: string): void {
    if (!sheetName || this.selectedWorksheet === sheetName) return;
    this.selectedWorksheet = sheetName;
    this.loadServerPreview(sheetName);
  }

  private handleServerPreviewResult(res: any): void {
    this.fileParsed = true;
    this.detectedFormat = res.DetectedFormat || res.Summary?.DetectedFormat || 'Excel Transactions';
    this.selectedWorksheet = res.SelectedWorksheet || res.Summary?.SelectedWorksheet || '';
    this.availableWorksheets = res.Worksheets || res.Summary?.AvailableWorksheets || [];
    this.columnMappings = res.ColumnMappings || res.Summary?.ColumnMappings || {};

    const summary = res.Summary || {};
    this.totalRowsRead = summary.TotalRowsRead || 0;
    this.duplicateCount = summary.DuplicateCount || 0;
    this.failedCount = summary.FailedRowsCount || 0;

    this.rowErrors = (summary.Errors || []).map((e: any) => ({
      rowNumber: e.RowNumber,
      rawLine: e.RawLine,
      errorMessage: e.ErrorMessage
    }));

    this.parsedTrades = (res.PreviewTrades || []).map((t: any) => ({
      ticketId: t.TicketId ? t.TicketId.toString() : (t.Index !== undefined ? t.Index.toString() : ''),
      symbol: t.Symbol,
      tradeType: t.TradeType === 'BUY' || t.TradeType === 1 ? 1 : 2,
      volume: t.Volume,
      openPrice: t.OpenPrice,
      closePrice: t.ClosePrice,
      openTime: t.OpenTime,
      closeTime: t.CloseTime,
      commission: t.Commission || 0,
      swap: t.Swap || 0,
      netProfit: t.NetProfit || 0,
      formattedNotes: t.Notes || '',
      isDuplicate: false,
      selectedForImport: true,
      isOpen: !t.ClosePrice && !t.CloseTime
    }));

    this.adjustments = (res.Adjustments || []).map((a: any) => ({
      time: a.Time,
      type: a.Type,
      amount: a.Amount,
      comment: a.Comment
    }));

    this.reconcileWithExisting();
  }

  public parseContent(content: string, fileName: string): void {
    const lowerName = fileName.toLowerCase();
    const isHtml = lowerName.endsWith('.html') || lowerName.endsWith('.htm') || content.includes('<html') || content.includes('<!DOCTYPE html');

    let res: Mt5ParseResult;
    if (isHtml) {
      res = this.parser.parseMt5HtmlReport(content, this.timezoneOffsetHours);
    } else {
      res = this.parser.parseMt5DealsCsv(content, this.timezoneOffsetHours);
    }

    this.handleParseResult(res);
  }

  private handleParseResult(res: Mt5ParseResult): void {
    this.parseResult = res;
    if (res.isCandleBarExport) {
      this.isCandleBarFile = true;
    }

    if (this.parseResult.parseErrors && this.parseResult.parseErrors.length > 0) {
      for (const err of this.parseResult.parseErrors) {
        this.toastr.warning(err, 'Import Warning');
      }
    }

    this.parsedTrades = this.parseResult.trades || [];
    this.adjustments = this.parseResult.adjustments || [];
    this.rowErrors = this.parseResult.rowErrors || [];
    this.failedCount = this.rowErrors.length;
    this.totalRowsRead = this.parseResult.totalRows || (this.parsedTrades.length + this.adjustments.length + this.failedCount);

    // Run reconciliation against existing journal trades
    this.reconcileWithExisting();
    this.fileParsed = true;
  }

  public navigateToBacktestStudio(): void {
    this.closeModal();
    this.router.navigate(['/admin/chart-view'], { queryParams: { mode: 'replay' } });
  }

  public onTimezoneChange(): void {
    if (this.selectedFile) {
      this.processFile(this.selectedFile);
    } else if (this.parsedTrades.length > 0) {
      this.reconcileWithExisting();
    }
  }

  public reconcileWithExisting(): void {
    let newTotal = 0;
    let dupTotal = 0;
    const seenDealIds = new Set<number>();
    const seenSigs = new Set<string>();

    for (const trade of this.parsedTrades) {
      let isDup = false;

      if (trade.dealId && trade.dealId > 0 && seenDealIds.has(trade.dealId)) {
        isDup = true;
      }
      if (!isDup && trade.formattedNotes && trade.formattedNotes.includes('<!--MT5_DEAL:')) {
        const start = trade.formattedNotes.indexOf('<!--MT5_DEAL:');
        const end = trade.formattedNotes.indexOf('-->', start);
        if (start >= 0 && end > start) {
          const sig = trade.formattedNotes.substring(start, end + 3);
          if (seenSigs.has(sig)) isDup = true;
          else seenSigs.add(sig);
        }
      }

      // Check against existing journal trades
      if (!isDup && this.existingTrades && this.existingTrades.length > 0) {
        const tradeOpenMs = trade.openTime ? new Date(trade.openTime).getTime() : 0;
        const tradeCloseMs = trade.closeTime ? new Date(trade.closeTime).getTime() : 0;
        for (const exist of this.existingTrades) {
          if (trade.dealId && trade.dealId > 0 && Number(exist.TicketId) === Number(trade.dealId)) {
            isDup = true;
            break;
          }
          if (exist.Notes && trade.dealId && trade.dealId > 0 && exist.Notes.includes(`"deal":${trade.dealId}`)) {
            isDup = true;
            break;
          }
          if (exist.Notes && trade.ticketId && exist.Notes.includes(trade.ticketId)) {
            isDup = true;
            break;
          }
          const existOpenMs = exist.OpenTime ? new Date(exist.OpenTime).getTime() : 0;
          const existCloseMs = exist.CloseTime ? new Date(exist.CloseTime).getTime() : 0;
          const sameOpenTime = !existOpenMs || !tradeOpenMs || Math.abs(existOpenMs - tradeOpenMs) < 5000;
          const sameCloseTime = !existCloseMs || (!tradeCloseMs && !existCloseMs) || (tradeCloseMs > 0 && Math.abs(existCloseMs - tradeCloseMs) < 5000);

          // Exact trade duplicate check WITH timestamp match
          if (exist.Symbol === trade.symbol
            && exist.TradeType === trade.tradeType
            && Math.abs(exist.Volume - trade.volume) < 0.0001
            && Math.abs(exist.OpenPrice - trade.openPrice) < 0.0001
            && Math.abs((exist.ClosePrice || 0) - (trade.closePrice || 0)) < 0.0001
            && sameOpenTime
            && sameCloseTime) {
            isDup = true;
            break;
          }
        }
      }

      if (trade.dealId && trade.dealId > 0) {
        seenDealIds.add(trade.dealId);
      }

      trade.isDuplicate = isDup;
      trade.selectedForImport = !isDup; // Select only new rows by default

      if (isDup) {
        dupTotal++;
      } else {
        newTotal++;
      }
    }

    this.newCount = newTotal;
    this.duplicateCount = dupTotal;
    this.updateSelectedCount();
  }

  public toggleSelectAll(event: any): void {
    const checked = event.target.checked;
    for (const trade of this.parsedTrades) {
      if (!trade.isDuplicate) {
        trade.selectedForImport = checked;
      }
    }
    this.updateSelectedCount();
  }

  public updateSelectedCount(): void {
    this.selectedCount = this.parsedTrades.filter(t => t.selectedForImport).length;
  }

  public commitImport(): void {
    const selected = this.parsedTrades.filter(t => t.selectedForImport);
    if (selected.length === 0) {
      this.toastr.warning('Please select at least one trade to import.');
      return;
    }

    if (!this.selectedAccountId || this.selectedAccountId <= 0) {
      this.toastr.error('Please choose a valid destination trading account.');
      return;
    }

    if (this.selectedFile) {
      const selectedIndices = this.parsedTrades
        .map((t, idx) => (t.selectedForImport ? idx : -1))
        .filter(idx => idx >= 0);

      const formData = new FormData();
      formData.append('file', this.selectedFile, this.selectedFile.name);
      formData.append('tradingAccountId', this.selectedAccountId.toString());
      formData.append('timezoneOffsetHours', this.timezoneOffsetHours.toString());
      formData.append('previewOnly', 'false');
      if (this.selectedWorksheet) {
        formData.append('worksheetName', this.selectedWorksheet);
      }
      formData.append('selectedIndices', selectedIndices.join(','));

      this.isLoading = true;
      this.appService.uploadTradeCsv(formData).subscribe({
        next: (res: any) => {
          this.isLoading = false;
          if (res.Success) {
            this.toastr.success(`Successfully imported ${res.ImportedCount} trades!`, 'Import Completed');
            this.closeModal();
            this.importCompleted.emit(res.ImportedCount);
          } else {
            this.toastr.error(res.Message || 'Failed to complete import');
          }
        },
        error: (err: any) => {
          this.isLoading = false;
          this.toastr.error(err.error?.Message || 'Server error during import');
        }
      });
      return;
    }

    // Fallback: Convert to Trade entity payload matching database schema constraints
    const tradesPayload = selected.map(s => ({
      TradingAccountId: this.selectedAccountId,
      Symbol: s.symbol,
      TradeType: s.tradeType,
      Volume: s.volume,
      OpenPrice: s.openPrice,
      ClosePrice: s.closePrice,
      OpenTime: s.openTime,
      CloseTime: s.closeTime,
      StopLoss: s.stopLoss,
      TakeProfit: s.takeProfit,
      Commission: s.commission,
      Swap: s.swap,
      Fee: 0,
      GrossProfit: s.closePrice ? +(s.netProfit - s.commission - s.swap).toFixed(2) : 0,
      NetProfit: s.netProfit,
      SetupStrategy: 'MT5 CSV Import',
      SessionName: 'Automated Ingestion',
      Notes: s.formattedNotes,
      Source: 'CSV',
      Status: 1
    }));

    const bulkRequest = {
      TradingAccountId: this.selectedAccountId,
      StaffLoginId: 0, // Server strictly resolves caller identity from validated Bearer claims
      Trades: tradesPayload
    };

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(bulkRequest)).toString()
    };

    this.isLoading = true;
    this.appService.bulkImportTrades(obj).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res.Message === ConstantData.SuccessMessage) {
          this.toastr.success(`Successfully imported ${res.ImportedCount} trades!`, 'Import Completed');
          this.closeModal();
          this.importCompleted.emit(res.ImportedCount);
        } else {
          this.toastr.error(res.Message || 'Failed to complete bulk import');
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        if (err.status === 401) {
          this.toastr.error('Session expired or unauthorized. Please log in again.');
        } else if (err.status === 403) {
          this.toastr.error(err.error?.Message || 'Access denied: You do not have permission for this trading account.');
        } else {
          this.toastr.error(err.error?.Message || 'Server error during bulk trade ingestion');
        }
      }
    });
  }

  /**
   * Fast server-side multipart direct upload option via TradeController.UploadCsv
   */
  public uploadDirectlyToServer(): void {
    if (!this.selectedFile) {
      this.toastr.warning('Please select a file first.');
      return;
    }

    if (!this.selectedAccountId || this.selectedAccountId <= 0) {
      this.toastr.error('Please choose a valid destination trading account.');
      return;
    }

    const formData = new FormData();
    formData.append('file', this.selectedFile, this.selectedFile.name);
    formData.append('tradingAccountId', this.selectedAccountId.toString());
    formData.append('timezoneOffsetHours', this.timezoneOffsetHours.toString());
    formData.append('previewOnly', 'false');
    if (this.selectedWorksheet) {
      formData.append('worksheetName', this.selectedWorksheet);
    }

    this.isLoading = true;
    this.appService.uploadTradeCsv(formData).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res.Success) {
          this.toastr.success(`Successfully ingested ${res.ImportedCount} trades directly to server!`, 'Server Ingestion Complete');
          this.closeModal();
          this.importCompleted.emit(res.ImportedCount);
        } else {
          this.toastr.error(res.Message || 'Failed to complete server upload');
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.toastr.error(err.error?.Message || 'Server error during multipart CSV upload');
      }
    });
  }
}
