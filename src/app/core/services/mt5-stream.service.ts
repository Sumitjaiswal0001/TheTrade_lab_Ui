import { Injectable, NgZone } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { map } from 'rxjs/operators';
import { HubConnection, HubConnectionBuilder, LogLevel, HttpTransportType } from '@microsoft/signalr';
import { ConstantData } from '../../utils/constant-data';

export interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface LiveTick {
  symbol: string;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  bid: number;
  ask: number;
}

export interface TradeMarker {
  symbol: string;
  timestamp: number;
  dealType: 'BUY' | 'SELL';
  fillPrice: number;
  volume?: number;
  ticketId?: number;
  text?: string;
}

export interface AccountState {
  login: number;
  broker: string;
  server: string;
  balance: number;
  equity: number;
  margin: number;
  free_margin: number;
  floating_profit: number;
  margin_level?: number;
  currency: string;
  timestamp: string;
  open_positions?: any[];
}

export interface JournalUpdateEvent {
  tradingAccountId: number;
  login: number;
  newTradesCount: number;
  deals: any[];
  timestamp: string;
}

@Injectable({
  providedIn: 'root'
})
export class Mt5StreamService {
  private hubConnection: HubConnection | null = null;
  private currentSubscribedSymbol: string = 'XAUUSD';

  // BehaviorSubjects for components
  private accountStateSubject = new BehaviorSubject<AccountState | null>(null);
  public accountState$: Observable<AccountState | null> = this.accountStateSubject.asObservable();

  private liveTickSubject = new Subject<LiveTick>();
  public liveTick$: Observable<LiveTick> = this.liveTickSubject.asObservable();

  private tradeMarkerSubject = new Subject<TradeMarker>();
  public tradeMarker$: Observable<TradeMarker> = this.tradeMarkerSubject.asObservable();

  private journalUpdatedSubject = new Subject<JournalUpdateEvent>();
  public journalUpdated$: Observable<JournalUpdateEvent> = this.journalUpdatedSubject.asObservable();

  private connectionStateSubject = new BehaviorSubject<'connected' | 'connecting' | 'disconnected'>('disconnected');
  public connectionState$: Observable<'connected' | 'connecting' | 'disconnected'> = this.connectionStateSubject.asObservable();

  public get hubProxy(): HubConnection | null {
    return this.hubConnection;
  }

  private readonly baseUrl: string = ConstantData.getBaseUrl();
  private readonly apiUrl: string = ConstantData.getApiUrl();

  constructor(
    private http: HttpClient,
    private zone: NgZone
  ) {}

  /**
   * Fetch initial historical baseline OHLCV bars strictly sorted ascending
   */
  getHistoricalCandles(symbol: string = 'XAUUSD', timeframe: string = 'M15'): Observable<CandleBar[]> {
    const cleanSym = encodeURIComponent(symbol.trim().toUpperCase());
    const cleanTf = encodeURIComponent(timeframe.trim());
    return this.http.get<any>(`${this.apiUrl}market/candles?symbol=${cleanSym}&timeframe=${cleanTf}`).pipe(
      map(res => {
        let rawList: any[] = [];
        if (Array.isArray(res)) {
          rawList = res;
        } else if (res && Array.isArray(res.value)) {
          rawList = res.value;
        } else if (res && Array.isArray(res.Candles)) {
          rawList = res.Candles;
        } else if (res && res.Data && Array.isArray(res.Data.Candles)) {
          rawList = res.Data.Candles;
        }

        return rawList.map(c => ({
          time: Number(c.time || c.Time),
          open: Number(c.open || c.Open),
          high: Number(c.high || c.High),
          low: Number(c.low || c.Low),
          close: Number(c.close || c.Close),
          volume: Number(c.volume || c.Volume || 100)
        })).sort((a, b) => a.time - b.time);
      })
    );
  }

  /**
   * Establish real-time SignalR connection to TradingHub
   */
  async startConnection(symbol: string = 'XAUUSD'): Promise<void> {
    if (this.hubConnection && this.hubConnection.state === 'Connected') {
      await this.subscribeToSymbol(symbol);
      return;
    }

    this.currentSubscribedSymbol = symbol.trim().toUpperCase();
    this.connectionStateSubject.next('connecting');

    // Build URL pointing to SignalR hub endpoint
    const hubUrl = `${this.baseUrl}signalr`;

    try {
      this.hubConnection = new HubConnectionBuilder()
        .withUrl(hubUrl, {
          skipNegotiation: false,
          transport: HttpTransportType.WebSockets | HttpTransportType.LongPolling
        })
        .withAutomaticReconnect([0, 1000, 3000, 5000, 10000])
        .configureLogging(LogLevel.Warning)
        .build();

      this.registerHandlers();

      await this.hubConnection.start();
      this.zone.run(() => {
        this.connectionStateSubject.next('connected');
      });

      await this.subscribeToSymbol(this.currentSubscribedSymbol);
    } catch (err) {
      console.warn('[Mt5StreamService] SignalR connection fallback to companion polling:', err);
      this.zone.run(() => {
        this.connectionStateSubject.next('disconnected');
      });
      // Start silent fallback ticker loop if SignalR is unavailable
      this.startFallbackPolling(symbol);
    }
  }

