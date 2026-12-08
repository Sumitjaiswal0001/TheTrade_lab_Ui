import { Injectable, OnDestroy, Optional } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, Observable, Subscription } from 'rxjs';
import { MarketStreamService } from './market-stream.service';
import { SmcDetectorService, SmcLevel } from './smc-detector.service';
import { ToastrService } from 'ngx-toastr';
import { LocalService } from '../../../utils/local.service';
import { ConstantData } from '../../../utils/constant-data';

export type AlertType = 'PRICE' | 'PERCENTAGE' | 'INDICATOR' | 'SMC' | 'STRATEGY';

export type AlertCondition =
  // Price conditions
  | 'CROSSING'
  | 'CROSSING_ABOVE'
  | 'CROSSING_BELOW'
  | 'GREATER_THAN'
  | 'LESS_THAN'
  | 'PRICE_LEVEL'
  // Percentage conditions
  | 'PCT_CHANGE_UP'
  | 'PCT_CHANGE_DOWN'
  // Indicator conditions
  | 'RSI_ABOVE'
  | 'RSI_BELOW'
  | 'MACD_BULLISH_CROSS'
  | 'MACD_BEARISH_CROSS'
  | 'EMA_CROSS_ABOVE'
  | 'EMA_CROSS_BELOW'
  | 'BB_UPPER_BREAK'
  | 'BB_LOWER_BREAK'
  // SMC conditions
  | 'BOS'
  | 'CHOCH'
  | 'LIQUIDITY_SWEEP'
  | 'FVG_FORMATION'
  | 'ORDER_BLOCK'
  | 'SR_BREAKOUT'
  // Strategy conditions
  | 'STRATEGY_CONDITIONS_MET'
  | 'SETUP_DETECTED';

export type AlertStatus = 'ACTIVE' | 'TRIGGERED' | 'EXPIRED' | 'DISABLED';

export interface TradingAlert {
  id: string;
  name?: string;
  symbol: string;
  timeframe: string;
  alertType: AlertType;
  condition: AlertCondition;
  targetValue: number;
  secondaryValue?: number;
  basePrice?: number; // Base price for percentage calculation
  indicatorParam?: number; // e.g. RSI period (14), EMA period (20)
  note?: string;
  isRecurring: boolean; // Once (false) vs Every Time (true)
  frequency?: string;
  armed?: boolean; // Hysteresis state for Every Time alerts
  evaluationMode: 'INTRABAR' | 'ON_CLOSE';
  status: AlertStatus;
  createdAt: string;
  expiresAt?: string | null;
  expirationOption?: 'never' | '1h' | '1d' | '1w' | 'custom';
  triggeredAt?: string;
  triggerPrice?: number;
  triggerEvidence?: string;
  soundEnabled: boolean;
  browserNotification: boolean;
  inAppNotification?: boolean;
  dataSource?: string;
  isReplay?: boolean;
}

export interface AlertTriggerEvent {
  id?: string;
  alert: TradingAlert;
  triggeredAt: number;
  triggerPrice: number;
  evidence: string;
  unread?: boolean;
  symbol?: string;
  message?: string;
}

@Injectable({
  providedIn: 'root'
})
export class TradingAlertService implements OnDestroy {
  private readonly STORAGE_PREFIX = 'mytradelab_alerts_v2:';
  private readonly HISTORY_PREFIX = 'mytradelab_alert_history_v2:';

  private alertsSubject = new BehaviorSubject<TradingAlert[]>([]);
  public alerts$: Observable<TradingAlert[]> = this.alertsSubject.asObservable();

  private historySubject = new BehaviorSubject<AlertTriggerEvent[]>([]);
  public history$: Observable<AlertTriggerEvent[]> = this.historySubject.asObservable();

  private unreadCountSubject = new BehaviorSubject<number>(0);
  public unreadCount$: Observable<number> = this.unreadCountSubject.asObservable();

  private streamSub?: Subscription;
  private lastPrices: { [symbol: string]: number } = {};
  private recentlyTriggeredIds: Set<string> = new Set<string>();
  private notificationPermissionRequested: boolean = false;

