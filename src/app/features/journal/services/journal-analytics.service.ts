import { Injectable, Optional } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ConstantData } from '../../../utils/constant-data';
import { LocalService } from '../../../utils/local.service';

export interface ExcursionItem {
  tradeId: number;
  ticketId: string | number;
  symbol: string;
  tradeType: 'BUY' | 'SELL';
  volume: number;
  openPrice: number;
  closePrice: number;
  openTime?: string | Date;
  closeTime?: string | Date;
  OpenTime?: string | Date;
  CloseTime?: string | Date;
  netProfit: number;
  rMultiple: number;
  mfePips: number; // Maximum Favorable Excursion
  maePips: number; // Maximum Adverse Excursion
  sessionName: string;
  setupStrategy: string;
  emotionalState?: 'Calm' | 'FOMO' | 'Revenge' | 'Hesitant' | 'Confident';
  mistakeTag?: string;
  screenshotUrl?: string;
}

export interface HeatmapCell {
  rowKey: string;
  colKey: string;
  totalTrades: number;
  winRate: number;
  totalPnL: number;
  avgRMultiple: number;
  colorIntensity: string; // CSS rgba string
}

export interface ChecklistItem {
  id: string;
  label: string;
  category: 'Structure' | 'Risk' | 'Psychology';
  required: boolean;
  checked: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class JournalAnalyticsService {
  private apiUrl = ConstantData.getBaseUrl().replace(/\/+$/, '');

  private get headers(): HttpHeaders {
    let headerObj: { [key: string]: string } = {
      'AppKey': ConstantData.getAdminKey()
    };
    try {
      const token = this.localService?.getAuthToken();
      if (token) {
        headerObj['Authorization'] = `Bearer ${token}`;
      }
    } catch {
      // Safe fallback if local storage is unavailable
    }
    return new HttpHeaders(headerObj);
  }

  constructor(
    private http: HttpClient,
    private localService: LocalService
  ) {}

  public getExcursions(tradingAccountId: number): Observable<any> {
    return this.http.get(`${this.apiUrl}/api/Risk/ExcursionMetrics?tradingAccountId=${tradingAccountId}`, { headers: this.headers });
  }

  public getMonteCarloSimulation(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/api/Risk/MonteCarlo`, data, { headers: this.headers });
  }

  public getEconomicCalendar(): Observable<any> {
    return this.http.get(`${this.apiUrl}/api/Risk/EconomicCalendar`, { headers: this.headers });
  }

  public uploadScreenshot(tradeId: number, screenshotUrl: string): Observable<any> {
    const payload = {
      request: JSON.stringify({ TradeId: tradeId, ScreenshotUrl: screenshotUrl })
    };
    return this.http.post(`${this.apiUrl}/api/Trade/UploadScreenshot`, payload, { headers: this.headers });
  }

  public updateTradeTags(tradeId: number, mistakeTag?: string, notes?: string): Observable<any> {
    const payload = {
      request: JSON.stringify({ TradeId: tradeId, MistakeTag: mistakeTag, Notes: notes })
    };
    return this.http.post(`${this.apiUrl}/api/Trade/UpdateTags`, payload, { headers: this.headers });
  }

  /**
   * Generates a multi-variable Correlation Matrix
   * Rows: Emotional State / Mistake Tags
   * Columns: Trading Session (Asian, London, New York) / Asset
   */
  public generateHeatmapMatrix(
    trades: ExcursionItem[],
    rowDimension: 'emotion' | 'mistake',
    colDimension: 'session' | 'asset'
  ): { rowKeys: string[]; colKeys: string[]; matrix: HeatmapCell[][] } {
    const emotionKeys = ['Calm', 'Confident', 'FOMO', 'Revenge', 'Hesitant'];
    const mistakeKeys = ['None', 'Chased Entry', 'Moved Stop Loss', 'Cut Winner Early', 'Oversized'];
    const sessionKeys = ['Asian', 'London', 'New York'];
    const assetKeys = Array.from(new Set(trades.map(t => t.symbol))).slice(0, 5);

    const rowKeys = rowDimension === 'emotion' ? emotionKeys : mistakeKeys;
    const colKeys = colDimension === 'session' ? sessionKeys : (assetKeys.length > 0 ? assetKeys : ['XAUUSD', 'BTCUSD', 'EURUSD']);

    const matrix: HeatmapCell[][] = [];

    for (let r = 0; r < rowKeys.length; r++) {
      const rowArr: HeatmapCell[] = [];
      for (let c = 0; c < colKeys.length; c++) {
        const rowVal = rowKeys[r];
        const colVal = colKeys[c];

        // Filter trades matching cell
        const matching = trades.filter(t => {
          const rMatch = rowDimension === 'emotion'
            ? (t.emotionalState || 'Calm') === rowVal
            : (t.mistakeTag || 'None') === rowVal;

          const cMatch = colDimension === 'session'
            ? (t.sessionName || 'New York').toLowerCase().includes(colVal.toLowerCase())
            : t.symbol === colVal;

          return rMatch && cMatch;
        });

        const total = matching.length;
        const wins = matching.filter(m => m.netProfit > 0).length;
        const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
        const totalPnL = Math.round(matching.reduce((acc, curr) => acc + curr.netProfit, 0) * 100) / 100;
        const avgR = total > 0 ? +(matching.reduce((acc, curr) => acc + (curr.rMultiple || 0), 0) / total).toFixed(2) : 0;

        let color = 'rgba(30, 41, 59, 0.4)';
        if (total > 0) {
          if (totalPnL > 0) {
            const alpha = Math.min(0.85, 0.2 + (winRate / 100) * 0.65);
            color = `rgba(0, 214, 163, ${alpha})`;
          } else {
            const alpha = Math.min(0.85, 0.2 + (Math.abs(totalPnL) / 500) * 0.65);
            color = `rgba(255, 93, 115, ${alpha})`;
          }
        }

        rowArr.push({
          rowKey: rowVal,
          colKey: colVal,
          totalTrades: total,
          winRate,
          totalPnL,
          avgRMultiple: avgR,
          colorIntensity: color
        });
      }
      matrix.push(rowArr);
    }

    return { rowKeys, colKeys, matrix };
  }

  /**
   * Pre-Trade Discipline Checklist Blueprint
   */
  public getDefaultChecklist(): ChecklistItem[] {
    return [
      { id: 'c1', label: 'Higher Timeframe (H4/D1) Trend Alignment Confirmed', category: 'Structure', required: true, checked: false },
      { id: 'c2', label: 'Key Support / Resistance or Liquidity Sweep Identified', category: 'Structure', required: true, checked: false },
      { id: 'c3', label: 'Risk per Trade <= 1.0% of Total Account Equity', category: 'Risk', required: true, checked: false },
      { id: 'c4', label: 'Minimum Risk-to-Reward Ratio (R:R) >= 2.0 Established', category: 'Risk', required: true, checked: false },
      { id: 'c5', label: 'No High-Impact News (NFP, FOMC, CPI) in Next 30 Mins', category: 'Risk', required: true, checked: false },
      { id: 'c6', label: 'Emotional State: Calm & Objective (No FOMO or Revenge)', category: 'Psychology', required: true, checked: false },
      { id: 'c7', label: 'Hard Stop-Loss and Take-Profit Levels Defined Before Entry', category: 'Risk', required: true, checked: false }
    ];
  }
}