  /**
   * Disconnect and clean up
   */
  async stopConnection(): Promise<void> {
    if (this.hubConnection) {
      try {
        await this.hubConnection.stop();
      } catch {}
      this.hubConnection = null;
    }
    this.connectionStateSubject.next('disconnected');
  }

  public cleanBrokerSuffix(symbol: string): string {
    if (!symbol) return 'XAUUSD';
    let s = symbol.trim().toUpperCase().replace('/', '');
    if (s.includes('.')) s = s.split('.')[0];
    if (s.includes('#')) s = s.split('#')[0];
    for (const suffix of ['_SB', '_RAW', 'RAW', '_ECN', 'ECN', '_PRO', 'PRO', '_M', 'M', '_R', 'R']) {
      if (s.endsWith(suffix) && s.length > suffix.length + 2) {
        s = s.substring(0, s.length - suffix.length);
        break;
      }
    }
    return s;
  }

  /**
   * Client group subscription
   */
  async subscribeToSymbol(symbol: string): Promise<void> {
    this.currentSubscribedSymbol = this.cleanBrokerSuffix(symbol);
    if (this.hubConnection && this.hubConnection.state === 'Connected') {
      try {
        await this.hubConnection.invoke('SubscribeToSymbol', this.currentSubscribedSymbol);
      } catch (e) {
        console.warn('[Mt5StreamService] SubscribeToSymbol invoke error:', e);
      }
    }
  }

  async unsubscribeFromSymbol(symbol: string): Promise<void> {
    const clean = this.cleanBrokerSuffix(symbol);
    if (this.hubConnection && this.hubConnection.state === 'Connected') {
      try {
        await this.hubConnection.invoke('UnsubscribeFromSymbol', clean);
      } catch {}
    }
  }

  private registerHandlers(): void {
    if (!this.hubConnection) return;

    // 1. Live forming tick & price lines
    this.hubConnection.on('ReceiveLiveTick', (tick: LiveTick) => {
      console.log('[LiveTick Received]', tick);
      this.zone.run(() => {
        this.liveTickSubject.next(tick);
      });
    });

    // 2. Deal execution markers (entry/exit arrows)
    this.hubConnection.on('ReceiveTradeMarker', (marker: TradeMarker) => {
      this.zone.run(() => {
        this.tradeMarkerSubject.next(marker);
      });
    });

    // 3. Sub-second account state & floating HUD
    this.hubConnection.on('broadcastAccountState', (state: AccountState) => {
      this.zone.run(() => {
        this.accountStateSubject.next(state);
      });
    });

    // 4. Closed trade journal updates
    this.hubConnection.on('notifyJournalUpdated', (event: JournalUpdateEvent) => {
      this.zone.run(() => {
        this.journalUpdatedSubject.next(event);
      });
    });

    this.hubConnection.onreconnecting(() => {
      this.zone.run(() => {
        this.connectionStateSubject.next('connecting');
      });
    });

    this.hubConnection.onreconnected(() => {
      this.zone.run(() => {
        this.connectionStateSubject.next('connected');
        this.subscribeToSymbol(this.currentSubscribedSymbol);
      });
    });

    this.hubConnection.onclose(() => {
      this.zone.run(() => {
        this.connectionStateSubject.next('disconnected');
      });
    });
  }

  /**
   * Fallback ticker: polls companion if SignalR connection is pending
   */
  private fallbackInterval: any = null;
  private startFallbackPolling(symbol: string): void {
    if (this.fallbackInterval) clearInterval(this.fallbackInterval);
    this.fallbackInterval = setInterval(() => {
      if (this.connectionStateSubject.value === 'connected') {
        clearInterval(this.fallbackInterval);
        return;
      }
      this.http.get<any>(`http://127.0.0.1:8001/health`).subscribe({
        next: (diag: any) => {
          if (diag && diag.ticks_file_price) {
            const price = parseFloat(diag.ticks_file_price);
            const now = Math.floor(Date.now() / 1000);
            this.zone.run(() => {
              this.liveTickSubject.next({
                symbol: symbol,
                time: now,
                open: price,
                high: price + 0.15,
                low: price - 0.15,
                close: price,
                volume: 1,
                bid: price,
                ask: price + 0.20
              });
              this.connectionStateSubject.next('connected');
            });
          }
        },
        error: () => {}
      });
    }, 1000);
  }
}
