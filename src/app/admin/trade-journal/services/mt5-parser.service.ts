import { Injectable } from '@angular/core';
import { CandleBar, ChartDataService, TimeframeId } from '../../../utils/chart-data.service';
import * as XLSX from 'xlsx';

/**
 * Standard normalized trade record parsed from MT5 sources.
 */
export interface NormalizedImportTrade {
  ticketId: string;           // Compound stable signature: MT5_${acc}_${pos}_${deal}
  dealId: number;             // MT5 Exit Deal ticket
  orderId: number;            // MT5 Order ticket
  positionId: number;         // MT5 Position ticket
  accountNumber: string;      // MT5 Account Number (if present in report)
  symbol: string;             // Financial instrument symbol (e.g. 'XAUUSD')
  tradeType: number;          // 1 = Buy, 2 = Sell
  volume: number;             // Executed lots
  openPrice: number;          // Entry execution price
  closePrice?: number;        // Exit execution price (optional for open positions)
  openTime: string;           // ISO-8601 UTC timestamp
  closeTime?: string;         // ISO-8601 UTC timestamp (optional for open positions)
  stopLoss?: number;          // Stop loss price
  takeProfit?: number;        // Take profit price
  commission: number;         // Total round-trip commission
  swap: number;               // Overnight financing fee
  netProfit: number;          // Net financial PnL (profit + commission + swap + fees)
  rawNotes: string;           // Preserved broker/client comments
  formattedNotes: string;     // With embedded metadata comment <!--MT5_DEAL:...-->
  isDuplicate: boolean;       // Marked during reconciliation
  selectedForImport: boolean; // Trader approval toggle in preview
  isOpen?: boolean;           // Active floating trade
}

export interface AccountAdjustment {
  dealId: number;
  time: string;
  type: 'deposit' | 'withdrawal' | 'credit';
  amount: number;
  comment: string;
}

export interface CsvRowError {
  rowNumber: number;
  rawLine: string;
  errorMessage: string;
}