  constructor(
    private marketStream: MarketStreamService,
    private smcDetector: SmcDetectorService,
    private toastr: ToastrService,
    @Optional() private http?: HttpClient,
    @Optional() private localService?: LocalService
  ) {
    this.loadAlertsFromStorage();
    this.loadHistoryFromStorage();
    this.syncAlertsFromBackend();
    this.startLiveAlertEvaluation();
  }

  ngOnDestroy(): void {
    if (this.streamSub) {
      this.streamSub.unsubscribe();
    }
  }

  // =========================================================================
  // USER RESOLUTION & STORAGE PARTITIONING
  // =========================================================================
  private getAuthenticatedUserId(): string {
    try {
      if (this.localService) {
        const raw = this.localService.getData(this.localService.employeeDetail);
        if (raw) {
          const user = JSON.parse(raw);
          if (user && user.StaffLoginId) {
            return String(user.StaffLoginId);
          }
        }
      }
    } catch {}
    return 'anonymous';
  }

  private getStorageKey(): string {
    return `${this.STORAGE_PREFIX}${this.getAuthenticatedUserId()}`;
  }

  private getHistoryKey(): string {
    return `${this.HISTORY_PREFIX}${this.getAuthenticatedUserId()}`;
  }

  private getAuthHeaders(): HttpHeaders {
    let headersObj: { [key: string]: string } = {
      'AppKey': ConstantData.getAdminKey()
    };
    try {
      const token = this.localService?.getAuthToken();
      if (token) {
        headersObj['Authorization'] = 'Bearer ' + token;
      }
    } catch {}
    return new HttpHeaders(headersObj);
  }

  // =========================================================================
  // STORAGE & BACKEND PERSISTENCE
  // =========================================================================
  private loadAlertsFromStorage(): void {
    try {
      const key = this.getStorageKey();
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.alertsSubject.next(parsed);
          return;
        }
      }