export interface Mt5ParseResult {
  sourceType: 'MT5_HTML_REPORT' | 'MT5_DEALS_CSV' | 'GENERIC_TRADES_CSV' | 'MT5_EXCEL_REPORT';
  accountNumber?: string;
  broker?: string;
  currency?: string;
  reportDate?: string;
  totalRows: number;
  trades: NormalizedImportTrade[];
  adjustments: AccountAdjustment[];
  parseErrors: string[];
  rowErrors: CsvRowError[];
  isCandleBarExport?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class Mt5ParserService {

  constructor(private chartDataService: ChartDataService) {}

  /**
   * Parses official MT5 HTML Closed-Deals Reports ('ReportHistory-XXXXXXX.html').
   */
  public parseMt5HtmlReport(htmlContent: string, timezoneOffsetHours: number = 0): Mt5ParseResult {
    const result: Mt5ParseResult = {
      sourceType: 'MT5_HTML_REPORT',
      totalRows: 0,
      trades: [],
      adjustments: [],
      parseErrors: [],
      rowErrors: []
    };

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, 'text/html');

      // 1. Extract Header Metadata
      const bodyText = doc.body.innerText || doc.body.textContent || '';
      const accMatch = bodyText.match(/(?:Account|Login):\s*(\d+)/i) || htmlContent.match(/(\d{5,12})\s*\(USD|\(EUR/i);
      if (accMatch) {
        result.accountNumber = accMatch[1];
      }

      const brokerMatch = bodyText.match(/(?:Company|Broker):\s*([^\n\r]+)/i);
      if (brokerMatch) {
        result.broker = brokerMatch[1].trim();
      }

      // 2. Identify Tables
      const tables = Array.from(doc.querySelectorAll('table'));
      let dealsTable: HTMLTableElement | null = null;

      for (const tbl of tables) {
        const text = tbl.innerText || tbl.textContent || '';
        if (text.includes('Deal') && text.includes('Direction') && text.includes('Volume')) {
          dealsTable = tbl;
          break;
        } else if (text.includes('Deals') && text.includes('Profit')) {
          dealsTable = tbl;
          break;
        }
      }

      if (!dealsTable) {
        // Fallback: look for generic table with Deal rows
        for (const tbl of tables) {
          const rows = tbl.querySelectorAll('tr');
          if (rows.length > 5) {
            dealsTable = tbl;
            break;
          }
        }
      }

      if (!dealsTable) {
        result.parseErrors.push('Could not locate the Deals table in the provided MT5 HTML report.');
        return result;
      }

      // 3. Parse Raw Deals
      const rows = Array.from(dealsTable.querySelectorAll('tr'));
      const inDeals = new Map<number, any>(); // Map positionId -> inDeal
      const outDeals: any[] = [];

      let headers: string[] = [];

      for (const row of rows) {
        const cells = Array.from(row.querySelectorAll('td, th')).map(c => (c.textContent || '').trim());
        if (cells.length < 5) continue;

        // Detect header row
        if (cells.some(c => c.toLowerCase() === 'deal' || c.toLowerCase() === 'ticket')) {
          headers = cells.map(c => c.toLowerCase());
          continue;
        }

        // Deal Row mapping
        const deal = this.mapDealRow(cells, headers, timezoneOffsetHours);
        if (!deal) continue;

        if (deal.type === 'balance') {
          result.adjustments.push({
            dealId: deal.dealId,
            time: deal.time,
            type: deal.profit >= 0 ? 'deposit' : 'withdrawal',
            amount: Math.abs(deal.profit),
            comment: deal.comment || ''
          });
        } else if (deal.direction === 'in') {
          inDeals.set(deal.positionId || deal.orderId, deal);
        } else if (deal.direction === 'out' || deal.direction === 'in/out') {
          outDeals.push(deal);
        }
      }

      // 4. Match Exit Deals with Entry Deals
      for (const out of outDeals) {
        const inDeal = inDeals.get(out.positionId || out.orderId);
        const openTime = inDeal ? inDeal.time : out.time;
        const openPrice = inDeal ? inDeal.price : out.price;
        const entryCommission = inDeal ? inDeal.commission : 0;
        const totalCommission = +(entryCommission + out.commission).toFixed(2);
        const netProfit = +(out.profit + totalCommission + out.swap + out.fee).toFixed(2);
        const tradeType = inDeal ? (inDeal.orderType === 'buy' ? 1 : 2) : (out.orderType === 'sell' ? 1 : 2);

        const accNum = result.accountNumber || '0';
        const ticketId = `MT5_${accNum}_${out.positionId || 0}_${out.dealId}`;

        const metadata = {
          deal: out.dealId,
          order: out.orderId,
          position: out.positionId,
          acc: accNum,
          source: 'MT5_HTML'
        };

        const trade: NormalizedImportTrade = {
          ticketId,
          dealId: out.dealId,
          orderId: out.orderId,
          positionId: out.positionId,
          accountNumber: accNum,
          symbol: out.symbol || (inDeal ? inDeal.symbol : 'UNKNOWN'),
          tradeType,
          volume: out.volume,
          openPrice,
          closePrice: out.price,
          openTime,
          closeTime: out.time,
          commission: totalCommission,
          swap: out.swap,
          netProfit,
          rawNotes: out.comment || '',
          formattedNotes: `<!--MT5_DEAL:${JSON.stringify(metadata)}-->\n${out.comment || ''}`.trim(),
          isDuplicate: false,
          selectedForImport: true
        };

        result.trades.push(trade);
      }

    } catch (e: any) {
      result.parseErrors.push(`Failed to parse MT5 HTML report: ${e?.message || e}`);
    }

    return result;
  }

  /**
   * Normalizes a CSV/TSV row into cells handling quotes.
   */
  private splitRow(row: string, delimiter: string): string[] {
    if (!row) return [];
    const result: string[] = [];
    let inQuotes = false;
    let current = '';

    for (let i = 0; i < row.length; i++) {
      const char = row[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === delimiter && !inQuotes) {
        result.push(current.trim().replace(/^"|"$/g, ''));
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim().replace(/^"|"$/g, ''));
    return result;
  }

  private detectDelimiter(lines: string[]): string {
    let tabs = 0;
    let semis = 0;
    let commas = 0;
    for (const l of lines.slice(0, 5)) {
      tabs += (l.match(/\t/g) || []).length;
      semis += (l.match(/;/g) || []).length;
      commas += (l.match(/,/g) || []).length;
    }
    if (tabs >= semis && tabs >= commas && tabs > 0) return '\t';
    if (semis > commas && semis > 0) return ';';
    return ',';
  }

  private buildHeaderIndexMap(headers: string[]): Map<string, number> {
    const map = new Map<string, number>();
    for (let i = 0; i < headers.length; i++) {
      const h = headers[i].trim().toLowerCase().replace(/[\s_\-\/\.]/g, '');
      if (!h) continue;

      if (['deal', 'ticket', 'orderid', 'id', 'ticketid', 'dealid', '#'].some(s => h.includes(s))) {
        if (!map.has('deal')) map.set('deal', i);
      } else if (['order', 'orderticket'].some(s => h.includes(s))) {
        if (!map.has('order')) map.set('order', i);
      } else if (['position', 'positionid', 'pos'].some(s => h.includes(s))) {
        if (!map.has('position')) map.set('position', i);
      } else if (['opentime', 'entrytime', 'timeopen', 'dateopen'].some(s => h.includes(s))) {
        if (!map.has('opentime')) map.set('opentime', i);
      } else if (['closetime', 'exittime', 'timeclose', 'dateclose'].some(s => h.includes(s))) {
        if (!map.has('closetime')) map.set('closetime', i);
      } else if (['time', 'date', 'timestamp', 'datetime'].some(s => h.includes(s))) {
        if (!map.has('time')) map.set('time', i);
      } else if (['symbol', 'item', 'instrument', 'pair', 'currency', 'asset'].some(s => h.includes(s))) {
        if (!map.has('symbol')) map.set('symbol', i);
      } else if (['direction', 'side', 'dir'].some(s => h.includes(s))) {
        if (!map.has('direction')) map.set('direction', i);
      } else if (['type', 'action', 'cmd'].some(s => h.includes(s))) {
        if (!map.has('type')) map.set('type', i);
      } else if (['volume', 'lots', 'size', 'qty', 'amount'].some(s => h.includes(s))) {
        if (!map.has('volume')) map.set('volume', i);
      } else if (['openprice', 'inprice', 'entryprice', 'priceopen'].some(s => h.includes(s))) {
        if (!map.has('openprice')) map.set('openprice', i);
      } else if (['closeprice', 'outprice', 'exitprice', 'priceclose'].some(s => h.includes(s))) {
        if (!map.has('closeprice')) map.set('closeprice', i);
      } else if (['price', 'rate', 'execprice'].some(s => h.includes(s))) {
        if (!map.has('price')) map.set('price', i);
      } else if (['sl', 'stoploss'].some(s => h.includes(s))) {
        if (!map.has('stoploss')) map.set('stoploss', i);
      } else if (['tp', 'takeprofit'].some(s => h.includes(s))) {
        if (!map.has('takeprofit')) map.set('takeprofit', i);
      } else if (['comment', 'notes', 'memo'].some(s => h.includes(s))) {
        if (!map.has('comment')) map.set('comment', i);
      } else if (h === 'comm' || ['commission', 'taxes'].some(s => h.includes(s))) {
        if (!map.has('commission')) map.set('commission', i);
      } else if (['swap', 'rollover', 'financing', 'interest'].some(s => h.includes(s))) {
        if (!map.has('swap')) map.set('swap', i);
      } else if (['fee', 'fees'].some(s => h.includes(s))) {
        if (!map.has('fee')) map.set('fee', i);
      } else if (['profit', 'netprofit', 'pnl', 'grossprofit', 'closedpl'].some(s => h.includes(s))) {
        if (!map.has('profit')) map.set('profit', i);
      }
    }
    return map;
  }

  private getMappedCell(cells: string[], map: Map<string, number>, key: string): string | null {
    const idx = map.get(key);
    if (idx !== undefined && idx >= 0 && idx < cells.length) {
      return cells[idx].trim();
    }
    return null;
  }

  private cleanNumber(val: any): number {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    let clean = String(val).trim().replace(/[$€£US\s\u00A0]/g, '');
    if (clean.startsWith('(') && clean.endsWith(')')) {
      clean = '-' + clean.substring(1, clean.length - 1);
    }
    if (clean.endsWith('-')) {
      clean = '-' + clean.substring(0, clean.length - 1);
    }
    // Handle European comma decimal (e.g. 1234,56)
    if (clean.includes(',') && !clean.includes('.')) {
      clean = clean.replace(',', '.');
    } else {
      clean = clean.replace(/,/g, '');
    }
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  }

  private cleanNullableNumber(val: any): number | undefined {
    if (!val || val === '--' || val === '-' || val === '0' || val === '0.0') return undefined;
    const n = this.cleanNumber(val);
    return n > 0 ? n : undefined;
  }

  private cleanLong(val: any): number {
    if (!val) return 0;
    const clean = String(val).replace(/[^\d]/g, '');
    const num = parseInt(clean, 10);
    return isNaN(num) ? 0 : num;
  }

  /**
   * Identifies whether the file is an OHLCV Candlestick Bar export instead of closed trade history.
   */
  public isCandleBarExport(headers: string[], lines: string[]): boolean {
    if (!headers || headers.length === 0) return false;
    const joined = headers.join(' ').toLowerCase().replace(/<|>/g, '');
    const hasOhlc = joined.includes('open') && joined.includes('high') && joined.includes('low') && joined.includes('close');
    const hasDeals = joined.includes('deal') || joined.includes('profit') || joined.includes('commission') || joined.includes('pnl') || joined.includes('direction');
    if (hasOhlc && !hasDeals) return true;

    const firstLine = lines && lines.length > 0 ? lines[0] : '';
    if (firstLine.includes('<OPEN>') || firstLine.includes('<HIGH>') || firstLine.includes('<TICKVOL>') || firstLine.includes('<VOL>')) {
      return true;
    }
    return false;
  }

  /**
   * Parses MT5 OpenXML Excel reports (.xlsx / .xls workbooks).
   */
  public parseMt5ExcelReport(buffer: ArrayBuffer, timezoneOffsetHours: number = 0): Mt5ParseResult {
    const result: Mt5ParseResult = {
      sourceType: 'MT5_EXCEL_REPORT',
      totalRows: 0,
      trades: [],
      adjustments: [],
      parseErrors: [],
      rowErrors: []
    };

    try {
      const workbook = XLSX.read(buffer, { type: 'array' });
      if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
        result.parseErrors.push('Excel workbook is empty or contains no worksheets.');
        return result;
      }

      // Check sheet names: look for 'Deals', 'ReportHistory', 'History', or fallback to the first sheet
      let targetSheetName = workbook.SheetNames[0];
      for (const name of workbook.SheetNames) {
        const lower = name.toLowerCase();
        if (lower === 'deals' || lower === 'reporthistory' || lower === 'history') {
          targetSheetName = name;
          break;
        }
      }

      const worksheet = workbook.Sheets[targetSheetName];
      if (!worksheet) {
        result.parseErrors.push(`Worksheet '${targetSheetName}' not found in workbook.`);
        return result;
      }

      const tsvText = XLSX.utils.sheet_to_csv(worksheet, { FS: '\t' });
      if (!tsvText || !tsvText.trim()) {
        result.parseErrors.push(`Worksheet '${targetSheetName}' contains no data.`);
        return result;
      }

      const accMatch = tsvText.match(/(?:Account|Login):\s*(\d+)/i) || tsvText.match(/(\d{5,12})\s*\(USD|\(EUR/i);
      if (accMatch) {
        result.accountNumber = accMatch[1];
      }
      const brokerMatch = tsvText.match(/(?:Company|Broker):\s*([^\t\r\n]+)/i);
      if (brokerMatch) {
        result.broker = brokerMatch[1].trim();
      }

      const parsedCsv = this.parseMt5DealsCsv(tsvText, timezoneOffsetHours);
      result.trades = parsedCsv.trades;
      result.adjustments = parsedCsv.adjustments;
      result.rowErrors = parsedCsv.rowErrors;
      result.parseErrors.push(...parsedCsv.parseErrors);
      result.totalRows = parsedCsv.totalRows;
      result.isCandleBarExport = parsedCsv.isCandleBarExport;
      if (!result.accountNumber) result.accountNumber = parsedCsv.accountNumber;
      if (!result.broker) result.broker = parsedCsv.broker;

      return result;
    } catch (err: any) {
      result.parseErrors.push('Failed to parse Excel workbook: ' + (err?.message || err));
      return result;
    }
  }

  /**
   * Parses MT5 Deals CSV / TSV text with synonym mapping, paired and single-row trade support, and row-level errors.
   */
  public parseMt5DealsCsv(content: string, timezoneOffsetHours: number = 0): Mt5ParseResult {
    const result: Mt5ParseResult = {
      sourceType: 'MT5_DEALS_CSV',
      totalRows: 0,
      trades: [],
      adjustments: [],
      parseErrors: [],
      rowErrors: []
    };

    try {
      const rawLines = content.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      result.totalRows = rawLines.length;

      if (rawLines.length < 2) {
        result.parseErrors.push('File is empty or contains no trade data.');
        result.rowErrors.push({
          rowNumber: 1,
          rawLine: rawLines[0] || '',
          errorMessage: 'File must contain at least a header row and one trade row.'
        });
        return result;
      }

      const delimiter = this.detectDelimiter(rawLines);

      // Dynamically scan for the true header row (up to first 30 lines)
      let headerLineIndex = 0;
      let rawHeaders = this.splitRow(rawLines[0], delimiter);
      let headerMap = this.buildHeaderIndexMap(rawHeaders);

      for (let i = 0; i < Math.min(rawLines.length, 30); i++) {
        const candidate = this.splitRow(rawLines[i], delimiter);
        const candidateMap = this.buildHeaderIndexMap(candidate);
        let matchedCount = 0;
        if (candidateMap.has('deal') || candidateMap.has('ticket') || candidateMap.has('order')) matchedCount++;
        if (candidateMap.has('symbol')) matchedCount++;
        if (candidateMap.has('type') || candidateMap.has('direction')) matchedCount++;
        if (candidateMap.has('volume')) matchedCount++;
        if (candidateMap.has('profit')) matchedCount++;
        if (candidateMap.has('price') || candidateMap.has('openprice')) matchedCount++;

        if (matchedCount >= 2) {
          headerLineIndex = i;
          rawHeaders = candidate;
          headerMap = candidateMap;
          break;
        }
      }

      // Check if file is Candlestick Bar export instead of trade history
      if (this.isCandleBarExport(rawHeaders, rawLines)) {
        result.isCandleBarExport = true;
        result.parseErrors.push('This file appears to be historical candlestick bar data (OHLCV) rather than closed trade history. To visualize or replay candle data, please import it into Historical Replay.');
        return result;
      }

      const inDeals = new Map<number, any[]>();
      const outDeals: any[] = [];
      const singleRowTrades: NormalizedImportTrade[] = [];

      for (let i = headerLineIndex + 1; i < rawLines.length; i++) {
        const rowNum = i + 1;
        const line = rawLines[i].trim();
        if (!line) continue;
        const cells = this.splitRow(line, delimiter);

        // Check for sub-table header transition (e.g. Orders -> Deals)
        const rowHeaderMap = this.buildHeaderIndexMap(cells);
        let subHeaderMatch = 0;
        if (rowHeaderMap.has('deal') || rowHeaderMap.has('ticket') || rowHeaderMap.has('order')) subHeaderMatch++;
        if (rowHeaderMap.has('symbol')) subHeaderMatch++;
        if (rowHeaderMap.has('type') || rowHeaderMap.has('direction')) subHeaderMatch++;
        if (rowHeaderMap.has('volume')) subHeaderMatch++;
        if (rowHeaderMap.has('profit')) subHeaderMatch++;
        if (subHeaderMatch >= 2) {
          headerMap = rowHeaderMap;
          continue;
        }

        // Check if this line is a section heading, report title, or summary row:
        const joined = cells.join(' ').toLowerCase();
        if (cells.length < 3 || 
            joined.startsWith('orders') || joined.startsWith('deals') || joined.startsWith('positions') ||
            joined.startsWith('summary') || joined.startsWith('closed p/l') || joined.startsWith('open positions') ||
            joined.startsWith('working orders') || joined.startsWith('balance:') || joined.startsWith('equity:') ||
            joined.startsWith('total ') || joined.startsWith('report') || joined.startsWith('account:')) {
          // Gracefully skip section titles and summary rows
          continue;
        }

        // 1. Balance adjustment operation
        if (joined.includes('balance') || joined.includes('deposit') || joined.includes('withdrawal') || joined.includes('credit')) {
          const profitVal = this.cleanNumber(this.getMappedCell(cells, headerMap, 'profit') || cells[cells.length - 1]);
          const timeStr = this.getMappedCell(cells, headerMap, 'time') || cells[0];
          const dealIdVal = this.cleanLong(this.getMappedCell(cells, headerMap, 'deal') || cells[0]) || Date.now();
          const comment = this.getMappedCell(cells, headerMap, 'comment') || 'Account Balance Operation';

          result.adjustments.push({
            dealId: dealIdVal,
            time: this.normalizeDate(timeStr, timezoneOffsetHours),
            type: profitVal >= 0 ? 'deposit' : 'withdrawal',
            amount: Math.abs(profitVal),
            comment
          });
          continue;
        }

        // 2. Extract Fields via synonym mapping
        let symbol = (this.getMappedCell(cells, headerMap, 'symbol') || '').toUpperCase().trim();
        let timeStr = this.getMappedCell(cells, headerMap, 'time') || '';
        let openTimeStr = this.getMappedCell(cells, headerMap, 'opentime');
        let closeTimeStr = this.getMappedCell(cells, headerMap, 'closetime');
        let typeStr = (this.getMappedCell(cells, headerMap, 'type') || '').toLowerCase();
        let dirStr = (this.getMappedCell(cells, headerMap, 'direction') || '').toLowerCase();
        let volStr = this.getMappedCell(cells, headerMap, 'volume');
        let priceStr = this.getMappedCell(cells, headerMap, 'price');
        let openPriceStr = this.getMappedCell(cells, headerMap, 'openprice');
        let closePriceStr = this.getMappedCell(cells, headerMap, 'closeprice');
        let profitStr = this.getMappedCell(cells, headerMap, 'profit');
        let commStr = this.getMappedCell(cells, headerMap, 'commission');
        let swapStr = this.getMappedCell(cells, headerMap, 'swap');
        let feeStr = this.getMappedCell(cells, headerMap, 'fee');
        let slStr = this.getMappedCell(cells, headerMap, 'stoploss');
        let tpStr = this.getMappedCell(cells, headerMap, 'takeprofit');
        let dealIdStr = this.getMappedCell(cells, headerMap, 'deal');
        let orderIdStr = this.getMappedCell(cells, headerMap, 'order');
        let posIdStr = this.getMappedCell(cells, headerMap, 'position');
        let comment = this.getMappedCell(cells, headerMap, 'comment') || '';

        // Fallback for missing headers with standard positional MT5 exports
        if (!symbol || !volStr) {
          if (cells.length >= 6 && (cells[0].includes('.') || cells[0].includes('-') || cells[0].includes(':'))) {
            timeStr = cells[0];
            dealIdStr = cells[1];
            symbol = cells[2]?.toUpperCase() || '';
            typeStr = (cells[3] || '').toLowerCase();
            dirStr = cells.length > 4 ? (cells[4] || '').toLowerCase() : '';
            volStr = cells.length > 5 ? cells[5] : '';
            priceStr = cells.length > 6 ? cells[6] : '';
            orderIdStr = cells.length > 7 ? cells[7] : '';
            commStr = cells.length > 8 ? cells[8] : '';
            feeStr = cells.length > 9 ? cells[9] : '';
            swapStr = cells.length > 10 ? cells[10] : '';
            profitStr = cells.length > 11 ? cells[11] : '';
            comment = cells.length > 12 ? cells[12] : '';
          } else if (cells.length >= 6) {
            dealIdStr = cells[0];
            timeStr = cells[1];
            orderIdStr = cells[2];
            symbol = cells[3]?.toUpperCase() || '';
            typeStr = (cells[4] || '').toLowerCase();
            dirStr = cells.length > 5 ? (cells[5] || '').toLowerCase() : '';
            volStr = cells.length > 6 ? cells[6] : '';
            priceStr = cells.length > 7 ? cells[7] : '';
            commStr = cells.length > 8 ? cells[8] : '';
            swapStr = cells.length > 9 ? cells[9] : '';
            profitStr = cells.length > 10 ? cells[10] : '';
          }
        }

        if (!symbol) {
          result.rowErrors.push({
            rowNumber: rowNum,
            rawLine: line,
            errorMessage: 'Financial instrument symbol is missing or could not be identified.'
          });
          continue;
        }

        const volume = this.cleanNumber(volStr);
        if (volume <= 0) {
          result.rowErrors.push({
            rowNumber: rowNum,
            rawLine: line,
            errorMessage: `Trade volume/lot size must be greater than zero (found: '${volStr}').`
          });
          continue;
        }

        const price = this.cleanNumber(priceStr);
        const openPrice = this.cleanNumber(openPriceStr);
        const closePrice = this.cleanNumber(closePriceStr);

        if (price <= 0 && openPrice <= 0 && closePrice <= 0) {
          result.rowErrors.push({
            rowNumber: rowNum,
            rawLine: line,
            errorMessage: 'Execution price is missing or invalid.'
          });
          continue;
        }

        const dealId = this.cleanLong(dealIdStr);
        const orderId = this.cleanLong(orderIdStr);
        let posId = this.cleanLong(posIdStr);
        if (posId === 0) posId = orderId > 0 ? orderId : dealId;

        const commission = this.cleanNumber(commStr);
        const swap = this.cleanNumber(swapStr);
        const fee = this.cleanNumber(feeStr);
        const profit = this.cleanNumber(profitStr);
        const sl = this.cleanNullableNumber(slStr);
        const tp = this.cleanNullableNumber(tpStr);

        const execTime = this.normalizeDate(timeStr || closeTimeStr || openTimeStr || '', timezoneOffsetHours);
        const openTimeUtc = openTimeStr ? this.normalizeDate(openTimeStr, timezoneOffsetHours) : null;
        const closeTimeUtc = closeTimeStr ? this.normalizeDate(closeTimeStr, timezoneOffsetHours) : null;

        // Check if single-row trade (has both entry & exit values in one row)
        const isSingleRow = (openPrice > 0 && closePrice > 0) || (openTimeUtc !== null && closeTimeUtc !== null);

        if (isSingleRow) {
          const tradeType = typeStr === 'sell' ? 2 : 1;
          const totalComm = +commission.toFixed(2);
          const netProfit = +(profit + totalComm + swap + fee).toFixed(2);
          const finalOpenPrice = openPrice > 0 ? openPrice : price;
          const finalClosePrice = closePrice > 0 ? closePrice : price;
          const finalOpenTime = openTimeUtc || execTime;
          const finalCloseTime = closeTimeUtc || execTime;

          const ticketId = `MT5_0_${posId}_${dealId || Date.now()}`;
          const metadata = { deal: dealId, order: orderId, pos: posId, src: 'CSV_SINGLE' };

          singleRowTrades.push({
            ticketId,
            dealId,
            orderId,
            positionId: posId,
            accountNumber: '0',
            symbol,
            tradeType,
            volume,
            openPrice: finalOpenPrice,
            closePrice: finalClosePrice,
            openTime: finalOpenTime,
            closeTime: finalCloseTime,
            stopLoss: sl,
            takeProfit: tp,
            commission: totalComm,
            swap,
            netProfit,
            rawNotes: comment,
            formattedNotes: `<!--MT5_DEAL:${JSON.stringify(metadata)}-->\n${comment}`.trim(),
            isDuplicate: false,
            selectedForImport: true
          });
        } else {
          // MT5 deal row (direction: in, out, in/out)
          const dealRecord = {
            dealId,
            orderId,
            positionId: posId,
            symbol,
            orderType: typeStr,
            direction: dirStr,
            volume,
            price: price > 0 ? price : (closePrice > 0 ? closePrice : openPrice),
            openPrice,
            closePrice,
            stopLoss: sl,
            takeProfit: tp,
            commission,
            swap,
            fee,
            profit,
            time: execTime,
            comment,
            wasMatched: false
          };

          if (dirStr === 'in') {
            const key = posId > 0 ? posId : (orderId > 0 ? orderId : dealId);
            const arr = inDeals.get(key) || [];
            arr.push(dealRecord);
            inDeals.set(key, arr);
          } else if (dirStr === 'out' || dirStr === 'in/out' || dirStr === 'inout') {
            outDeals.push(dealRecord);
          } else {
            // Direction unspecified: if profit non-zero, treat as out
            if (profit !== 0 || closePrice > 0) {
              outDeals.push(dealRecord);
            } else {
              const key = posId > 0 ? posId : dealId;
              const arr = inDeals.get(key) || [];
              arr.push(dealRecord);
              inDeals.set(key, arr);
            }
          }
        }
      }

      // Build aggregated entry state per position (supports scale-in and partial exits without commission double-counting)
      const entryState = new Map<number, any>();
      inDeals.forEach((arr, key) => {
        if (!arr || arr.length === 0) return;
        const totalVol = arr.reduce((sum, d) => sum + d.volume, 0);
        const weightedOpen = totalVol > 0
          ? +(arr.reduce((sum, d) => sum + d.volume * d.price, 0) / totalVol).toFixed(5)
          : arr[0].price;
        const earliestTime = arr.reduce((min, d) => (d.time < min ? d.time : min), arr[0].time);
        entryState.set(key, {
          ...arr[0],
          volume: totalVol,
          remainingVolume: totalVol,
          allocatedCommission: 0,
          price: weightedOpen,
          time: earliestTime,
          commission: arr.reduce((sum, d) => sum + d.commission, 0),
          rawList: arr
        });
      });

      // Match exit deals with entry deals
      for (const out of outDeals) {
        const key = out.positionId > 0 ? out.positionId : (out.orderId > 0 ? out.orderId : out.dealId);
        const inDeal = entryState.get(key);
        let entryCommission = 0;
        if (inDeal) {
          inDeal.rawList.forEach((r: any) => (r.wasMatched = true));
          const ratio = inDeal.volume > 0 ? Math.min(1.0, out.volume / inDeal.volume) : 1.0;
          entryCommission = +(inDeal.commission * ratio).toFixed(2);
          inDeal.remainingVolume = Math.max(0, inDeal.remainingVolume - out.volume);
          inDeal.allocatedCommission += entryCommission;
          if (inDeal.remainingVolume <= 0.00001) {
            entryCommission += +(inDeal.commission - inDeal.allocatedCommission).toFixed(2);
            inDeal.allocatedCommission = inDeal.commission;
            inDeal.remainingVolume = 0;
          }
        }

        const openTime = inDeal ? inDeal.time : out.time;
        const openPrice = inDeal ? inDeal.price : (out.openPrice > 0 ? out.openPrice : out.price);
        const totalCommission = +(entryCommission + out.commission).toFixed(2);
        const netProfit = +(out.profit + totalCommission + out.swap + out.fee).toFixed(2);
        const tradeType = inDeal ? (inDeal.orderType === 'buy' ? 1 : 2) : (out.orderType === 'sell' ? 1 : 2);

        const ticketId = `MT5_0_${out.positionId || 0}_${out.dealId}`;
        const metadata = {
          deal: out.dealId,
          order: out.orderId,
          pos: out.positionId,
          src: 'MT5_CSV'
        };

        result.trades.push({
          ticketId,
          dealId: out.dealId,
          orderId: out.orderId,
          positionId: out.positionId,
          accountNumber: '0',
          symbol: out.symbol || (inDeal ? inDeal.symbol : 'UNKNOWN'),
          tradeType,
          volume: out.volume,
          openPrice,
          closePrice: out.price,
          openTime,
          closeTime: out.time,
          stopLoss: out.stopLoss || (inDeal ? inDeal.stopLoss : undefined),
          takeProfit: out.takeProfit || (inDeal ? inDeal.takeProfit : undefined),
          commission: totalCommission,
          swap: out.swap,
          netProfit,
          rawNotes: out.comment || '',
          formattedNotes: `<!--MT5_DEAL:${JSON.stringify(metadata)}-->\n${out.comment || ''}`.trim(),
          isDuplicate: false,
          selectedForImport: true
        });
      }

      // Add single row trades
      result.trades.push(...singleRowTrades);

      // Add unmatched in deals as active open positions
      inDeals.forEach((arr) => {
        for (const inDeal of arr) {
          if (!inDeal.wasMatched) {
            const tradeType = inDeal.orderType === 'sell' ? 2 : 1;
            const ticketId = `MT5_0_${inDeal.positionId || 0}_${inDeal.dealId}`;
            const metadata = { deal: inDeal.dealId, order: inDeal.orderId, pos: inDeal.positionId, status: 'OPEN' };

            result.trades.push({
              ticketId,
              dealId: inDeal.dealId,
              orderId: inDeal.orderId,
              positionId: inDeal.positionId,
              accountNumber: '0',
              symbol: inDeal.symbol,
              tradeType,
              volume: inDeal.volume,
              openPrice: inDeal.price,
              closePrice: undefined,
              openTime: inDeal.time,
              closeTime: undefined,
              stopLoss: inDeal.stopLoss,
              takeProfit: inDeal.takeProfit,
              commission: inDeal.commission,
              swap: inDeal.swap,
              netProfit: 0,
              rawNotes: inDeal.comment || '',
              formattedNotes: `<!--MT5_DEAL:${JSON.stringify(metadata)}-->\n${inDeal.comment || ''}`.trim(),
              isDuplicate: false,
              selectedForImport: true,
              isOpen: true
            });
          }
        }
      });

    } catch (e: any) {
      result.parseErrors.push(`Failed to parse MT5 CSV/TSV: ${e?.message || e}`);
    }

    return result;
  }

  /**
   * Parses historical OHLCV Candle Bar CSV exports from MT5 or generic trading platforms.
   * Handles:
   * 1. MT5 Bar format: `<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>`
   * 2. Standard CSV: `Date,Time,Open,High,Low,Close,Volume` or `Timestamp,Open,High,Low,Close,Volume`
   */
  public parseCandlesCsv(content: string, timezoneOffsetHours: number = 0): CandleBar[] {
    const rawLines = content.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (rawLines.length === 0) return [];

    const firstLine = rawLines[0];
    const sep = firstLine.includes('\t') ? '\t' : (firstLine.includes(';') ? ';' : ',');
    const hasHeader = /[a-zA-Z]/.test(firstLine);
    const startIdx = hasHeader ? 1 : 0;

    const parsedCandles: CandleBar[] = [];

    for (let i = startIdx; i < rawLines.length; i++) {
      const parts = rawLines[i].split(sep).map(p => p.trim().replace(/"/g, ''));
      if (parts.length < 5) continue;

      let time: number | null = null;
      let open: number = 0;
      let high: number = 0;
      let low: number = 0;
      let close: number = 0;
      let volume: number | undefined;

      // MT5 format: Date (2026.10.28), Time (12:00:00), Open, High, Low, Close, TickVol, Vol, Spread
      if (parts.length >= 6 && parts[0].includes('.') && parts[1].includes(':')) {
        const dateStr = parts[0].replace(/\./g, '-');
        const timeStr = parts[1];
        const dateObj = new Date(`${dateStr}T${timeStr}Z`);
        if (!isNaN(dateObj.getTime())) {
          time = Math.floor(dateObj.getTime() / 1000) - (timezoneOffsetHours * 3600);
        }
        open = parseFloat(parts[2]);
        high = parseFloat(parts[3]);
        low = parseFloat(parts[4]);
        close = parseFloat(parts[5]);
        volume = parts.length > 6 ? parseFloat(parts[6]) : undefined;
      } else if (parts[0].includes('T') || parts[0].includes('-')) {
        // ISO date in column 0
        const dateObj = new Date(parts[0]);
        if (!isNaN(dateObj.getTime())) {
          time = Math.floor(dateObj.getTime() / 1000) - (timezoneOffsetHours * 3600);
        }
        open = parseFloat(parts[1]);
        high = parseFloat(parts[2]);
        low = parseFloat(parts[3]);
        close = parseFloat(parts[4]);
        volume = parts.length > 5 ? parseFloat(parts[5]) : undefined;
      } else if (!isNaN(Number(parts[0])) && Number(parts[0]) > 1000000000) {
        // Unix timestamp (seconds or ms) in column 0
        let val = Number(parts[0]);
        if (val > 100000000000) val = Math.floor(val / 1000);
        time = val - (timezoneOffsetHours * 3600);
        open = parseFloat(parts[1]);
        high = parseFloat(parts[2]);
        low = parseFloat(parts[3]);
        close = parseFloat(parts[4]);
        volume = parts.length > 5 ? parseFloat(parts[5]) : undefined;
      }

      if (time !== null && !isNaN(open) && !isNaN(high) && !isNaN(low) && !isNaN(close)) {
        const candle: CandleBar = {
          time,
          open,
          high,
          low,
          close,
          volume: volume !== undefined && !isNaN(volume) ? volume : undefined
        };
        if (this.chartDataService.isValidCandle(candle)) {
          parsedCandles.push(candle);
        }
      }
    }

    return this.chartDataService.sanitizeCandles(parsedCandles);
  }

  /**
   * Identifies whether the file content represents an MT5 Closed Deals / Trade History report
   * rather than a Candlestick Bar file.
   */
  public isDealsFile(content: string): boolean {
    if (!content) return false;
    const snippet = content.slice(0, 4096).toLowerCase();
    const keywords = ['deal', 'direction', 'position', 'commission', 'profit', 'swap', 'balance', 'orders', 'closed deals'];
    let matches = 0;
    for (const kw of keywords) {
      if (snippet.includes(kw)) matches++;
    }
    return matches >= 2;
  }

  /**
   * Detects the financial symbol and timeframe from the filename and candle timestamp sequence.
   */
  public detectSymbolAndTimeframe(
    filename: string,
    parsedCandles: CandleBar[],
    fallbackSymbol: string,
    fallbackTf: TimeframeId
  ): { symbol: string; timeframe: TimeframeId; isDetected: boolean } {
    let symbol = fallbackSymbol;
    let timeframe = fallbackTf;
    let isDetected = false;

    const upperName = (filename || '').toUpperCase();

    // 1. Detect Symbol from filename
    const knownSymbols = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'BTCUSD', 'ETHUSD', 'US30', 'NAS100', 'SPX500', 'GER40', 'UK100'];
    for (const s of knownSymbols) {
      if (upperName.includes(s)) {
        symbol = s;
        isDetected = true;
        break;
      }
    }

    // 2. Detect Timeframe from filename
    if (upperName.includes('_M1.') || upperName.includes('M1.') || upperName.includes('_1M.')) {
      timeframe = '1m';
      isDetected = true;
    } else if (upperName.includes('_M5.') || upperName.includes('M5.') || upperName.includes('_5M.')) {
      timeframe = '5m';
      isDetected = true;
    } else if (upperName.includes('_M15.') || upperName.includes('M15.') || upperName.includes('_15M.')) {
      timeframe = '15m';
      isDetected = true;
    } else if (upperName.includes('_M30.') || upperName.includes('M30.') || upperName.includes('_30M.')) {
      timeframe = '30m';
      isDetected = true;
    } else if (upperName.includes('_H1.') || upperName.includes('H1.') || upperName.includes('_1H.')) {
      timeframe = '1h';
      isDetected = true;
    } else if (upperName.includes('_H4.') || upperName.includes('H4.') || upperName.includes('_4H.')) {
      timeframe = '4h';
      isDetected = true;
    } else if (upperName.includes('_D1.') || upperName.includes('D1.') || upperName.includes('_1D.') || upperName.includes('DAILY')) {
      timeframe = '1d';
      isDetected = true;
    } else if (upperName.includes('_W1.') || upperName.includes('W1.') || upperName.includes('_1W.') || upperName.includes('WEEKLY')) {
      timeframe = '1w';
      isDetected = true;
    } else if (upperName.includes('_MN1.') || upperName.includes('MN.') || upperName.includes('_1MN.') || upperName.includes('MONTHLY')) {
      timeframe = '1M';
      isDetected = true;
    } else if (parsedCandles && parsedCandles.length >= 2) {
      // 3. Deduce timeframe from median timestamp delta between consecutive bars
      const deltas: number[] = [];
      const sampleSize = Math.min(parsedCandles.length - 1, 15);
      for (let i = 0; i < sampleSize; i++) {
        const diff = parsedCandles[i + 1].time - parsedCandles[i].time;
        if (diff > 0) deltas.push(diff);
      }
      if (deltas.length > 0) {
        deltas.sort((a, b) => a - b);
        const medianDelta = deltas[Math.floor(deltas.length / 2)];
        if (medianDelta <= 90) timeframe = '1m';
        else if (medianDelta <= 400) timeframe = '5m';
        else if (medianDelta <= 1200) timeframe = '15m';
        else if (medianDelta <= 2400) timeframe = '30m';
        else if (medianDelta <= 5400) timeframe = '1h';
        else if (medianDelta <= 21600) timeframe = '4h';
        else if (medianDelta <= 172800) timeframe = '1d';
        else if (medianDelta <= 1209600) timeframe = '1w';
        else timeframe = '1M';
        isDetected = true;
      }
    }

    return { symbol, timeframe, isDetected };
  }

  /**
   * Normalizes a single row of cells into a deal object.
   */
  private mapDealRow(cells: string[], headers: string[], tzOffsetHours: number): any | null {
    if (cells.length < 4) return null;

    // Check for balance operation
    const joined = cells.join(' ').toLowerCase();
    if (joined.includes('balance') || joined.includes('deposit') || joined.includes('withdrawal')) {
      const profitIdx = cells.length - 2 >= 0 ? cells.length - 2 : cells.length - 1;
      const profit = parseFloat(cells[profitIdx].replace(/,/g, '')) || 0;
      return {
        dealId: parseInt(cells[0]) || Date.now(),
        orderId: 0,
        positionId: 0,
        type: 'balance',
        time: this.normalizeDate(cells[0].includes(':') ? cells[0] : (cells[1] || ''), tzOffsetHours),
        profit
      };
    }

    // Typical MT5 order: Time(0), Deal(1), Symbol(2), Type(3), Direction(4), Volume(5), Price(6), Order(7), Commission(8), Fee(9), Swap(10), Profit(11)
    // Or HTML variant: Deal(0), Time(1), Order(2), Symbol(3), Type(4), Direction(5), Volume(6), Price(7), Commission(8)...
    let dealId = 0;
    let orderId = 0;
    let positionId = 0;
    let timeStr = '';
    let symbol = '';
    let orderType = '';
    let direction = '';
    let volume = 0;
    let price = 0;
    let commission = 0;
    let swap = 0;
    let fee = 0;
    let profit = 0;
    let comment = '';

    // Index-based detection
    const isFirstCellDate = cells[0].includes('.') || cells[0].includes('-') || cells[0].includes(':');
    if (isFirstCellDate) {
      timeStr = cells[0];
      dealId = parseInt(cells[1]) || 0;
      symbol = cells[2] || '';
      orderType = (cells[3] || '').toLowerCase();
      direction = (cells[4] || '').toLowerCase();
      volume = parseFloat(cells[5]) || 0;
      price = parseFloat(cells[6]) || 0;
      orderId = parseInt(cells[7]) || 0;
      positionId = orderId; // Usually same in MT5
      commission = parseFloat(cells[8]) || 0;
      fee = parseFloat(cells[9]) || 0;
      swap = parseFloat(cells[10]) || 0;
      profit = parseFloat(cells[11]) || 0;
      comment = cells[12] || '';
    } else {
      dealId = parseInt(cells[0]) || 0;
      timeStr = cells[1] || '';
      orderId = parseInt(cells[2]) || dealId;
      positionId = orderId;
      symbol = cells[3] || '';
      orderType = (cells[4] || '').toLowerCase();
      direction = (cells[5] || '').toLowerCase();
      volume = parseFloat(cells[6]) || 0;
      price = parseFloat(cells[7]) || 0;
      commission = parseFloat(cells[8]) || 0;
      swap = parseFloat(cells[9]) || 0;
      profit = parseFloat(cells[10]) || 0;
      comment = cells.length > 11 ? cells[11] : '';
    }

    if (!direction && (orderType === 'buy' || orderType === 'sell')) {
      direction = 'out'; // Assume closed deals
    }

    return {
      dealId,
      orderId,
      positionId,
      type: 'deal',
      time: this.normalizeDate(timeStr, tzOffsetHours),
      symbol: symbol.toUpperCase(),
      orderType,
      direction,
      volume,
      price,
      commission,
      swap,
      fee,
      profit,
      comment
    };
  }

  private normalizeDate(dateStr: string, tzOffsetHours: number): string {
    if (!dateStr) return new Date().toISOString();
    try {
      // Clean MT5 date format e.g. "2026.10.28 14:30:00" -> "2026-10-28T14:30:00Z"
      const cleaned = dateStr.trim().replace(/\./g, '-').replace(' ', 'T');
      const d = new Date(cleaned.endsWith('Z') ? cleaned : cleaned + 'Z');
      if (isNaN(d.getTime())) return new Date().toISOString();

      // Apply broker timezone offset back to UTC
      const utcMillis = d.getTime() - (tzOffsetHours * 3600 * 1000);
      return new Date(utcMillis).toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
}