      // Check legacy v1 key migration
      const legacyRaw = localStorage.getItem('ftm_trading_alerts_v1');
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (Array.isArray(legacyParsed) && legacyParsed.length > 0) {
          this.alertsSubject.next(legacyParsed);
          this.saveAlertsToStorage(legacyParsed);
          return;
        }
      }
    } catch (e) {}

    // Initial clean starter alert for Gold
    const defaultAlerts: TradingAlert[] = [
      {
        id: 'alert_xau_reversal',
        name: 'Gold Critical Breakout',
        symbol: 'OANDA:XAUUSD',
        timeframe: '15',
        alertType: 'PRICE',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        note: 'Breakout above key psychological resistance',
        isRecurring: false,
        armed: true,
        evaluationMode: 'INTRABAR',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        soundEnabled: true,
        browserNotification: true,
        inAppNotification: true,
        dataSource: 'OANDA / MT5 Stream'
      }
    ];

    this.alertsSubject.next(defaultAlerts);
    this.saveAlertsToStorage(defaultAlerts);
  }

  private saveAlertsToStorage(alerts: TradingAlert[]): void {
    try {
      localStorage.setItem(this.getStorageKey(), JSON.stringify(alerts || []));
    } catch (e) {}
  }

  private loadHistoryFromStorage(): void {
    try {
      const raw = localStorage.getItem(this.getHistoryKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.historySubject.next(parsed);
          this.unreadCountSubject.next(parsed.filter((h: any) => h.unread).length);
        }
      }
    } catch (e) {}
  }

  private saveHistoryToStorage(history: AlertTriggerEvent[]): void {
    try {
      localStorage.setItem(this.getHistoryKey(), JSON.stringify(history || []));
    } catch (e) {}
  }

  /**
   * Synchronize alert state with backend SQL Server endpoints
   */
  public syncAlertsFromBackend(): void {
    if (!this.http) return;
    const url = ConstantData.getApiUrl() + 'alerts';
    this.http.get<any>(url, { headers: this.getAuthHeaders() }).subscribe({
      next: res => {
        if (res && res.Success && Array.isArray(res.Alerts) && res.Alerts.length > 0) {
          const mapped: TradingAlert[] = res.Alerts.map((a: any) => ({
            id: a.id,
            name: a.name || a.note || `${a.symbol} ${a.condition}`,
            symbol: a.symbol,
            timeframe: a.timeframe || '15',
            alertType: (a.alertType || 'PRICE') as AlertType,
            condition: (a.condition || 'CROSSING_ABOVE') as AlertCondition,
            targetValue: Number(a.targetValue),
            secondaryValue: a.secondaryValue ? Number(a.secondaryValue) : undefined,
            indicatorParam: a.indicatorParam ? Number(a.indicatorParam) : undefined,
            note: a.note || '',
            isRecurring: Boolean(a.isRecurring),
            armed: true,
            evaluationMode: a.evaluationMode || 'INTRABAR',
            status: a.status || 'ACTIVE',
            createdAt: a.createdAt || new Date().toISOString(),
            triggeredAt: a.triggeredAt,
            triggerPrice: a.triggerPrice ? Number(a.triggerPrice) : undefined,
            triggerEvidence: a.triggerEvidence,
            soundEnabled: Boolean(a.soundEnabled),
            browserNotification: Boolean(a.browserNotification),
            inAppNotification: true,
            dataSource: a.dataSource || 'Live Market Feed'
          }));
          this.alertsSubject.next(mapped);
          this.saveAlertsToStorage(mapped);
        }
      },
      error: () => {
        // Retain local-first store on network offline/unauthorized
      }
    });
  }

  // =========================================================================
  // CRUD OPERATIONS
  // =========================================================================
  public getAlerts(): TradingAlert[] {
    return this.alertsSubject.value;
  }

  public getAlertsForSymbol(symbol: string): TradingAlert[] {
    const cleanSym = (symbol || '').replace(/^(BINANCE:|OANDA:|FX:|CURRENCYCOM:)/i, '').replace(/[\/\.\-_]/g, '').toUpperCase();
    return this.alertsSubject.value.filter(a => {
      const aClean = a.symbol.replace(/^(BINANCE:|OANDA:|FX:|CURRENCYCOM:)/i, '').replace(/[\/\.\-_]/g, '').toUpperCase();
      return aClean === cleanSym;
    });
  }

  public createAlert(alertData: Partial<TradingAlert>): TradingAlert {
    const rawSymbol = alertData.symbol || 'OANDA:XAUUSD';
    const cleanSym = rawSymbol.replace(/^(BINANCE:|OANDA:|FX:|CURRENCYCOM:)/i, '').replace(/[\/\.\-_]/g, '').toUpperCase();
    
    // Determine expiration timestamp
    let expiresAt: string | null = null;
    const option = alertData.expirationOption || 'never';
    const now = Date.now();
    if (option === '1h') expiresAt = new Date(now + 3600000).toISOString();
    else if (option === '1d') expiresAt = new Date(now + 86400000).toISOString();
    else if (option === '1w') expiresAt = new Date(now + 604800000).toISOString();
    else if (option === 'custom' && alertData.expiresAt) expiresAt = alertData.expiresAt;

    const newAlert: TradingAlert = {
      id: alertData.id || ('alert_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5)),
      name: alertData.name || `${cleanSym} ${alertData.condition || 'Crossing'} ${alertData.targetValue ?? ''}`,
      symbol: rawSymbol,
      timeframe: alertData.timeframe || '15',
      alertType: alertData.alertType || 'PRICE',
      condition: alertData.condition || 'CROSSING_ABOVE',
      targetValue: Number(alertData.targetValue ?? 0),
      secondaryValue: alertData.secondaryValue ? Number(alertData.secondaryValue) : undefined,
      basePrice: alertData.basePrice ? Number(alertData.basePrice) : alertData.targetValue,
      indicatorParam: alertData.indicatorParam,
      note: alertData.note || '',
      isRecurring: Boolean(alertData.isRecurring),
      armed: true,
      evaluationMode: alertData.evaluationMode || 'INTRABAR',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      expiresAt: expiresAt,
      expirationOption: option,
      soundEnabled: alertData.soundEnabled ?? true,
      browserNotification: alertData.browserNotification ?? true,
      inAppNotification: alertData.inAppNotification ?? true,
      dataSource: alertData.dataSource || 'Live Market Feed',
      isReplay: Boolean(alertData.isReplay)
    };

    const current = [newAlert, ...this.alertsSubject.value];
    this.alertsSubject.next(current);
    this.saveAlertsToStorage(current);

    // Persist to backend SQL Server
    if (this.http) {
      const url = ConstantData.getApiUrl() + 'alerts';
      this.http.post(url, newAlert, { headers: this.getAuthHeaders() }).subscribe({ error: () => {} });
    }

    this.toastr.success(
      `Alert active on ${cleanSym} at $${newAlert.targetValue.toFixed(2)} (${newAlert.condition})`,
      'Alert Created'
    );
    return newAlert;
  }

  public updateAlert(id: string, updates: Partial<TradingAlert>): void {
    const current = this.alertsSubject.value.map(a => {
      if (a.id === id) {
        return { ...a, ...updates, armed: true };
      }
      return a;
    });
    this.alertsSubject.next(current);
    this.saveAlertsToStorage(current);

    const updated = current.find(a => a.id === id);
    if (updated && this.http) {
      const url = ConstantData.getApiUrl() + `alerts/${id}`;
      this.http.put(url, updated, { headers: this.getAuthHeaders() }).subscribe({ error: () => {} });
    }

    this.toastr.info('Alert parameters updated', 'Alert Updated');
  }

  public toggleAlert(id: string): void {
    const current = this.alertsSubject.value.map(a => {
      if (a.id === id) {
        const nextStatus: AlertStatus = a.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
        return { ...a, status: nextStatus, armed: true };
      }
      return a;
    });
    this.alertsSubject.next(current);
    this.saveAlertsToStorage(current);

    if (this.http) {
      const url = ConstantData.getApiUrl() + `alerts/${id}/toggle`;
      this.http.post(url, {}, { headers: this.getAuthHeaders() }).subscribe({ error: () => {} });
    }
  }

  public duplicateAlert(id: string): void {
    const target = this.alertsSubject.value.find(a => a.id === id);
    if (!target) return;
    const duplicated: TradingAlert = {
      ...target,
      id: 'alert_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      name: `${target.name || target.symbol} (Copy)`,
      status: 'ACTIVE',
      armed: true,
      createdAt: new Date().toISOString(),
      triggeredAt: undefined,
      triggerPrice: undefined,
      triggerEvidence: undefined
    };
    const current = [duplicated, ...this.alertsSubject.value];
    this.alertsSubject.next(current);
    this.saveAlertsToStorage(current);

    if (this.http) {
      const url = ConstantData.getApiUrl() + 'alerts';
      this.http.post(url, duplicated, { headers: this.getAuthHeaders() }).subscribe({ error: () => {} });
    }
    this.toastr.success('Alert duplicated successfully', 'Alerts');
  }

  public deleteAlert(id: string): void {
    const current = this.alertsSubject.value.filter(a => a.id !== id);
    this.alertsSubject.next(current);
    this.saveAlertsToStorage(current);

    if (this.http) {
      const url = ConstantData.getApiUrl() + `alerts/${id}`;
      this.http.delete(url, { headers: this.getAuthHeaders() }).subscribe({ error: () => {} });
    }
    this.toastr.warning('Alert removed from monitoring', 'Alert Deleted');
  }

  public clearHistory(): void {
    this.historySubject.next([]);
    this.unreadCountSubject.next(0);
    this.saveHistoryToStorage([]);

    if (this.http) {
      const url = ConstantData.getApiUrl() + 'alerts/history/clear';
      this.http.post(url, {}, { headers: this.getAuthHeaders() }).subscribe({ error: () => {} });
    }
    this.toastr.info('Alert trigger history cleared', 'History');
  }

  public markAllAsRead(): void {
    this.unreadCountSubject.next(0);
    const updated = this.historySubject.value.map(h => ({ ...h, unread: false }));
    this.historySubject.next(updated);
    this.saveHistoryToStorage(updated);
  }

  // =========================================================================
  // REAL-TIME ALERT EVALUATION ENGINE
  // =========================================================================
  private startLiveAlertEvaluation(): void {
    // 1. Intrabar Tick Evaluation
    this.streamSub = this.marketStream.lastTickDetail$.subscribe(tick => {
      if (!tick || !tick.price || tick.price <= 0) return;
      this.evaluateTick(tick.symbol, tick.price);
    });

    // 2. Candle Close Evaluation
    this.marketStream.candleStream$.subscribe(bar => {
      if (!bar || !bar.close) return;
      this.evaluateCandleClose(bar);
    });
  }

  /**
   * Evaluates live incoming market ticks with crossing hysteresis and duplicate suppression
   */
  public evaluateTick(rawSymbol: string, currentPrice: number, isReplayTick: boolean = false): void {
    const cleanSym = (rawSymbol || '').replace(/^(BINANCE:|OANDA:|FX:|CURRENCYCOM:)/i, '').replace(/[\/\.\-_]/g, '').toUpperCase();
    const prevPrice = this.lastPrices[cleanSym] ?? currentPrice;
    this.lastPrices[cleanSym] = currentPrice;

    // Suppress redundant evaluation if price hasn't shifted
    if (prevPrice === currentPrice && this.lastPrices[cleanSym] !== undefined) return;

    const nowEpoch = Date.now();
    const activeAlerts = this.alertsSubject.value.filter(a => {
      const aClean = a.symbol.replace(/^(BINANCE:|OANDA:|FX:|CURRENCYCOM:)/i, '').replace(/[\/\.\-_]/g, '').toUpperCase();
      const symbolMatch = aClean === cleanSym;
      const replayMatch = isReplayTick ? Boolean(a.isReplay) : !Boolean(a.isReplay);
      return symbolMatch && replayMatch && a.status === 'ACTIVE' && a.evaluationMode === 'INTRABAR';
    });

    for (const alert of activeAlerts) {
      // 1. Check expiration
      if (alert.expiresAt && nowEpoch > new Date(alert.expiresAt).getTime()) {
        this.expireAlert(alert);
        continue;
      }

      if (this.recentlyTriggeredIds.has(alert.id)) continue;

      let triggered = false;
      let evidence = '';
      const target = alert.targetValue;

      switch (alert.condition) {
        case 'CROSSING':
          if ((prevPrice <= target && currentPrice > target) || (prevPrice >= target && currentPrice < target)) {
            if (alert.armed !== false) {
              triggered = true;
              evidence = `Price crossed level ${target.toFixed(2)} (Previous: ${prevPrice.toFixed(2)}, Current: ${currentPrice.toFixed(2)})`;
            }
          }
          break;

        case 'CROSSING_ABOVE':
          if (prevPrice <= target && currentPrice > target) {
            if (alert.armed !== false) {
              triggered = true;
              evidence = `Price crossed above target ${target.toFixed(2)} (Previous: ${prevPrice.toFixed(2)}, Current: ${currentPrice.toFixed(2)})`;
            }
          } else if (currentPrice < target && alert.armed === false) {
            // Re-arm when price dips back below
            alert.armed = true;
          }
          break;

        case 'CROSSING_BELOW':
          if (prevPrice >= target && currentPrice < target) {
            if (alert.armed !== false) {
              triggered = true;
              evidence = `Price crossed below target ${target.toFixed(2)} (Previous: ${prevPrice.toFixed(2)}, Current: ${currentPrice.toFixed(2)})`;
            }
          } else if (currentPrice > target && alert.armed === false) {
            // Re-arm when price rallies back above
            alert.armed = true;
          }
          break;

        case 'GREATER_THAN':
          if (currentPrice > target) {
            if (alert.armed !== false) {
              triggered = true;
              evidence = `Price exceeds threshold ${target.toFixed(2)} (Current: ${currentPrice.toFixed(2)})`;
            }
          } else if (currentPrice <= target) {
            alert.armed = true;
          }
          break;

        case 'LESS_THAN':
          if (currentPrice < target) {
            if (alert.armed !== false) {
              triggered = true;
              evidence = `Price dropped below threshold ${target.toFixed(2)} (Current: ${currentPrice.toFixed(2)})`;
            }
          } else if (currentPrice >= target) {
            alert.armed = true;
          }
          break;

        case 'PRICE_LEVEL':
          const tolerance = target * 0.0003; // 0.03% exact touch tolerance
          if (Math.abs(currentPrice - target) <= tolerance) {
            if (alert.armed !== false) {
              triggered = true;
              evidence = `Price touched exact level ${target.toFixed(2)} (Current: ${currentPrice.toFixed(2)})`;
            }
          } else if (Math.abs(currentPrice - target) > tolerance * 2) {
            alert.armed = true;
          }
          break;

        case 'PCT_CHANGE_UP':
          if (alert.basePrice && alert.basePrice > 0) {
            const pctUp = ((currentPrice - alert.basePrice) / alert.basePrice) * 100;
            if (pctUp >= target) {
              if (alert.armed !== false) {
                triggered = true;
                evidence = `Price rose +${pctUp.toFixed(2)}% from base $${alert.basePrice.toFixed(2)} (Target: +${target}%)`;
              }
            } else if (pctUp < target * 0.8) {
              alert.armed = true;
            }
          }
          break;

        case 'PCT_CHANGE_DOWN':
          if (alert.basePrice && alert.basePrice > 0) {
            const pctDown = ((alert.basePrice - currentPrice) / alert.basePrice) * 100;
            if (pctDown >= target) {
              if (alert.armed !== false) {
                triggered = true;
                evidence = `Price dropped -${pctDown.toFixed(2)}% from base $${alert.basePrice.toFixed(2)} (Target: -${target}%)`;
              }
            } else if (pctDown < target * 0.8) {
              alert.armed = true;
            }
          }
          break;
      }

      if (triggered) {
        if (alert.isRecurring) {
          alert.armed = false; // Disarm until price re-crosses boundary
        }
        this.triggerAlert(alert, currentPrice, evidence);
      }
    }
  }

  /**
   * Candle close confirmed evaluations
   */
  private evaluateCandleClose(bar: any): void {
    const cleanSym = (this.marketStream['currentConfig']?.symbol || 'XAUUSD').replace(/^(BINANCE:|OANDA:|FX:|CURRENCYCOM:)/i, '').replace(/[\/\.\-_]/g, '').toUpperCase();
    const closePrice = bar.close;

    const activeAlerts = this.alertsSubject.value.filter(a => {
      const aClean = a.symbol.replace(/^(BINANCE:|OANDA:|FX:|CURRENCYCOM:)/i, '').replace(/[\/\.\-_]/g, '').toUpperCase();
      return aClean === cleanSym && a.status === 'ACTIVE' && a.evaluationMode === 'ON_CLOSE';
    });

    for (const alert of activeAlerts) {
      if (this.recentlyTriggeredIds.has(alert.id)) continue;

      let triggered = false;
      let evidence = '';

      if (alert.condition === 'CROSSING_ABOVE' && closePrice > alert.targetValue) {
        triggered = true;
        evidence = `Candle confirmed close above ${alert.targetValue.toFixed(2)} at $${closePrice.toFixed(2)}`;
      } else if (alert.condition === 'CROSSING_BELOW' && closePrice < alert.targetValue) {
        triggered = true;
        evidence = `Candle confirmed close below ${alert.targetValue.toFixed(2)} at $${closePrice.toFixed(2)}`;
      }

      if (triggered) {
        this.triggerAlert(alert, closePrice, evidence);
      }
    }
  }

  /**
   * Evaluates replay-specific bars strictly without looking ahead
   */
  public evaluateReplayPrice(symbol: string, currentPrice: number, prevPrice?: number): void {
    this.evaluateTick(symbol, currentPrice, true);
  }

  /**
   * Evaluates live prices for current symbol
   */
  public evaluatePrice(symbol: string, currentPrice: number, high?: number, low?: number): void {
    this.evaluateTick(symbol, currentPrice, false);
  }

  private expireAlert(alert: TradingAlert): void {
    const updated = this.alertsSubject.value.map(a => {
      if (a.id === alert.id) {
        return { ...a, status: 'EXPIRED' as AlertStatus };
      }
      return a;
    });
    this.alertsSubject.next(updated);
    this.saveAlertsToStorage(updated);
    this.toastr.warning(`Alert for ${alert.symbol} expired`, 'Alert Expired');
  }

  private triggerAlert(alert: TradingAlert, price: number, evidence: string): void {
    // 3-second debounce per alert ID to eliminate any potential tick flood
    this.recentlyTriggeredIds.add(alert.id);
    setTimeout(() => this.recentlyTriggeredIds.delete(alert.id), 3000);

    const nowIso = new Date().toISOString();
    const nextStatus: AlertStatus = alert.isRecurring ? 'ACTIVE' : 'TRIGGERED';

    const currentAlerts = this.alertsSubject.value.map(a => {
      if (a.id === alert.id) {
        return {
          ...a,
          status: nextStatus,
          triggeredAt: nowIso,
          triggerPrice: price,
          triggerEvidence: evidence
        };
      }
      return a;
    });
    this.alertsSubject.next(currentAlerts);
    this.saveAlertsToStorage(currentAlerts);

    // Record History Event
    const event: AlertTriggerEvent = {
      id: 'trig_' + Date.now(),
      alert: { ...alert, triggeredAt: nowIso, triggerPrice: price, triggerEvidence: evidence },
      triggeredAt: Date.now(),
      triggerPrice: price,
      evidence: evidence,
      unread: true
    };
    const currentHistory = [event, ...this.historySubject.value].slice(0, 100);
    this.historySubject.next(currentHistory);
    this.unreadCountSubject.next(this.unreadCountSubject.value + 1);
    this.saveHistoryToStorage(currentHistory);

    // Audio chime
    if (alert.soundEnabled) {
      this.playAlertChime();
    }

    // In-app toast notification
    if (alert.inAppNotification !== false) {
      this.toastr.info(
        `[${alert.symbol}] ${alert.condition}: Target ${alert.targetValue} hit at $${price.toFixed(2)}`,
        'ALERT TRIGGERED',
        { timeOut: 8000, progressBar: true, closeButton: true }
      );
    }

    // Browser HTML5 notification
    if (alert.browserNotification) {
      this.dispatchBrowserNotification(alert, price, evidence);
    }

    // Sync trigger state to backend SQL
    if (this.http) {
      const url = ConstantData.getApiUrl() + 'alerts/evaluate-price';
      this.http.post(url, {
        symbol: alert.symbol,
        currentPrice: price,
        previousPrice: price
      }, { headers: this.getAuthHeaders() }).subscribe({ error: () => {} });
    }
  }

  // =========================================================================
  // AUDIO & BROWSER NOTIFICATIONS
  // =========================================================================
  public playAlertChime(): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      // First tone: D5 (587.33 Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, ctx.currentTime);
      gain1.gain.setValueAtTime(0.15, ctx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(ctx.currentTime);
      osc1.stop(ctx.currentTime + 0.35);

      // Second tone: A5 (880 Hz) harmonic chime
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
      gain2.gain.setValueAtTime(0.20, ctx.currentTime + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(ctx.currentTime + 0.12);
      osc2.stop(ctx.currentTime + 0.55);
    } catch (e) {}
  }

  public requestBrowserNotificationPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) {
      this.toastr.warning('Browser notifications are not supported in this browser.', 'Alerts');
      return Promise.resolve('denied');
    }
    if (this.notificationPermissionRequested && Notification.permission !== 'default') {
      return Promise.resolve(Notification.permission);
    }
    this.notificationPermissionRequested = true;
    return Notification.requestPermission().then(permission => {
      if (permission === 'granted') {
        this.toastr.success('Browser notifications enabled for real-time market alerts', 'Notifications');
      } else {
        this.toastr.info('Browser notifications permission: ' + permission, 'Notifications');
      }
      return permission;
    });
  }

  private dispatchBrowserNotification(alert: TradingAlert, price: number, evidence: string): void {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      new Notification(`MyTradeLab Alert: ${alert.symbol}`, {
        body: `${alert.condition} threshold reached at $${price.toFixed(2)}.\n${evidence}`,
        icon: 'favicon.ico',
        tag: alert.id
      });
    } catch (e) {}
  }
}
