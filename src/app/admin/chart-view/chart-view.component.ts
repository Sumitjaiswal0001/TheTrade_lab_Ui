import { Component, OnInit, AfterViewInit, OnDestroy, ElementRef, ViewChild, HostListener, ChangeDetectorRef, Optional } from '@angular/core';
import { createChart, IChartApi, ISeriesApi, IPriceLine, ColorType, LineStyle, CandlestickData, HistogramData, LineData } from 'lightweight-charts';
import { ChartDataService, CandleBar, TimeframeId } from '../../utils/chart-data.service';
import { DrawingEngineService, DrawingType, DrawingItem, CoordinateConverters } from './services/drawing-engine.service';
import { DrawingStorageService } from './services/drawing-storage.service';
import { ChartSettingsService, ChartSettingsModel } from './services/chart-settings.service';
import { IndicatorEngineService, IndicatorSeries } from './services/indicator-engine.service';
import { IndexedDbService } from '../../utils/indexed-db.service';
import { Mt5ParserService } from '../trade-journal/services/mt5-parser.service';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import { MarketStreamService, StreamProviderType, StreamConnectionStatus } from '../../features/charting/services/market-stream.service';
import { TradingViewDatafeedService } from '../../features/charting/services/tradingview-datafeed.service';
import { BarReplayService, ReplayState } from '../../features/charting/services/bar-replay.service';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { ConstantData } from '../../utils/constant-data';

export type ChartDataState =
  | 'INITIAL_LOADING'
  | 'LOADED_SUCCESS'
  | 'NO_DATA_AVAILABLE'
  | 'API_UNAVAILABLE_CACHE_AVAILABLE'
  | 'API_UNAVAILABLE_NO_CACHE'
  | 'MT5_IMPORTING'
  | 'MT5_IMPORT_SUCCESS'
  | 'MT5_IMPORT_FAILED'
  | 'INVALID_CANDLE_DATA'
  | 'STALE_HISTORICAL_DATA';

@Component({
  selector: 'app-chart-view',
  templateUrl: './chart-view.component.html',
  styleUrls: ['./chart-view.component.css']
})
export class ChartViewComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('chartContainer', { static: false }) chartContainerRef!: ElementRef<HTMLDivElement>;
  @ViewChild('drawingCanvas', { static: false }) drawingCanvasRef!: ElementRef<HTMLCanvasElement>;

  public chart: IChartApi | null = null;
  public candleSeries: ISeriesApi<'Candlestick'> | null = null;
  public lineSeries: ISeriesApi<'Line'> | null = null;
  public areaSeries: ISeriesApi<'Area'> | null = null;
  public volumeSeries: ISeriesApi<'Histogram'> | null = null;
  private indicatorLineSeries: ISeriesApi<'Line'>[] = [];

  public timeframes = ChartDataService.TIMEFRAMES;
  public selectedSymbol: string = 'XAUUSD';
  public selectedTimeframe: TimeframeId = '15m';
  public selectedTvSymbol: string = 'OANDA:XAUUSD';

  public quickSymbols = [
    { label: 'XAUT/USD (Delta Gold)', symbol: 'XAUTUSD', icon: 'bi-gem text-warning' },
    { label: 'XAU/USD (Gold Spot)', symbol: 'XAUUSD', icon: 'bi-gem text-info' },
    { label: 'BTC/USD (Delta)', symbol: 'BTCUSD', icon: 'bi-currency-bitcoin text-warning' },
    { label: 'ETH/USD (Delta)', symbol: 'ETHUSD', icon: 'bi-coin text-light' },
    { label: 'BTC/USDT (Binance)', symbol: 'BTCUSDT', icon: 'bi-currency-bitcoin text-success' },
    { label: 'ETH/USDT (Binance)', symbol: 'ETHUSDT', icon: 'bi-coin text-info' },
    { label: 'EUR/USD', symbol: 'EURUSD', icon: 'bi-currency-euro text-primary' },
    { label: 'GBP/USD', symbol: 'GBPUSD', icon: 'bi-currency-pound text-info' },
    { label: 'USD/JPY', symbol: 'USDJPY', icon: 'bi-currency-yen text-danger' },
    { label: 'US30', symbol: 'US30', icon: 'bi-graph-up text-success' },
    { label: 'NAS100', symbol: 'NAS100', icon: 'bi-cpu text-info' }
  ];

  // OHLCV & Data Pipeline State
  public currentOHLC: { open: number; high: number; low: number; close: number; volume: number; time: string } | null = null;
  public isLoading: boolean = false;
  public isRetrying: boolean = false;
  public isStaleData: boolean = false;
  public lastBarFreshness: string = '';
  public currentDataState: ChartDataState = 'INITIAL_LOADING';
  public apiStatusDetail: string = 'Market-data API is not configured.';
  public cacheStatusDetail: string = '';
  public dataSourceBadge: string = 'NO HISTORICAL DATA CONFIGURED';
  public isImportedData: boolean = false;
  private currentRequestId: number = 0;

  // Chart Settings & Indicators
  public chartSettings: ChartSettingsModel;
  public showSettingsPanel: boolean = false;
  public activeIndicators: IndicatorSeries[] = [];

  // Drawing Tools State
  public activeTool: DrawingType = 'cursor';
  public selectedItem: DrawingItem | null = null;
  public canUndo: boolean = false;
  public canRedo: boolean = false;
  public isHoveringDrawing: boolean = false;
  public isDraggingAnchor: boolean = false;
  private activeAnchorIndex: number | null = null;
  public isDraggingWholeDrawing: boolean = false;
  private dragStartMouse: { x: number; y: number } | null = null;
  private dragStartAnchors: { time: number; price: number }[] = [];

  // Context Menu & Fullscreen
  public isContextMenuOpen: boolean = false;
  public contextMenuPos = { x: 0, y: 0 };
  public contextMenuPrice: number = 0;
  public contextMenuFormattedPrice: string = '0.00';
  public isFullscreen: boolean = false;
  public isAutoScale: boolean = false;

  // Live Delta Exchange Positions, Active TP/SL Orders & Guardian
  public showPositionOverlay: boolean = true;
  public showDrawings: boolean = true;
  public isLiveDockOpen: boolean = false;
  public liveDeltaPositions: any[] = [];
  public liveDeltaOrders: any[] = [];
  public liveDeltaGuardian: any = null;
  public liveDeltaLoading: boolean = false;
  public aiGuardianAudit: any = null;
  public aiGuardianLoading: boolean = false;
  public aiTradePlan: any = null;
  public aiChartAnalystReport: any = null;
  public aiPlanLoading: boolean = false;
  public aiMonitorEnabled: boolean = false;
  public showAiPlanPanel: boolean = false;
  public showAiTargetLines: boolean = true;
  public showAiSmcOverlays: boolean = false;
  public aiLiveStatusText: string = '';
  public aiLiveState: 'HOLD' | 'TRAIL_SL' | 'PARTIAL_BOOK' | 'EXIT_NOW' = 'HOLD';
  public aiLiveActionLabel: string = 'HOLD';
  public isAiPanelCollapsed: boolean = false;
  public activeRangeKey: string = 'All';
  public currentClockText: string = '';
  private liveDeltaTimer: any = null;
  private liveCandlePollTimer: any = null;
  private clockTimer: any = null;
  private isLiveCandlePolling: boolean = false;
  private liveDeltaPriceLines = new Map<string, { entryLine: IPriceLine; liqLine?: IPriceLine }>();
  private liveOrderPriceLines = new Map<string, IPriceLine>();
  private aiTargetPriceLines: { sl?: IPriceLine; tp1?: IPriceLine; tp2?: IPriceLine; tp3?: IPriceLine; max?: IPriceLine } = {};
  private aiSmcPriceLines: IPriceLine[] = [];
  private aiMonitorAutoTriggered: boolean = false;
  private aiAlertedEvents = new Set<string>();
  private aiLastEvaluatedAtMs: number = 0;
  private aiLastBarTime: number = 0;

  // Market Stream & Replay State
  public liveStreamStatus: StreamConnectionStatus = 'DISCONNECTED';
  public isLiveFeedStale: boolean = false;
  public lastTickPrice: number | null = null;
  public currentStreamSymbol: string = 'XAUUSD';
  private baseCandles: CandleBar[] = [];
  private bufferedLiveTicks: CandleBar[] = [];
  private candleBaseDayVolume: number | null = null;
  public replayState: ReplayState = {
    mode: 'INACTIVE',
    currentIndex: 0,
    totalBars: 0,
    speedMultiplier: 1,
    canStepForward: false,
    canStepBackward: false
  };

  private resizeObserver: ResizeObserver | null = null;
  private animationFrameId: number | null = null;
  private streamSub: Subscription | null = null;
  private streamStatusSub: Subscription | null = null;
  private streamErrorSub: Subscription | null = null;
  private staleFeedSub: Subscription | null = null;
  private replaySub: Subscription | null = null;
  private replayStateSub: Subscription | null = null;

  private static readonly CHART_STATE_STORAGE_KEY = 'mytradelab_lightweight_chart_state_v1';

  constructor(
    public chartDataService: ChartDataService,
    public drawingEngine: DrawingEngineService,
    private drawingStorage: DrawingStorageService,
    public chartSettingsService: ChartSettingsService,
    public indicatorEngine: IndicatorEngineService,
    public indexedDb: IndexedDbService,
    public mt5Parser: Mt5ParserService,
    public marketStream: MarketStreamService,
    public datafeedService: TradingViewDatafeedService,
    public barReplay: BarReplayService,
    @Optional() public appService: AppService,
    private toastr: ToastrService,
    private cdr: ChangeDetectorRef,
    @Optional() private localService?: LocalService
  ) {
    this.chartSettings = this.chartSettingsService.loadSettings();
    const saved = this.loadSelectedChartState();
    this.selectedSymbol = saved.symbol;
    this.selectedTimeframe = saved.timeframe;
    this.selectedTvSymbol = this.mapSymbolToTvSymbol(saved.symbol);
    this.currentStreamSymbol = saved.symbol;
  }

  public get hasCandleData(): boolean {
    return this.baseCandles && this.baseCandles.length > 0;
  }

  ngOnInit(): void {
    try {
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.add('toggle-sidebar', 'sidebar-collapsed');
      }
    } catch (e) {}

    this.streamSub = this.marketStream.candleStream$.subscribe(bar => {
      this.onLiveCandleReceived(bar);
    });

    this.streamStatusSub = this.marketStream.connectionStatus$.subscribe(status => {
      this.liveStreamStatus = status;
      this.cdr.detectChanges();
    });

    this.streamErrorSub = this.marketStream.streamError$.subscribe(err => {
      if (err) {
        this.toastr.error(err, 'Market Stream Error');
        this.cdr.detectChanges();
      }
    });

    this.staleFeedSub = this.marketStream.isFeedStale$.subscribe(isStale => {
      this.isLiveFeedStale = isStale;
      if (isStale && this.liveStreamStatus === 'LIVE') {
        this.liveStreamStatus = 'STALE';
      }
      this.cdr.detectChanges();
    });

    this.replaySub = this.barReplay.visibleCandles$.subscribe(candles => {
      if (this.barReplay.isActive && candles.length > 0) {
        this.renderCandlesSlice(candles);
      }
    });

    this.replayStateSub = this.barReplay.replayState$.subscribe(state => {
      this.replayState = state;
      this.cdr.detectChanges();
    });

    // Fetch live Delta Exchange positions & poll every 12 seconds
    this.loadLiveDeltaPositions(true);
    this.liveDeltaTimer = setInterval(() => {
      this.loadLiveDeltaPositions(false);
    }, 12000);

    this.updateClockText();
    this.clockTimer = setInterval(() => {
      this.updateClockText();
    }, 1000);
  }

  ngAfterViewInit(): void {
    this.initChart();
    this.setupResizeObserver();
    this.loadSavedDrawings();
    setTimeout(() => {
      const loadPromise = this.loadMarketData(this.selectedSymbol, this.selectedTimeframe);
      if (loadPromise && typeof loadPromise.then === 'function') {
        void loadPromise.then(() => {
          this.updateLiveDeltaChartLines();
          this.startLiveCandlePolling();
          this.maybeAutoStartAiMonitor();
          this.cdr.detectChanges();
        });
      }
    }, 0);
  }

  ngOnDestroy(): void {
    this.streamSub?.unsubscribe();
    this.streamStatusSub?.unsubscribe();
    this.streamErrorSub?.unsubscribe();
    this.staleFeedSub?.unsubscribe();
    this.replaySub?.unsubscribe();
    this.replayStateSub?.unsubscribe();

    this.marketStream.disconnect();
    this.barReplay.exitReplay();

    if (this.liveDeltaTimer) {
      clearInterval(this.liveDeltaTimer);
      this.liveDeltaTimer = null;
    }
    if (this.liveCandlePollTimer) {
      clearInterval(this.liveCandlePollTimer);
      this.liveCandlePollTimer = null;
    }
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.chart) {
      try { this.chart.remove(); } catch (e) {}
      this.chart = null;
    }
    if (this.isFullscreen) {
      this.exitFullscreen(false);
    }
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('chart-fullscreen-active');
    }
  }

  // =========================================================================
  // STATE PERSISTENCE & SYMBOL/TIMEFRAME NAVIGATION
  // =========================================================================

  private loadSelectedChartState(): { symbol: string; timeframe: TimeframeId } {
    try {
      const raw = localStorage.getItem(ChartViewComponent.CHART_STATE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.symbol) {
          return {
            symbol: parsed.symbol,
            timeframe: parsed.timeframe || '15m'
          };
        }
      }
    } catch (e) {}
    return { symbol: 'XAUUSD', timeframe: '15m' };
  }

  private saveSelectedChartState(): void {
    try {
      localStorage.setItem(
        ChartViewComponent.CHART_STATE_STORAGE_KEY,
        JSON.stringify({ symbol: this.selectedSymbol, timeframe: this.selectedTimeframe })
      );
    } catch (e) {}
  }

  public mapSymbolToTvSymbol(symbol: string): string {
    const s = (symbol || '').toUpperCase().replace(/[\/\.\-_]/g, '');
    if (s.includes('XAU') || s.includes('GOLD')) return 'OANDA:XAUUSD';
    if (s.includes('EURUSD')) return 'FX:EURUSD';
    if (s.includes('GBPUSD')) return 'FX:GBPUSD';
    if (s.includes('USDJPY')) return 'FX:USDJPY';
    if (s.includes('US30')) return 'CURRENCYCOM:US30';
    if (s.includes('NAS') || s.includes('100')) return 'CURRENCYCOM:US100';
    if (s.includes('ETH')) return 'BINANCE:ETHUSDT';
    if (s.includes('BTC')) return 'BINANCE:BTCUSDT';
    return `BINANCE:${s}`;
  }

  public onSymbolChange(symbol: string): void {
    if (!symbol || symbol === this.selectedSymbol) return;
    this.saveDrawings();
    this.selectedSymbol = symbol;
    this.selectedTvSymbol = this.mapSymbolToTvSymbol(symbol);
    this.currentStreamSymbol = symbol;
    this.candleBaseDayVolume = null;
    this.aiAlertedEvents.clear();
    this.aiMonitorEnabled = false;
    this.showAiPlanPanel = false;
    this.aiTradePlan = null;
    this.updateAiTargetChartLines();
    this.saveSelectedChartState();
    this.loadSavedDrawings();

    if (this.marketStream.isConnected) {
      this.marketStream.changeSubscription(symbol, this.selectedTimeframe);
    }
    const p = this.loadMarketData(symbol, this.selectedTimeframe);
    if (p && typeof p.then === 'function') {
      void p.then(() => {
        this.updateLiveDeltaChartLines();
      });
    }
  }

  public onTimeframeChange(tf: TimeframeId): void {
    if (!tf || tf === this.selectedTimeframe) return;
    this.selectedTimeframe = tf;
    this.candleBaseDayVolume = null;
    this.aiAlertedEvents.clear();
    this.saveSelectedChartState();

    if (this.marketStream.isConnected) {
      this.marketStream.changeSubscription(this.selectedSymbol, tf);
    }
    const p = this.loadMarketData(this.selectedSymbol, tf);
    if (p && typeof p.then === 'function') {
      void p.then(() => {
        this.updateLiveDeltaChartLines();
        if (this.aiMonitorEnabled) {
          this.fetchLiveAiTradePlan(false);
        }
      });
    }
  }

  // =========================================================================
  // LIGHTWEIGHT CHARTS INITIALIZATION & DATA PIPELINE
  // =========================================================================

  private initChart(): void {
    if (!this.chartContainerRef) return;
    if (this.chart) {
      try { this.chart.remove(); } catch (e) {}
      this.chart = null;
    }
    const container = this.chartContainerRef.nativeElement;
    const theme = this.chartSettings.theme;
    const width = container.clientWidth > 0 ? container.clientWidth : 800;
    const height = container.clientHeight > 0 ? container.clientHeight : 560;

    this.chart = createChart(container, {
      width,
      height,
      layout: {
        background: { type: ColorType.Solid, color: theme.backgroundColor },
        textColor: theme.textColor
      },
      grid: {
        vertLines: { color: theme.gridVertColor },
        horzLines: { color: theme.gridHorzColor }
      },
      crosshair: { mode: 1 },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: { time: true, price: true },
        axisDoubleClickReset: { time: true, price: true }
      },
      rightPriceScale: {
        autoScale: this.isAutoScale,
        borderColor: theme.scalesBorderColor,
        scaleMargins: { top: 0.1, bottom: 0.2 }
      },
      timeScale: {
        borderColor: theme.scalesBorderColor,
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 8,
        minBarSpacing: 0.5,
        rightOffset: 5
      }
    });

    this.createMainSeries();

    this.volumeSeries = this.chart.addHistogramSeries({
      color: '#3B82F6',
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      visible: theme.volumeVisible ?? true
    });

    this.chart.priceScale('').applyOptions({
      scaleMargins: { top: 1 - (theme.volumeHeightPercent ?? 18) / 100, bottom: 0 }
    });

    this.chart.subscribeCrosshairMove(param => {
      if (param.time && param.seriesData) {
        const primarySeries = this.candleSeries || this.lineSeries || this.areaSeries;
        if (primarySeries) {
          const data = param.seriesData.get(primarySeries) as any;
          if (data) {
            const volData = this.volumeSeries ? (param.seriesData.get(this.volumeSeries) as any) : null;
            this.currentOHLC = {
              open: data.open || data.value || 0,
              high: data.high || data.value || 0,
              low: data.low || data.value || 0,
              close: data.close || data.value || 0,
              volume: volData ? volData.value : 0,
              time: new Date((param.time as number) * 1000).toUTCString()
            };
            this.cdr.detectChanges();
          }
        }
      }

      if (this.activeTool === 'cursor' && !this.isDraggingAnchor) {
        if (param.point) {
          const hit = this.drawingEngine.hitTest(param.point.x, param.point.y, this.getConverters());
          const wasHovering = this.isHoveringDrawing;
          this.isHoveringDrawing = !!hit.drawingId;
          this.drawingEngine.hoveredDrawingId = hit.drawingId;
          if (wasHovering !== this.isHoveringDrawing) {
            this.requestOverlayRepaint();
            this.cdr.detectChanges();
          }
        } else if (this.isHoveringDrawing) {
          this.isHoveringDrawing = false;
          this.drawingEngine.hoveredDrawingId = null;
          this.requestOverlayRepaint();
          this.cdr.detectChanges();
        }
      }
    });

    this.chart.subscribeClick(param => {
      if (this.isContextMenuOpen) {
        this.isContextMenuOpen = false;
      }
      if (this.activeTool === 'cursor') {
        if (param.point) {
          const hit = this.drawingEngine.hitTest(param.point.x, param.point.y, this.getConverters());
          if (hit.drawingId) {
            this.drawingEngine.selectedDrawingId = hit.drawingId;
            this.selectedItem = this.drawingEngine.drawings.find(d => d.id === hit.drawingId) || null;
          } else {
            this.selectedItem = null;
            this.drawingEngine.selectedDrawingId = null;
          }
        } else {
          this.selectedItem = null;
          this.drawingEngine.selectedDrawingId = null;
        }
        this.requestOverlayRepaint();
        this.cdr.detectChanges();
      }
    });

    this.chart.timeScale().subscribeVisibleTimeRangeChange(() => this.requestOverlayRepaint());
    this.chart.timeScale().subscribeVisibleLogicalRangeChange(() => this.requestOverlayRepaint());
  }

  private getLiveOverlayAutoscaleProvider() {
    return (original: () => any) => {
      const res = original();
      if (!res || !res.priceRange) {
        return res;
      }
      const levels: number[] = [];
      if (this.showPositionOverlay) {
        for (const p of this.matchingLiveDeltaPositions) {
          const entry = Number(p.EntryPrice);
          if (entry > 0) levels.push(entry);
        }
        for (const o of this.matchingLiveDeltaOrders) {
          const price = Number(o.Price);
          if (price > 0) levels.push(price);
        }
      }
      if (this.showAiTargetLines && this.aiTradePlan) {
        const sl = Number(this.aiTradePlan.SuggestedSl || 0);
        const tp1 = Number(this.aiTradePlan.SuggestedTp1 || 0);
        const tp2 = Number(this.aiTradePlan.SuggestedTp2 || 0);
        const tp3 = Number(this.aiTradePlan.SuggestedTp3 || 0);
        if (sl > 0) levels.push(sl);
        if (tp1 > 0) levels.push(tp1);
        if (tp2 > 0) levels.push(tp2);
        if (tp3 > 0) levels.push(tp3);
      }
      if (levels.length > 0) {
        let min = res.priceRange.minValue;
        let max = res.priceRange.maxValue;
        for (const lvl of levels) {
          if (lvl < min) min = lvl;
          if (lvl > max) max = lvl;
        }
        const pad = (max - min) * 0.04;
        res.priceRange.minValue = min - pad;
        res.priceRange.maxValue = max + pad;
      }
      return res;
    };
  }

  private createMainSeries(): void {
    if (!this.chart) return;
    const candles = this.chartSettings.candles;
    const autoscaleProvider = this.getLiveOverlayAutoscaleProvider();
    this.candleSeries = null;
    this.lineSeries = null;
    this.areaSeries = null;
    this.liveDeltaPriceLines.clear();
    this.liveOrderPriceLines.clear();
    this.aiTargetPriceLines = {};
    this.aiSmcPriceLines = [];

    switch (this.chartSettings.chartType) {
      case 'line':
        this.lineSeries = this.chart.addLineSeries({
          color: candles.bullishBody,
          lineWidth: 2,
          priceScaleId: 'right',
          autoscaleInfoProvider: autoscaleProvider
        });
        break;
      case 'area':
        this.areaSeries = this.chart.addAreaSeries({
          topColor: candles.bullishBody + '40',
          bottomColor: candles.bullishBody + '05',
          lineColor: candles.bullishBody,
          lineWidth: 2,
          priceScaleId: 'right',
          autoscaleInfoProvider: autoscaleProvider
        });
        break;
      case 'candlestick':
      default:
        this.candleSeries = this.chart.addCandlestickSeries({
          upColor: candles.bullishBody,
          downColor: candles.bearishBody,
          borderVisible: candles.borderVisible,
          borderUpColor: candles.bullishBorder,
          borderDownColor: candles.bearishBorder,
          wickUpColor: candles.bullishWick,
          wickDownColor: candles.bearishWick,
          autoscaleInfoProvider: autoscaleProvider
        });
        break;
    }
  }

  public async loadMarketData(targetSymbol?: string, targetTimeframe?: TimeframeId): Promise<void> {
    const symbol = targetSymbol || this.selectedSymbol;
    const timeframe = targetTimeframe || this.selectedTimeframe;
    const requestId = ++this.currentRequestId;

    this.isLoading = true;
    this.currentDataState = 'INITIAL_LOADING';
    this.cdr.markForCheck();

    try {
      // Tier 1: Configured Market-Data API
      const apiResult = await this.chartDataService.fetchFromApi(symbol, timeframe);
      if (requestId !== this.currentRequestId) return;

      if (apiResult.isConfigured && apiResult.success && apiResult.candles.length > 0) {
        this.selectedSymbol = symbol;
        this.selectedTimeframe = timeframe;
        this.baseCandles = apiResult.candles;
        this.isImportedData = false;
        const providerName = apiResult.meta?.symbol ? `Live Feed (${apiResult.meta.symbol})` : 'Live API';
        this.apiStatusDetail = `${providerName} connected (${apiResult.candles.length} bars)`;
        this.cacheStatusDetail = 'Live sync active';
        this.dataSourceBadge = apiResult.meta?.symbol
          ? `CONFIGURED API (LIVE: ${apiResult.meta.symbol} - ${apiResult.candles.length} BARS)`
          : `CONFIGURED API (${apiResult.candles.length} BARS)`;
        if (this.liveStreamStatus !== 'LIVE') {
          this.liveStreamStatus = 'LIVE';
        }

        const freshness = this.chartDataService.checkCandleFreshness(this.baseCandles);
        this.isStaleData = freshness.isStale;
        this.lastBarFreshness = freshness.lastBarUtcString || '';
        this.currentDataState = this.isStaleData ? 'STALE_HISTORICAL_DATA' : 'LOADED_SUCCESS';
        this.applyCandlesToSeries();
        return;
      }

      if (apiResult.isConfigured) {
        this.apiStatusDetail = apiResult.errorMessage || 'API call failed.';
        this.toastr.warning(this.apiStatusDetail, 'Market API Error');
      } else {
        this.apiStatusDetail = 'Market-data API is not configured.';
      }

      // Tier 2: IndexedDB Local Cache
      let cachedCandles: CandleBar[] = [];
      let cacheSourceDesc = '';
      try {
        const stored = await this.indexedDb.getCandles(symbol, timeframe);
        if (stored && stored.length > 0) {
          cachedCandles = stored;
          cacheSourceDesc = `MT5 HISTORICAL ARCHIVE (${stored.length} BARS)`;
        } else {
          const base1m = await this.indexedDb.getCandles(symbol, '1m');
          if (base1m && base1m.length > 0) {
            cachedCandles = this.chartDataService.aggregateCandles(base1m, timeframe);
            cacheSourceDesc = `MT5 AGGREGATED FROM 1M (${cachedCandles.length} BARS)`;
          }
        }
      } catch (cacheErr: any) {
        this.cacheStatusDetail = 'IndexedDB query error: ' + (cacheErr?.message || cacheErr);
      }

      if (requestId !== this.currentRequestId) return;

      if (cachedCandles.length > 0) {
        const sanitized = this.chartDataService.sanitizeCandles(cachedCandles);
        if (sanitized.length === 0) {
          this.selectedSymbol = symbol;
          this.selectedTimeframe = timeframe;
          this.baseCandles = [];
          this.isImportedData = false;
          this.currentDataState = 'INVALID_CANDLE_DATA';
          this.cacheStatusDetail = 'Cached candle records were corrupt or structurally invalid.';
          this.dataSourceBadge = 'INVALID CANDLE DATA DETECTED';
          this.applyCandlesToSeries();
          return;
        }

        this.selectedSymbol = symbol;
        this.selectedTimeframe = timeframe;
        this.baseCandles = sanitized;
        this.isImportedData = true;
        this.dataSourceBadge = cacheSourceDesc;
        this.cacheStatusDetail = `Local cache loaded: ${sanitized.length} bars`;

        const freshness = this.chartDataService.checkCandleFreshness(this.baseCandles);
        this.isStaleData = freshness.isStale;
        this.lastBarFreshness = freshness.lastBarUtcString || '';

        if (apiResult.isConfigured && !apiResult.success) {
          this.currentDataState = 'API_UNAVAILABLE_CACHE_AVAILABLE';
        } else if (this.isStaleData) {
          this.currentDataState = 'STALE_HISTORICAL_DATA';
        } else {
          this.currentDataState = 'LOADED_SUCCESS';
        }

        this.applyCandlesToSeries();
        return;
      }

      // Tier 3: No Data
      this.selectedSymbol = symbol;
      this.selectedTimeframe = timeframe;
      this.baseCandles = [];
      this.isImportedData = false;
      this.cacheStatusDetail = `No local historical bars found for ${symbol} (${timeframe}).`;
      this.dataSourceBadge = 'NO HISTORICAL DATA CONFIGURED';
      this.isStaleData = false;
      this.lastBarFreshness = '';
      this.currentDataState = (apiResult.isConfigured && !apiResult.success)
        ? 'API_UNAVAILABLE_NO_CACHE'
        : 'NO_DATA_AVAILABLE';
      this.applyCandlesToSeries();
    } catch (unexpectedErr: any) {
      if (requestId === this.currentRequestId) {
        this.currentDataState = 'NO_DATA_AVAILABLE';
        this.apiStatusDetail = 'Data pipeline error: ' + (unexpectedErr?.message || unexpectedErr);
        this.baseCandles = [];
        this.applyCandlesToSeries();
      }
    } finally {
      if (requestId === this.currentRequestId) {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    }
  }

  public loadSampleArchive(): void {
    const demoCandles = this.chartDataService.getBenchmark1mCandles(this.selectedSymbol, 360);
    this.baseCandles = demoCandles;
    this.isImportedData = false;
    this.isStaleData = false;
    this.dataSourceBadge = `SIMULATED DEMO BENCHMARK DATA (${demoCandles.length} BARS - OFFLINE)`;
    this.apiStatusDetail = 'Demo sandbox active (offline)';
    this.cacheStatusDetail = 'Generated from deterministic benchmark';
    this.currentDataState = 'LOADED_SUCCESS';
    this.applyCandlesToSeries();
    this.toastr.info('Loaded benchmark candle bars.', 'Sample Candles Loaded');
  }

  public async retryLoadMarketData(): Promise<void> {
    if (this.isRetrying || this.isLoading) return;
    this.isRetrying = true;
    try {
      await this.loadMarketData(this.selectedSymbol, this.selectedTimeframe);
    } finally {
      this.isRetrying = false;
    }
  }

  public onCandleFileSelected(event: any): void {
    if (!event.target.files || event.target.files.length === 0) return;
    const file = event.target.files[0];
    this.currentRequestId++;
    this.currentDataState = 'MT5_IMPORTING';
    this.isLoading = true;
    this.cdr.markForCheck();

    const reader = new FileReader();
    reader.onload = async (e: any) => {
      try {
        const text = e.target.result as string;
        if (this.mt5Parser.isDealsFile(text)) {
          this.currentDataState = 'MT5_IMPORT_FAILED';
          this.isLoading = false;
          this.toastr.error('The selected file contains trade deals/history, not candlestick bars.', 'Invalid Candle File');
          this.cdr.detectChanges();
          return;
        }

        const candles = this.mt5Parser.parseCandlesCsv(text);
        if (candles.length === 0) {
          this.currentDataState = 'MT5_IMPORT_FAILED';
          this.isLoading = false;
          this.toastr.error('No valid OHLC candle bars found in file.', 'Import Failed');
          this.cdr.detectChanges();
          return;
        }

        const detected = this.mt5Parser.detectSymbolAndTimeframe(file.name, candles, this.selectedSymbol, this.selectedTimeframe);
        const targetSymbol = detected.symbol;
        const targetTimeframe = detected.timeframe;

        await this.indexedDb.saveCandles(targetSymbol, targetTimeframe, candles, file.name);
        this.currentDataState = 'MT5_IMPORT_SUCCESS';
        this.isLoading = false;

        if (targetSymbol === this.selectedSymbol && targetTimeframe === this.selectedTimeframe) {
          this.toastr.success(`Imported ${candles.length} bars for ${targetSymbol} (${targetTimeframe}).`, 'Historical Data Loaded');
          await this.loadMarketData(targetSymbol, targetTimeframe);
        } else {
          this.toastr.info(`Imported ${candles.length} bars for ${targetSymbol} (${targetTimeframe}).`, 'Archive Saved');
          this.cdr.detectChanges();
        }
      } catch (err: any) {
        this.currentDataState = 'MT5_IMPORT_FAILED';
        this.isLoading = false;
        this.toastr.error('Failed to parse candle data: ' + (err?.message || err));
        this.cdr.detectChanges();
      } finally {
        if (event.target) event.target.value = '';
      }
    };

    reader.onerror = () => {
      this.currentDataState = 'MT5_IMPORT_FAILED';
      this.isLoading = false;
      this.toastr.error('Failed to read the selected file.', 'File Error');
      this.cdr.detectChanges();
    };

    reader.readAsText(file);
  }

  public applyCandlesToSeries(): void {
    if (!this.chart) return;

    if (!this.hasCandleData) {
      if (this.candleSeries) this.candleSeries.setData([]);
      if (this.lineSeries) this.lineSeries.setData([]);
      if (this.areaSeries) this.areaSeries.setData([]);
      if (this.volumeSeries) this.volumeSeries.setData([]);
      this.currentOHLC = null;
      this.clearIndicators();
      this.requestOverlayRepaint();
      return;
    }

    const aggregated = this.chartDataService.sanitizeCandles(
      this.isImportedData
        ? this.baseCandles
        : this.chartDataService.aggregateCandles(this.baseCandles, this.selectedTimeframe)
    );

    if (aggregated.length === 0) {
      if (this.candleSeries) this.candleSeries.setData([]);
      if (this.lineSeries) this.lineSeries.setData([]);
      if (this.areaSeries) this.areaSeries.setData([]);
      if (this.volumeSeries) this.volumeSeries.setData([]);
      this.currentOHLC = null;
      this.clearIndicators();
      this.requestOverlayRepaint();
      return;
    }

    this.renderCandlesSlice(aggregated);
    this.computeAndApplyIndicators(aggregated);
    this.fitChartPriceAndTime();
    this.updateLiveDeltaChartLines();
    this.requestOverlayRepaint();
  }

  private fitChartPriceAndTime(): void {
    if (!this.chart) return;
    try {
      this.chart.priceScale('right').applyOptions({ autoScale: true });
      this.chart.timeScale().fitContent();
      if (!this.isAutoScale) {
        requestAnimationFrame(() => {
          if (this.chart && !this.isAutoScale) {
            try { this.chart.priceScale('right').applyOptions({ autoScale: false }); } catch (e) {}
          }
          this.requestOverlayRepaint();
        });
      }
    } catch (e) {}
  }

  private renderCandlesSlice(candlesToRender: CandleBar[]): void {
    if (!this.chart || candlesToRender.length === 0) return;
    const theme = this.chartSettings.theme;

    if (this.candleSeries) {
      const candleData: CandlestickData[] = candlesToRender.map(c => ({
        time: c.time as any,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close
      }));
      this.candleSeries.setData(candleData);
    } else if (this.lineSeries) {
      this.lineSeries.setData(candlesToRender.map(c => ({ time: c.time as any, value: c.close })));
    } else if (this.areaSeries) {
      this.areaSeries.setData(candlesToRender.map(c => ({ time: c.time as any, value: c.close })));
    }

    if (this.volumeSeries) {
      const volumeData: HistogramData[] = candlesToRender.map(c => ({
        time: c.time as any,
        value: c.volume || 100,
        color: c.close >= c.open ? theme.volumeBullishColor : theme.volumeBearishColor
      }));
      this.volumeSeries.setData(volumeData);
    }

    const last = candlesToRender[candlesToRender.length - 1];
    this.currentOHLC = {
      open: last.open,
      high: last.high,
      low: last.low,
      close: last.close,
      volume: last.volume || 0,
      time: new Date(last.time * 1000).toUTCString()
    };
  }

  public clearIndicators(): void {
    if (!this.chart) return;
    for (const series of this.indicatorLineSeries) {
      try { this.chart.removeSeries(series); } catch (e) {}
    }
    this.indicatorLineSeries = [];
    this.activeIndicators = [];
  }

  private computeAndApplyIndicators(aggregated: CandleBar[]): void {
    if (!this.chart) return;
    for (const series of this.indicatorLineSeries) {
      try { this.chart.removeSeries(series); } catch (e) {}
    }
    this.indicatorLineSeries = [];

    this.activeIndicators = this.indicatorEngine.computeAll(aggregated, this.chartSettings.indicators);
    for (const ind of this.activeIndicators) {
      if (ind.data.length > 0) {
        const s = this.chart.addLineSeries({
          color: ind.color,
          lineWidth: ind.lineWidth as 1 | 2 | 3 | 4,
          priceScaleId: 'right',
          lastValueVisible: false,
          priceLineVisible: false
        });
        s.setData(ind.data.map(p => ({ time: p.time as any, value: p.value })));
        this.indicatorLineSeries.push(s);
      }
      if (ind.upperData && ind.upperData.length > 0) {
        const u = this.chart.addLineSeries({
          color: ind.upperColor || ind.color,
          lineWidth: 1,
          lineStyle: 2,
          priceScaleId: 'right',
          lastValueVisible: false,
          priceLineVisible: false
        });
        u.setData(ind.upperData.map(p => ({ time: p.time as any, value: p.value })));
        this.indicatorLineSeries.push(u);
      }
      if (ind.lowerData && ind.lowerData.length > 0) {
        const l = this.chart.addLineSeries({
          color: ind.lowerColor || ind.color,
          lineWidth: 1,
          lineStyle: 2,
          priceScaleId: 'right',
          lastValueVisible: false,
          priceLineVisible: false
        });
        l.setData(ind.lowerData.map(p => ({ time: p.time as any, value: p.value })));
        this.indicatorLineSeries.push(l);
      }
    }
  }

  public resetView(): void {
    if (this.chart) {
      this.fitChartPriceAndTime();
      this.requestOverlayRepaint();
    }
  }

  public toggleAutoScale(): void {
    this.isAutoScale = !this.isAutoScale;
    if (this.chart) {
      try {
        this.chart.priceScale('right').applyOptions({ autoScale: this.isAutoScale });
      } catch (e) {}
      this.requestOverlayRepaint();
    }
  }

  public onChartViewportInteract(): void {
    this.requestOverlayRepaint();
  }

  // =========================================================================
  // CHART SETTINGS & THEME
  // =========================================================================

  public toggleSettingsPanel(): void {
    this.showSettingsPanel = !this.showSettingsPanel;
  }

  public onSettingsChanged(settings: ChartSettingsModel): void {
    this.chartSettings = settings;
    this.rebuildChart();
  }

  private rebuildChart(): void {
    if (!this.chart || !this.chartContainerRef) return;
    const theme = this.chartSettings.theme;
    const candles = this.chartSettings.candles;

    this.chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: theme.backgroundColor },
        textColor: theme.textColor
      },
      grid: {
        vertLines: { color: theme.gridVertColor },
        horzLines: { color: theme.gridHorzColor }
      },
      rightPriceScale: {
        autoScale: this.isAutoScale,
        borderColor: theme.scalesBorderColor
      },
      timeScale: { borderColor: theme.scalesBorderColor }
    });

    const aggregated = this.isImportedData
      ? this.baseCandles
      : this.chartDataService.aggregateCandles(this.baseCandles, this.selectedTimeframe);

    if (this.candleSeries && this.chartSettings.chartType === 'candlestick') {
      this.candleSeries.applyOptions({
        upColor: candles.bullishBody,
        downColor: candles.bearishBody,
        borderVisible: candles.borderVisible,
        borderUpColor: candles.bullishBorder,
        borderDownColor: candles.bearishBorder,
        wickUpColor: candles.bullishWick,
        wickDownColor: candles.bearishWick
      });
      this.computeAndApplyIndicators(aggregated);
    } else if (this.lineSeries && this.chartSettings.chartType === 'line') {
      this.lineSeries.applyOptions({ color: candles.bullishBody });
      this.computeAndApplyIndicators(aggregated);
    } else if (this.areaSeries && this.chartSettings.chartType === 'area') {
      this.areaSeries.applyOptions({
        topColor: candles.bullishBody + '40',
        bottomColor: candles.bullishBody + '05',
        lineColor: candles.bullishBody
      });
      this.computeAndApplyIndicators(aggregated);
    } else {
      this.initChart();
      this.applyCandlesToSeries();
      // Chart type switch rebuilt the series, so re-attach any active AI overlays.
      this.updateAiTargetChartLines();
      this.updateAiSmcOverlays();
    }

    this.requestOverlayRepaint();
  }

  // =========================================================================
  // LIVE DELTA EXCHANGE POSITIONS & AI COPILOT
  // =========================================================================

  public normalizeChartSymbol(sym: string): string {
    let s = (sym || '').toUpperCase().trim();
    if (s.includes(':')) s = s.split(':')[1];
    s = s.replace(/[\/\.\-_]/g, '');
    s = s.replace(/PERP$|DELTA$/g, '');
    if (s === 'XAUTUSD' || s === 'XAUTUSDT' || s === 'GOLD') return 'XAUUSD';
    if (s.endsWith('USDT') && s.length > 4) return s.slice(0, -1);
    return s;
  }

  public matchesActiveChartSymbol(posSymbol: string): boolean {
    const cleanPos = this.normalizeChartSymbol(posSymbol);
    const cleanChart = this.normalizeChartSymbol(this.selectedSymbol);
    if (!cleanPos || !cleanChart) return false;
    return cleanPos === cleanChart || cleanChart.includes(cleanPos) || cleanPos.includes(cleanChart);
  }

  public get matchingLiveDeltaPositions(): any[] {
    return (this.liveDeltaPositions || []).filter(p => this.matchesActiveChartSymbol(p.ProductSymbol));
  }

  public get matchingLiveDeltaOrders(): any[] {
    return (this.liveDeltaOrders || []).filter(o => this.matchesActiveChartSymbol(o.ProductSymbol));
  }

  public getProjectedOrderPnl(order: any): number | null {
    if (!order || !order.Price) return null;
    const pos = this.matchingLiveDeltaPositions.find(p => p.TradingAccountId === order.TradingAccountId) || this.matchingLiveDeltaPositions[0];
    if (!pos || !pos.EntryPrice) return null;
    const markDiff = Number(pos.MarkPrice || 0) - Number(pos.EntryPrice);
    let impliedScale = 0;
    if (Math.abs(markDiff) >= 0.0001 && pos.UnrealizedPnl != null) {
      impliedScale = Math.abs(Number(pos.UnrealizedPnl) / markDiff);
    } else {
      const specs = DrawingEngineService.getInstrumentSpecs(pos.ProductSymbol || this.selectedSymbol);
      const unitContract = specs.contractSize > 0 ? specs.contractSize : 0.001;
      const fx = pos.Currency === 'INR' ? 85 : 1;
      impliedScale = Math.abs(Number(pos.AbsSize || order.Size || 0)) * unitContract * fx;
    }
    if (impliedScale <= 0) return null;
    const priceDiff = pos.Side === 'LONG'
      ? (Number(order.Price) - Number(pos.EntryPrice))
      : (Number(pos.EntryPrice) - Number(order.Price));
    return Math.round(priceDiff * impliedScale * 100) / 100;
  }

  public getOrderCurrencySymbol(order: any): string {
    const pos = this.matchingLiveDeltaPositions.find(p => p.TradingAccountId === order?.TradingAccountId) || this.matchingLiveDeltaPositions[0];
    return (pos?.Currency === 'INR') ? '₹' : '$';
  }

  private updateClockText(): void {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    const offsetMin = -now.getTimezoneOffset();
    const sign = offsetMin >= 0 ? '+' : '-';
    const absMin = Math.abs(offsetMin);
    const hrs = Math.floor(absMin / 60);
    const mins = absMin % 60;
    const tzStr = `UTC${sign}${hrs}${mins > 0 ? ':' + String(mins).padStart(2, '0') : ''}`;
    this.currentClockText = `${timeStr} ${tzStr}`;
  }

  public setVisibleRangeDays(days: number | 'ALL'): void {
    this.activeRangeKey = days === 'ALL' ? 'All' : (days === 1 ? '1D' : (days === 5 ? '5D' : (days === 30 ? '1M' : (days === 90 ? '3M' : '6M'))));
    if (!this.chart) return;
    if (days === 'ALL' || !this.baseCandles || this.baseCandles.length === 0) {
      this.chart.timeScale().fitContent();
      this.requestOverlayRepaint();
      return;
    }
    const lastTime = this.baseCandles[this.baseCandles.length - 1].time;
    const fromTime = lastTime - (days * 86400);
    try {
      this.chart.timeScale().setVisibleRange({ from: fromTime as any, to: lastTime as any });
      this.requestOverlayRepaint();
    } catch {
      this.chart.timeScale().fitContent();
    }
  }

  public toggleDrawingsVisibility(): void {
    this.showDrawings = !this.showDrawings;
    this.requestOverlayRepaint();
  }

  public getPositionPixelTop(price: number): number | null {
    const series = this.candleSeries || this.lineSeries || this.areaSeries;
    if (!series) return null;
    try {
      const y = (series as any).priceToCoordinate(price);
      return (typeof y === 'number' && !isNaN(y) && y > 0) ? Math.round(y - 12) : null;
    } catch {
      return null;
    }
  }

  public toggleOverlayLayer(layer: 'positions'): void {
    if (layer === 'positions') {
      this.showPositionOverlay = !this.showPositionOverlay;
      this.updateLiveDeltaChartLines();
      this.cdr.detectChanges();
    }
  }

  public loadLiveDeltaPositions(refreshIfStale: boolean = false): void {
    if (!this.appService || typeof this.appService.getLiveDeltaPositions !== 'function') return;
    if (this.liveDeltaLoading) return;
    if (!this.localService || typeof this.localService.encrypt !== 'function') return;

    this.liveDeltaLoading = true;
    const payload = {
      request: this.localService.encrypt(JSON.stringify({
        TradingAccountId: 0,
        RefreshIfStale: refreshIfStale
      })).toString()
    };

    this.appService.getLiveDeltaPositions(payload).subscribe({
      next: (res: any) => {
        this.liveDeltaLoading = false;
        if (res && res.Success) {
          this.liveDeltaPositions = Array.isArray(res.Positions) ? res.Positions : [];
          this.liveDeltaOrders = Array.isArray(res.ActiveOrders) ? res.ActiveOrders : [];
          this.liveDeltaGuardian = res.Guardian || null;
          this.updateLiveDeltaChartLines();
          this.maybeAutoStartAiMonitor();
          this.evaluateAiLiveMonitor();
          if (this.chart && this.isAutoScale) {
            try { this.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (e) {}
          }
          this.requestOverlayRepaint();
          this.cdr.detectChanges();
        }
      },
      error: () => {
        this.liveDeltaLoading = false;
      }
    });
  }

  public switchToDeltaPositionChart(posSymbol: string): void {
    const clean = (posSymbol || '').toUpperCase().trim() || this.normalizeChartSymbol(posSymbol);
    if (clean) {
      this.onSymbolChange(clean);
    }
  }

  private startLiveCandlePolling(): void {
    if (this.liveCandlePollTimer) {
      clearInterval(this.liveCandlePollTimer);
    }
    this.liveCandlePollTimer = setInterval(() => {
      void this.pollLatestLiveCandle();
    }, 4000);
  }

  private async pollLatestLiveCandle(): Promise<void> {
    if (this.isLiveCandlePolling || !this.chart || !this.hasCandleData || this.isImportedData || this.barReplay.isActive) {
      return;
    }
    this.isLiveCandlePolling = true;
    try {
      const url = `${ConstantData.getApiUrl()}market/candles?symbol=${encodeURIComponent(this.selectedSymbol)}&timeframe=${encodeURIComponent(this.selectedTimeframe)}&limit=3`;
      const resp = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' } });
      if (!resp.ok) return;
      const bars = await resp.json();
      if (Array.isArray(bars) && bars.length > 0) {
        const sanitized = this.chartDataService.sanitizeCandles(bars);
        for (const bar of sanitized) {
          this.onLiveCandleReceived(bar);
        }
        if (sanitized.length > 0) {
          const latest = sanitized[sanitized.length - 1];
          this.currentOHLC = {
            open: latest.open,
            high: latest.high,
            low: latest.low,
            close: latest.close,
            volume: latest.volume || 0,
            time: new Date(latest.time * 1000).toUTCString()
          };
          this.liveStreamStatus = 'LIVE';
          this.cdr.detectChanges();
        }
      }
    } catch {
      // Silent on transient poll errors
    } finally {
      this.isLiveCandlePolling = false;
    }
  }

  public runAiPositionGuardian(productSymbol?: string): void {
    if (!this.appService || typeof this.appService.askLivePositionGuardian !== 'function' || this.aiGuardianLoading) return;
    this.aiGuardianLoading = true;
    this.isLiveDockOpen = true;

    this.appService.askLivePositionGuardian(undefined, productSymbol).subscribe({
      next: (res: any) => {
        this.aiGuardianLoading = false;
        if (res && res.Success && res.Data) {
          this.aiGuardianAudit = res.Data;
        } else {
          this.toastr.warning(res?.Message || 'AI Guardian returned no data.');
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.aiGuardianLoading = false;
        this.toastr.error(err?.error?.Message || 'Could not reach AI Live Guardian.');
        this.cdr.detectChanges();
      }
    });
  }

  // =========================================================================
  // AI LIVE TRADE MONITOR & SUGGESTED SL / TP1 / TP2 ENGINE
  // =========================================================================

  private maybeAutoStartAiMonitor(): void {
    // Explicit user-driven analysis: waits for user to click "Analyze Chart"
  }

  public analyzeLiveChartNow(): void {
    this.aiMonitorEnabled = true;
    this.showAiTargetLines = true;
    this.showAiPlanPanel = true;
    this.fetchLiveAiTradePlan(true);
  }

  public toggleAiTradeMonitor(): void {
    if (!this.aiMonitorEnabled || !this.aiTradePlan) {
      this.analyzeLiveChartNow();
      return;
    }
    this.showAiPlanPanel = !this.showAiPlanPanel;
    this.cdr.detectChanges();
  }

  public toggleAiTargetLines(): void {
    this.showAiTargetLines = !this.showAiTargetLines;
    this.updateAiTargetChartLines();
    if (this.chart && this.isAutoScale) {
      try { this.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (e) {}
    }
    this.cdr.detectChanges();
  }

  public toggleAiSmcOverlays(): void {
    this.showAiSmcOverlays = !this.showAiSmcOverlays;
    this.updateAiSmcOverlays();
    this.cdr.detectChanges();
  }

  get chartKeyZones(): any[] {
    return (this.aiChartAnalystReport?.MarketIntelligence?.KeyZones || []).slice(0, 4);
  }

  /** Journal-validated direction from the analyst report (null when no valid setup). */
  get aiVerdictSide(): string | null {
    const dir = (this.aiChartAnalystReport?.Direction || '').toUpperCase();
    if (dir === 'BUY' || dir === 'LONG') return 'LONG';
    if (dir === 'SELL' || dir === 'SHORT') return 'SHORT';
    return null;
  }

  /** Effective verdict: journal-validated analyst direction first, then the live plan side, else WAIT. */
  get aiEffectiveVerdict(): string {
    if (this.aiVerdictSide) return this.aiVerdictSide;
    const side = (this.aiTradePlan?.Side || '').toUpperCase();
    return (side === 'LONG' || side === 'SHORT') ? side : 'WAIT';
  }

  /** Setup quality: analyst confidence when present, else the live-plan confidence. */
  get aiSetupQuality(): number | null {
    const reportConfidence = Number(this.aiChartAnalystReport?.Confidence || 0);
    if (reportConfidence > 0) return reportConfidence;
    const planConfidence = Number(this.aiTradePlan?.Confidence || 0);
    return planConfidence > 0 ? planConfidence : null;
  }

  /** Planned risk:reward computed from the live plan's own entry/SL/TP levels. */
  get aiPlannedRiskReward(): number | null {
    const plan = this.aiTradePlan;
    if (!plan || !plan.Side || String(plan.Side).toUpperCase() === 'WAIT') return null;
    const entry = Number(plan.EntryPrice || plan.CurrentPrice || 0);
    const sl = Number(plan.SuggestedSl || 0);
    const tp = Number(plan.ExtendedTarget || plan.SuggestedTp3 || plan.SuggestedTp2 || plan.SuggestedTp1 || 0);
    if (!entry || !sl || !tp) return null;
    const risk = Math.abs(entry - sl);
    const reward = Math.abs(tp - entry);
    return risk > 0 ? reward / risk : null;
  }

  /** Nearest unmitigated SMC zone behind price — the suggested entry anchor. */
  get aiSuggestedEntry(): number | null {
    const suggested = Number(this.aiChartAnalystReport?.SuggestedEntry || 0);
    if (suggested > 0) return suggested;
    const zones = (this.aiChartAnalystReport?.MarketIntelligence?.KeyZones || []) as any[];
    const price = Number(this.aiChartAnalystReport?.MarketIntelligence?.CurrentPrice || this.currentOHLC?.close || 0);
    const candidates = zones
      .filter(z => !z.IsMitigated && Number(z.Midpoint || 0) > 0)
      .map(z => Number(z.Midpoint))
      .sort((a, b) => Math.abs(a - price) - Math.abs(b - price));
    return candidates.length > 0 ? candidates[0] : null;
  }

  public updateAiSmcOverlays(): void {
    const series = this.candleSeries || this.lineSeries || this.areaSeries;

    for (const ln of this.aiSmcPriceLines) {
      try { series?.removePriceLine(ln); } catch (e) {}
    }
    this.aiSmcPriceLines = [];

    if (!series || !this.showAiSmcOverlays || !this.aiChartAnalystReport) return;

    const addZoneLine = (price: number, color: string, title: string) => {
      if (!price || price <= 0) return;
      try {
        const fmtPrice = `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const line = series.createPriceLine({
          price,
          color,
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: `${title} (${fmtPrice})`
        });
        this.aiSmcPriceLines.push(line);
      } catch (e) {}
    };

    const inval = Number(
      this.aiChartAnalystReport.InvalidationLevel ||
      this.aiChartAnalystReport.MarketIntelligence?.InvalidationLevel ||
      0
    );
    if (inval > 0) addZoneLine(inval, '#F43F5E', 'AI Invalidation');

    const zones = (this.aiChartAnalystReport.MarketIntelligence?.KeyZones || []) as any[];
    const topOb = zones.find(z => z.ZoneType === 'ORDERBLOCK');
    const topFvg = zones.find(z => z.ZoneType === 'FAIRVALUEGAP');
    const topLiq = zones.find(z => z.ZoneType === 'BUYSIDELIQUIDITY' || z.ZoneType === 'SELLSIDELIQUIDITY' || z.ZoneType === 'LIQUIDITYSWEEP');

    if (topOb?.Midpoint) addZoneLine(Number(topOb.Midpoint), '#38BDF8', `${topOb.Direction === 'BULLISH' ? 'Bull' : 'Bear'} OB`);
    if (topFvg?.Midpoint) addZoneLine(Number(topFvg.Midpoint), '#FBBF24', 'FVG');
    if (topLiq?.Midpoint) addZoneLine(Number(topLiq.Midpoint), '#A78BFA', 'Liquidity');
  }

  public stopAiMonitor(): void {
    this.aiMonitorEnabled = false;
    this.showAiPlanPanel = false;
    this.showAiTargetLines = false;
    this.showAiSmcOverlays = false;
    this.aiTradePlan = null;
    this.aiChartAnalystReport = null;
    this.aiLiveStatusText = '';
    this.aiAlertedEvents.clear();
    this.updateAiTargetChartLines();
    this.updateAiSmcOverlays();
    if (this.chart && this.isAutoScale) {
      try { this.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (e) {}
    }
    this.requestOverlayRepaint();
    this.cdr.detectChanges();
  }

  public fetchLiveAiTradePlan(openPanel: boolean = false): void {
    if (!this.appService || typeof this.appService.getLiveAiTradePlan !== 'function' || this.aiPlanLoading) {
      return;
    }
    if (!this.baseCandles || this.baseCandles.length === 0) {
      this.toastr.info('Wait for candles to load before running AI Monitor.');
      return;
    }

    this.aiPlanLoading = true;
    if (openPanel) {
      this.showAiPlanPanel = true;
    }

    const pos = this.matchingLiveDeltaPositions[0] || null;
    const slOrd = this.matchingLiveDeltaOrders.find(o => o.Category === 'SL');
    const tpOrd = this.matchingLiveDeltaOrders.find(o => o.Category === 'TP');
    const recentBars = this.baseCandles.slice(-180).map(b => ({
      Time: b.time,
      Open: b.open,
      High: b.high,
      Low: b.low,
      Close: b.close,
      Volume: b.volume || 0
    }));
    this.aiLastBarTime = this.baseCandles[this.baseCandles.length - 1].time;

    const payload = {
      Symbol: this.selectedSymbol,
      Timeframe: this.selectedTimeframe,
      TradingAccountId: pos ? pos.TradingAccountId : null,
      ProductSymbol: pos ? pos.ProductSymbol : this.selectedSymbol,
      CurrentSl: slOrd ? Number(slOrd.Price) : null,
      CurrentTp: tpOrd ? Number(tpOrd.Price) : null,
      Candles: recentBars
    };

    this.appService.getLiveAiTradePlan(payload).subscribe({
      next: (res: any) => {
        this.aiPlanLoading = false;
        this.aiLastEvaluatedAtMs = Date.now();
        if (res && res.Success && res.Data) {
          this.aiTradePlan = res.Data;
          this.aiAlertedEvents.clear();
          this.showAiTargetLines = true;
          this.updateAiTargetChartLines();
          this.evaluateAiLiveMonitor();
          if (this.chart && this.isAutoScale) {
            try { this.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (e) {}
          }
          this.requestOverlayRepaint();
        } else if (openPanel) {
          this.toastr.warning(res?.Message || 'AI Trade Plan returned empty.');
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.aiPlanLoading = false;
        if (openPanel) {
          this.toastr.error(err?.error?.Message || 'AI Trade Plan request failed.');
        }
        this.cdr.detectChanges();
      }
    });

    // Also run AI Chart Analyst (HTF/LTF SMC + Personal Brain + Setup Verdict)
    if (typeof this.appService.analyzeChartWithAiAnalyst === 'function') {
      this.appService.analyzeChartWithAiAnalyst({
        Symbol: this.selectedSymbol,
        Timeframe: this.selectedTimeframe,
        TradingAccountId: pos ? pos.TradingAccountId : null,
        CurrentPrice: recentBars.length > 0 ? recentBars[recentBars.length - 1].Close : 0,
        RecentCandles: recentBars
      }).subscribe({
        next: (res: any) => {
          if (res && res.Success && res.Data) {
            this.aiChartAnalystReport = res.Data;
            this.updateAiSmcOverlays();
            this.cdr.detectChanges();
          }
        },
        error: () => {}
      });
    }
  }

  public updateAiTargetChartLines(): void {
    const series = this.candleSeries || this.lineSeries || this.areaSeries;
    if (!series) return;

    const clearLine = (line?: IPriceLine) => {
      if (line) {
        try { series.removePriceLine(line); } catch (e) {}
      }
    };

    if (!this.showAiTargetLines || !this.aiTradePlan) {
      clearLine(this.aiTargetPriceLines.sl);
      clearLine(this.aiTargetPriceLines.tp1);
      clearLine(this.aiTargetPriceLines.tp2);
      clearLine(this.aiTargetPriceLines.tp3);
      clearLine(this.aiTargetPriceLines.max);
      this.aiTargetPriceLines = {};
      return;
    }

    const upsertLine = (
      existing: IPriceLine | undefined,
      price: number,
      color: string,
      title: string
    ): IPriceLine | undefined => {
      if (!price || price <= 0) {
        clearLine(existing);
        return undefined;
      }
      if (existing) {
        try {
          existing.applyOptions({ price, color, title });
          return existing;
        } catch (e) {}
      }
      try {
        return series.createPriceLine({
          price,
          color,
          lineWidth: 1,
          lineStyle: LineStyle.SparseDotted,
          axisLabelVisible: true,
          title
        });
      } catch (e) {
        return undefined;
      }
    };

    const fmtPrice = (val: number) => val && val > 0 ? ` $${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '';

    this.aiTargetPriceLines.sl = upsertLine(
      this.aiTargetPriceLines.sl,
      Number(this.aiTradePlan.SuggestedSl),
      '#FB7185',
      `AI SL${fmtPrice(Number(this.aiTradePlan.SuggestedSl))}`
    );
    this.aiTargetPriceLines.tp1 = upsertLine(
      this.aiTargetPriceLines.tp1,
      Number(this.aiTradePlan.SuggestedTp1),
      '#22D3EE',
      `AI TP1${fmtPrice(Number(this.aiTradePlan.SuggestedTp1))}`
    );
    this.aiTargetPriceLines.tp2 = upsertLine(
      this.aiTargetPriceLines.tp2,
      Number(this.aiTradePlan.SuggestedTp2),
      '#10B981',
      `AI TP2${fmtPrice(Number(this.aiTradePlan.SuggestedTp2))}`
    );
    this.aiTargetPriceLines.tp3 = upsertLine(
      this.aiTargetPriceLines.tp3,
      Number(this.aiTradePlan.SuggestedTp3),
      '#34D399',
      `AI TP3${fmtPrice(Number(this.aiTradePlan.SuggestedTp3))}`
    );
    this.aiTargetPriceLines.max = upsertLine(
      this.aiTargetPriceLines.max,
      Number(this.aiTradePlan.ExtendedTarget),
      '#A78BFA',
      `AI MAX${fmtPrice(Number(this.aiTradePlan.ExtendedTarget))}`
    );
  }

  public evaluateAiLiveMonitor(priceOverride?: number): void {
    if (!this.aiMonitorEnabled || !this.aiTradePlan) return;

    const livePrice = Number(
      priceOverride ??
      this.currentOHLC?.close ??
      this.matchingLiveDeltaPositions[0]?.MarkPrice ??
      this.aiTradePlan.CurrentPrice ??
      0
    );
    if (!livePrice || livePrice <= 0) return;

    const sl = Number(this.aiTradePlan.SuggestedSl || 0);
    const trailSl = Number(this.aiTradePlan.TrailingSl || sl);
    const tp1 = Number(this.aiTradePlan.SuggestedTp1 || 0);
    const tp2 = Number(this.aiTradePlan.SuggestedTp2 || 0);
    const tp3 = Number(this.aiTradePlan.SuggestedTp3 || 0);
    const maxTarget = Number(this.aiTradePlan.ExtendedTarget || tp3 || tp2);
    const entry = Number(this.aiTradePlan.EntryPrice || livePrice);
    const ema20 = Number(this.aiTradePlan.Ema20 || livePrice);
    const atr = Math.max(0.5, Number(this.aiTradePlan.Atr14 || 1));
    const isLong = (this.aiTradePlan.Side || 'LONG').toUpperCase() === 'LONG';
    const pct1 = this.aiTradePlan.Tp1ClosePercent || 40;
    const pct2 = this.aiTradePlan.Tp2ClosePercent || 30;
    const pctRunner = this.aiTradePlan.RemainingRunnerPercent || 30;

    if (isLong) {
      if (sl > 0 && livePrice <= sl) {
        this.aiLiveState = 'EXIT_NOW';
        this.aiLiveActionLabel = 'EXIT FULL NOW';
        this.aiLiveStatusText = `Price (${livePrice.toFixed(2)}) broke AI SL (${sl.toFixed(2)}) — Exit full on confirmation!`;
        if (!this.aiAlertedEvents.has('SL_BREACH')) {
          this.aiAlertedEvents.add('SL_BREACH');
          this.toastr.warning(this.aiLiveStatusText, 'AI Live Exit Alert');
          if (Date.now() - this.aiLastEvaluatedAtMs > 45000) this.fetchLiveAiTradePlan(false);
        }
      } else if (maxTarget > 0 && livePrice >= maxTarget) {
        this.aiLiveState = 'EXIT_NOW';
        this.aiLiveActionLabel = 'FULL EXIT / MAX HIT';
        this.aiLiveStatusText = `Max Target (${maxTarget.toFixed(2)}) reached — Close remaining ${pctRunner}% or ultra-tight trail!`;
        if (!this.aiAlertedEvents.has('MAX_HIT')) {
          this.aiAlertedEvents.add('MAX_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Max Target Reached');
        }
      } else if (tp3 > 0 && livePrice >= tp3) {
        this.aiLiveState = 'PARTIAL_BOOK';
        this.aiLiveActionLabel = `PARTIAL BOOK (TP3)`;
        this.aiLiveStatusText = `TP3 (${tp3.toFixed(2)}) Hit! Lock profits & run ${pctRunner}% toward Max (${maxTarget.toFixed(2)}).`;
        if (!this.aiAlertedEvents.has('TP3_HIT')) {
          this.aiAlertedEvents.add('TP3_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Target TP3');
        }
      } else if (tp2 > 0 && livePrice >= tp2) {
        this.aiLiveState = 'PARTIAL_BOOK';
        this.aiLiveActionLabel = `BOOK ${pct2}% (TP2)`;
        this.aiLiveStatusText = `TP2 (${tp2.toFixed(2)}) Hit! Book ${pct2}%, trail SL to ${Math.max(entry, trailSl).toFixed(2)} for TP3 (${tp3.toFixed(2)}).`;
        if (!this.aiAlertedEvents.has('TP2_HIT')) {
          this.aiAlertedEvents.add('TP2_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Target TP2');
        }
      } else if (tp1 > 0 && livePrice >= tp1) {
        this.aiLiveState = 'PARTIAL_BOOK';
        this.aiLiveActionLabel = `BOOK ${pct1}% (TP1)`;
        this.aiLiveStatusText = `TP1 (${tp1.toFixed(2)}) Hit! Book ${pct1}%, move SL to Entry (${entry.toFixed(2)}), Hold for TP2 (${tp2.toFixed(2)}).`;
        if (!this.aiAlertedEvents.has('TP1_HIT')) {
          this.aiAlertedEvents.add('TP1_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Target TP1');
        }
      } else if (livePrice < ema20 - atr * 0.7 && this.aiTradePlan.HasOpenPosition && livePrice < entry) {
        this.aiLiveState = 'EXIT_NOW';
        this.aiLiveActionLabel = 'WEAK MOMENTUM • EXIT WATCH';
        this.aiLiveStatusText = `Below EMA20 (${ema20.toFixed(2)}) — Exit if candle closes under SL (${sl.toFixed(2)}).`;
      } else if (trailSl > entry && livePrice >= entry + atr * 1.2) {
        this.aiLiveState = 'TRAIL_SL';
        this.aiLiveActionLabel = 'HOLD & TRAIL SL';
        this.aiLiveStatusText = `In profit! Trail SL to ${trailSl.toFixed(2)} • Hold for TP1 ${tp1.toFixed(2)} (Max ${maxTarget.toFixed(2)})`;
      } else {
        this.aiLiveState = 'HOLD';
        this.aiLiveActionLabel = 'HOLD TRADE';
        this.aiLiveStatusText = `Structure bullish above SL ${sl.toFixed(2)} • +${(tp1 - livePrice).toFixed(1)} to TP1 | Max ${maxTarget.toFixed(2)}`;
      }
    } else {
      if (sl > 0 && livePrice >= sl) {
        this.aiLiveState = 'EXIT_NOW';
        this.aiLiveActionLabel = 'EXIT FULL NOW';
        this.aiLiveStatusText = `Price (${livePrice.toFixed(2)}) broke AI SL (${sl.toFixed(2)}) — Exit full on confirmation!`;
        if (!this.aiAlertedEvents.has('SL_BREACH')) {
          this.aiAlertedEvents.add('SL_BREACH');
          this.toastr.warning(this.aiLiveStatusText, 'AI Live Exit Alert');
          if (Date.now() - this.aiLastEvaluatedAtMs > 45000) this.fetchLiveAiTradePlan(false);
        }
      } else if (maxTarget > 0 && livePrice <= maxTarget) {
        this.aiLiveState = 'EXIT_NOW';
        this.aiLiveActionLabel = 'FULL EXIT / MAX HIT';
        this.aiLiveStatusText = `Max Target (${maxTarget.toFixed(2)}) reached — Close remaining ${pctRunner}% or ultra-tight trail!`;
        if (!this.aiAlertedEvents.has('MAX_HIT')) {
          this.aiAlertedEvents.add('MAX_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Max Target Reached');
        }
      } else if (tp3 > 0 && livePrice <= tp3) {
        this.aiLiveState = 'PARTIAL_BOOK';
        this.aiLiveActionLabel = 'PARTIAL BOOK (TP3)';
        this.aiLiveStatusText = `TP3 (${tp3.toFixed(2)}) Hit! Lock profits & run ${pctRunner}% toward Max (${maxTarget.toFixed(2)}).`;
        if (!this.aiAlertedEvents.has('TP3_HIT')) {
          this.aiAlertedEvents.add('TP3_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Target TP3');
        }
      } else if (tp2 > 0 && livePrice <= tp2) {
        this.aiLiveState = 'PARTIAL_BOOK';
        this.aiLiveActionLabel = `BOOK ${pct2}% (TP2)`;
        this.aiLiveStatusText = `TP2 (${tp2.toFixed(2)}) Hit! Book ${pct2}%, trail SL to ${Math.min(entry, trailSl).toFixed(2)} for TP3 (${tp3.toFixed(2)}).`;
        if (!this.aiAlertedEvents.has('TP2_HIT')) {
          this.aiAlertedEvents.add('TP2_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Target TP2');
        }
      } else if (tp1 > 0 && livePrice <= tp1) {
        this.aiLiveState = 'PARTIAL_BOOK';
        this.aiLiveActionLabel = `BOOK ${pct1}% (TP1)`;
        this.aiLiveStatusText = `TP1 (${tp1.toFixed(2)}) Hit! Book ${pct1}%, move SL to Entry (${entry.toFixed(2)}), Hold for TP2 (${tp2.toFixed(2)}).`;
        if (!this.aiAlertedEvents.has('TP1_HIT')) {
          this.aiAlertedEvents.add('TP1_HIT');
          this.toastr.success(this.aiLiveStatusText, 'AI Target TP1');
        }
      } else if (livePrice > ema20 + atr * 0.7 && this.aiTradePlan.HasOpenPosition && livePrice > entry) {
        this.aiLiveState = 'EXIT_NOW';
        this.aiLiveActionLabel = 'WEAK MOMENTUM • EXIT WATCH';
        this.aiLiveStatusText = `Above EMA20 (${ema20.toFixed(2)}) — Exit if candle closes above SL (${sl.toFixed(2)}).`;
      } else if (trailSl < entry && livePrice <= entry - atr * 1.2) {
        this.aiLiveState = 'TRAIL_SL';
        this.aiLiveActionLabel = 'HOLD & TRAIL SL';
        this.aiLiveStatusText = `In profit! Trail SL down to ${trailSl.toFixed(2)} • Hold for TP1 ${tp1.toFixed(2)} (Max ${maxTarget.toFixed(2)})`;
      } else {
        this.aiLiveState = 'HOLD';
        this.aiLiveActionLabel = 'HOLD TRADE';
        this.aiLiveStatusText = `Structure bearish below SL ${sl.toFixed(2)} • ${(livePrice - tp1).toFixed(1)} to TP1 | Max ${maxTarget.toFixed(2)}`;
      }
    }

    // Re-run Gemini AI automatically on every new candle close (throttled >= 45s) or every 3 minutes
    const latestBarTime = this.baseCandles.length > 0 ? this.baseCandles[this.baseCandles.length - 1].time : 0;
    const isNewCandle = latestBarTime > 0 && latestBarTime !== this.aiLastBarTime;
    const elapsedMs = Date.now() - this.aiLastEvaluatedAtMs;
    if (!this.aiPlanLoading && ((isNewCandle && elapsedMs >= 45000) || elapsedMs >= 180000)) {
      this.fetchLiveAiTradePlan(false);
    }
  }

  public plotAiPlanAsRrBox(): void {
    if (!this.aiTradePlan || !this.baseCandles || this.baseCandles.length === 0) return;
    const isLong = (this.aiTradePlan.Side || 'LONG').toUpperCase() === 'LONG';
    const type: DrawingType = isLong ? 'long_position' : 'short_position';
    const entry = Number(this.aiTradePlan.EntryPrice || this.aiTradePlan.CurrentPrice || 0);
    const tp = Number(this.aiTradePlan.ExtendedTarget || this.aiTradePlan.SuggestedTp3 || this.aiTradePlan.SuggestedTp2 || this.aiTradePlan.SuggestedTp1 || entry);
    const sl = Number(this.aiTradePlan.SuggestedSl || entry);
    const startIdx = Math.max(0, this.baseCandles.length - 10);
    const startTime = this.baseCandles[startIdx].time;
    const tf = ChartDataService.TIMEFRAMES.find(t => t.id === this.selectedTimeframe);
    const stepSec = tf ? tf.seconds : 900;
    const endTime = this.baseCandles[this.baseCandles.length - 1].time + stepSec * 8;

    const rrDrawing: DrawingItem = {
      id: 'ai_rr_' + Date.now(),
      type,
      anchors: [
        { time: startTime, price: entry },
        { time: endTime, price: tp },
        { time: endTime, price: sl }
      ],
      properties: this.drawingEngine.createDefaultProperties(type),
      isLocked: false,
      isVisible: true,
      symbol: this.selectedSymbol,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    this.drawingEngine.drawings.push(rrDrawing);
    this.drawingEngine.recordState();
    this.drawingEngine.selectedDrawingId = rrDrawing.id;
    this.selectedItem = rrDrawing;
    this.saveDrawings();
    this.updateUndoRedoStatus();
    this.requestOverlayRepaint();
    this.cdr.detectChanges();
  }

  public getAiProjectedPnl(targetPrice: number): number | null {
    if (!targetPrice || this.matchingLiveDeltaPositions.length === 0) return null;
    return this.getProjectedOrderPnl({
      TradingAccountId: this.matchingLiveDeltaPositions[0].TradingAccountId,
      Size: this.matchingLiveDeltaPositions[0].AbsSize,
      Price: targetPrice
    });
  }

  public getAiCurrencySymbol(): string {
    const pos = this.matchingLiveDeltaPositions[0];
    return pos?.Currency === 'INR' ? '₹' : '$';
  }

  public updateLiveDeltaChartLines(): void {
    const series = this.candleSeries || this.lineSeries || this.areaSeries;
    if (!series) return;

    const visiblePositions = this.showPositionOverlay ? this.matchingLiveDeltaPositions : [];
    const activeKeys = new Set(visiblePositions.map(p => `delta_${p.TradingAccountId}_${p.ProductSymbol}`));

    this.liveDeltaPriceLines.forEach((lines, key) => {
      if (!activeKeys.has(key)) {
        try {
          if (lines.entryLine) series.removePriceLine(lines.entryLine);
          if (lines.liqLine) series.removePriceLine(lines.liqLine);
        } catch (e) {}
        this.liveDeltaPriceLines.delete(key);
      }
    });

    for (const pos of visiblePositions) {
      const key = `delta_${pos.TradingAccountId}_${pos.ProductSymbol}`;
      const isLong = pos.Side === 'LONG';
      const entryColor = isLong ? '#2962FF' : '#F23645';

      const existing = this.liveDeltaPriceLines.get(key);
      if (existing) {
        try {
          existing.entryLine.applyOptions({
            price: Number(pos.EntryPrice),
            color: entryColor,
            title: ''
          });
        } catch (e) {}

        if (pos.LiquidationPrice && Number(pos.LiquidationPrice) > 0) {
          if (existing.liqLine) {
            try { existing.liqLine.applyOptions({ price: Number(pos.LiquidationPrice), title: '' }); } catch (e) {}
          } else {
            try {
              existing.liqLine = series.createPriceLine({
                price: Number(pos.LiquidationPrice),
                color: 'rgba(226, 232, 240, 0.55)',
                lineWidth: 1,
                lineStyle: LineStyle.Dashed,
                axisLabelVisible: true,
                title: ''
              });
            } catch (e) {}
          }
        } else if (existing.liqLine) {
          try { series.removePriceLine(existing.liqLine); } catch (e) {}
          existing.liqLine = undefined;
        }
      } else {
        try {
          const entryLine = series.createPriceLine({
            price: Number(pos.EntryPrice),
            color: entryColor,
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: ''
          });

          let liqLine: IPriceLine | undefined;
          if (pos.LiquidationPrice && Number(pos.LiquidationPrice) > 0) {
            liqLine = series.createPriceLine({
              price: Number(pos.LiquidationPrice),
              color: 'rgba(226, 232, 240, 0.55)',
              lineWidth: 1,
              lineStyle: LineStyle.Dashed,
              axisLabelVisible: true,
              title: ''
            });
          }

          this.liveDeltaPriceLines.set(key, { entryLine, liqLine });
        } catch (e) {}
      }
    }

    // Active TP / SL / Limit Orders from Delta Exchange
    const visibleOrders = this.showPositionOverlay ? this.matchingLiveDeltaOrders : [];
    const activeOrderKeys = new Set(visibleOrders.map(o => `ord_${o.OrderId}`));

    this.liveOrderPriceLines.forEach((line, key) => {
      if (!activeOrderKeys.has(key)) {
        try { series.removePriceLine(line); } catch (e) {}
        this.liveOrderPriceLines.delete(key);
      }
    });

    for (const ord of visibleOrders) {
      const key = `ord_${ord.OrderId}`;
      const isTp = ord.Category === 'TP';
      const ordColor = isTp ? '#089981' : '#F59E0B';
      const existingOrdLine = this.liveOrderPriceLines.get(key);
      if (existingOrdLine) {
        try {
          existingOrdLine.applyOptions({
            price: Number(ord.Price),
            color: ordColor,
            lineWidth: 2,
            lineStyle: LineStyle.Dashed,
            title: ord.Category || 'ORD'
          });
        } catch (e) {}
      } else {
        try {
          const ordLine = series.createPriceLine({
            price: Number(ord.Price),
            color: ordColor,
            lineWidth: 2,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: ord.Category || 'ORD'
          });
          this.liveOrderPriceLines.set(key, ordLine);
        } catch (e) {}
      }
    }
  }

  // =========================================================================
  // LIVE STREAMING & REPLAY HOOKS
  // =========================================================================

  public toggleLiveStream(): void {
    if (this.marketStream.isConnected) {
      this.marketStream.disconnect();
      this.toastr.info('Live market stream disconnected.', 'Stream Off');
    } else {
      const resolved = this.datafeedService.resolveProviderForSymbol(this.selectedSymbol);
      const apiCfg = this.chartDataService.getMarketDataApiConfig();
      const provider: StreamProviderType = (resolved === 'binance' || !!apiCfg?.apiKey)
        ? resolved
        : 'mock';
      this.marketStream.connect({
        provider,
        symbol: this.selectedSymbol,
        timeframe: this.selectedTimeframe
      });
    }
    this.cdr.detectChanges();
  }

  private onLiveCandleReceived(bar: CandleBar): void {
    if (!this.chart) return;
    if (this.barReplay.isActive) {
      this.bufferedLiveTicks.push({ ...bar });
      return;
    }

    const tfConfig = ChartDataService.TIMEFRAMES.find(t => t.id === this.selectedTimeframe);
    const stepSeconds = tfConfig ? tfConfig.seconds : 60;
    const bucketTime = Math.floor(bar.time / stepSeconds) * stepSeconds;
    const streamBar = bar as any;
    let updatedBar: CandleBar;

    if (this.baseCandles.length > 0) {
      const lastBar = this.baseCandles[this.baseCandles.length - 1];
      if (bucketTime < lastBar.time) return;

      if (bucketTime === lastBar.time) {
        if (
          lastBar.close === bar.close &&
          bar.high <= lastBar.high &&
          bar.low >= lastBar.low &&
          (!streamBar.isCumulativeVolume && (bar.volume === undefined || bar.volume === 0))
        ) {
          return;
        }
        lastBar.high = Math.max(lastBar.high, bar.high);
        lastBar.low = Math.min(lastBar.low, bar.low);
        lastBar.close = bar.close;

        if (streamBar.isCumulativeVolume && bar.volume !== undefined) {
          if (this.candleBaseDayVolume === null) {
            this.candleBaseDayVolume = bar.volume;
            lastBar.volume = 0;
          } else {
            lastBar.volume = Math.max(0, bar.volume - this.candleBaseDayVolume);
          }
        } else {
          lastBar.volume = (lastBar.volume || 0) + (bar.volume || 1);
        }
        updatedBar = { ...lastBar };
      } else {
        this.candleBaseDayVolume = (streamBar.isCumulativeVolume && bar.volume !== undefined) ? bar.volume : null;
        updatedBar = {
          time: bucketTime,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: streamBar.isCumulativeVolume ? 0 : (bar.volume || 1)
        };
        this.baseCandles.push(updatedBar);
        this.computeAndApplyIndicators(this.baseCandles);
      }
    } else {
      if (streamBar.isCumulativeVolume && bar.volume !== undefined) {
        this.candleBaseDayVolume = bar.volume;
      }
      updatedBar = {
        time: bucketTime,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: streamBar.isCumulativeVolume ? 0 : (bar.volume || 1)
      };
      this.baseCandles = [updatedBar];
    }

    if (this.candleSeries) {
      this.candleSeries.update({
        time: updatedBar.time as any,
        open: updatedBar.open,
        high: updatedBar.high,
        low: updatedBar.low,
        close: updatedBar.close
      });
    } else if (this.lineSeries) {
      this.lineSeries.update({ time: updatedBar.time as any, value: updatedBar.close });
    } else if (this.areaSeries) {
      this.areaSeries.update({ time: updatedBar.time as any, value: updatedBar.close });
    }

    if (this.volumeSeries) {
      this.volumeSeries.update({
        time: updatedBar.time as any,
        value: updatedBar.volume || 1,
        color: updatedBar.close >= updatedBar.open
          ? this.chartSettings.theme.volumeBullishColor
          : this.chartSettings.theme.volumeBearishColor
      });
    }
    this.lastTickPrice = updatedBar.close;
    this.evaluateAiLiveMonitor(updatedBar.close);
  }

  public toggleReplayMode(): void {
    if (!this.hasCandleData) return;
    if (this.barReplay.isActive) {
      this.exitReplay();
      return;
    }
    const aggregated = this.isImportedData
      ? this.baseCandles
      : this.chartDataService.aggregateCandles(this.baseCandles, this.selectedTimeframe);
    this.barReplay.initializeReplay(aggregated);
  }

  public stepForwardReplay(): void {
    this.barReplay.stepForward();
  }

  public stepBackwardReplay(): void {
    this.barReplay.stepBackward();
  }

  public exitReplay(): void {
    this.barReplay.exitReplay();
    if (this.bufferedLiveTicks.length > 0) {
      const pending = [...this.bufferedLiveTicks];
      this.bufferedLiveTicks = [];
      for (const tick of pending) {
        this.onLiveCandleReceived(tick);
      }
    }
    this.applyCandlesToSeries();
  }

  // =========================================================================
  // DRAWING CANVAS, CONTEXT MENU & KEYBOARD SHORTCUTS
  // =========================================================================

  private getTimeMappingRef(): { bars: CandleBar[]; lastTime: number; lastX: number; stepSec: number; pxPerSec: number } | null {
    if (!this.chart || !this.baseCandles || this.baseCandles.length === 0) return null;
    const bars = this.baseCandles;
    const tf = ChartDataService.TIMEFRAMES.find(t => t.id === this.selectedTimeframe);
    const stepSec = tf
      ? tf.seconds
      : (bars.length >= 2 ? Math.max(60, bars[bars.length - 1].time - bars[bars.length - 2].time) : 900);
    const ts = this.chart.timeScale();
    const lastBar = bars[bars.length - 1];
    const lastX = ts.timeToCoordinate(lastBar.time as any);
    if (lastX !== null) {
      let barPx = 8;
      if (bars.length >= 2) {
        const prevBar = bars[bars.length - 2];
        const prevX = ts.timeToCoordinate(prevBar.time as any);
        if (prevX !== null && lastX > prevX) {
          const gapBars = Math.max(1, (lastBar.time - prevBar.time) / stepSec);
          barPx = (lastX - prevX) / gapBars;
        }
      }
      return { bars, lastTime: lastBar.time, lastX, stepSec, pxPerSec: barPx / stepSec };
    }
    return null;
  }

  public getConverters(): CoordinateConverters {
    const priceSeries = this.candleSeries || this.lineSeries || this.areaSeries;
    return {
      timeToX: (time: number) => {
        if (!this.chart) return null;
        const direct = this.chart.timeScale().timeToCoordinate(time as any);
        if (direct !== null) return direct;
        const ref = this.getTimeMappingRef();
        if (!ref) return null;
        if (time >= ref.lastTime) {
          return ref.lastX + (time - ref.lastTime) * ref.pxPerSec;
        }
        // Fallback for synthetic timestamps landing between sparse bars
        for (let i = ref.bars.length - 1; i >= 0; i--) {
          if (ref.bars[i].time <= time) {
            const barX = this.chart.timeScale().timeToCoordinate(ref.bars[i].time as any);
            if (barX !== null) {
              return barX + (time - ref.bars[i].time) * ref.pxPerSec;
            }
            break;
          }
        }
        return null;
      },
      priceToY: (price: number) => priceSeries ? priceSeries.priceToCoordinate(price) : null,
      xToTime: (x: number) => {
        if (!this.chart) return null;
        const direct = this.chart.timeScale().coordinateToTime(x as any) as number | null;
        if (direct !== null) return direct;
        const ref = this.getTimeMappingRef();
        if (!ref) return null;
        return Math.round(ref.lastTime + (x - ref.lastX) / ref.pxPerSec);
      },
      yToPrice: (y: number) => priceSeries ? (priceSeries.coordinateToPrice(y as any) as number | null) : null
    };
  }

  public requestOverlayRepaint(): void {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.animationFrameId = requestAnimationFrame(() => {
      this.paintOverlay();
    });
  }

  private paintOverlay(): void {
    if (!this.drawingCanvasRef || !this.chart || !(this.candleSeries || this.lineSeries || this.areaSeries)) return;
    const canvas = this.drawingCanvasRef.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.floor(rect.width);
    const height = Math.floor(rect.height);
    if (width <= 0 || height <= 0) return;

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    if (this.showPositionOverlay && this.matchingLiveDeltaPositions.length > 0) {
      this.renderLivePositionRrZones(ctx, width, height, this.getConverters());
    }
    if (this.showDrawings) {
      this.drawingEngine.renderOverlay(ctx, width, height, this.getConverters());
    }
    ctx.restore();
  }

  private renderLivePositionRrZones(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    converters: CoordinateConverters
  ): void {
    const positions = this.matchingLiveDeltaPositions;
    if (!positions || positions.length === 0) return;

    const pos = positions[0];
    const entryPrice = Number(pos.EntryPrice || 0);
    if (entryPrice <= 0) return;

    const entryY = converters.priceToY(entryPrice);
    if (entryY === null) return;

    const orders = this.matchingLiveDeltaOrders.filter(o =>
      !o.TradingAccountId || !pos.TradingAccountId || Number(o.TradingAccountId) === Number(pos.TradingAccountId)
    );
    const tpOrder = orders.find(o => o.Category === 'TP');
    const slOrder = orders.find(o => o.Category === 'SL');

    const tpPrice = tpOrder ? Number(tpOrder.Price) : null;
    const slPrice = slOrder
      ? Number(slOrder.Price)
      : (pos.LiquidationPrice && Number(pos.LiquidationPrice) > 0 ? Number(pos.LiquidationPrice) : null);

    if (tpPrice === null && slPrice === null) return;

    const tpY = tpPrice !== null ? converters.priceToY(tpPrice) : null;
    const slY = slPrice !== null ? converters.priceToY(slPrice) : null;

    // Position the R:R zone neatly across the active candles without colliding with right-side price pills
    const boxLeft = Math.max(48, Math.round(width * 0.44));
    const boxRight = Math.max(boxLeft + 150, width - 225);
    const boxWidth = boxRight - boxLeft;
    const isLong = pos.Side === 'LONG';

    ctx.save();

    // 1. Target / Profit Zone (Entry -> TP)
    if (tpY !== null) {
      const topY = Math.min(entryY, tpY);
      const zoneH = Math.max(2, Math.abs(tpY - entryY));
      ctx.fillStyle = 'rgba(8, 153, 129, 0.14)';
      ctx.fillRect(boxLeft, topY, boxWidth, zoneH);
      ctx.strokeStyle = 'rgba(8, 153, 129, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(boxLeft, topY, boxWidth, zoneH);

      // Diagonal TradingView target connector
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(8, 153, 129, 0.55)';
      ctx.beginPath();
      ctx.moveTo(boxLeft, entryY);
      ctx.lineTo(boxRight, tpY);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Stop Loss / Protected Profit / Risk Zone (Entry -> SL)
    if (slY !== null) {
      const isTrailingInProfit = slOrder
        ? (isLong ? slPrice! >= entryPrice : slPrice! <= entryPrice)
        : false;
      const topY = Math.min(entryY, slY);
      const zoneH = Math.max(2, Math.abs(slY - entryY));
      ctx.fillStyle = isTrailingInProfit
        ? 'rgba(245, 158, 11, 0.11)'
        : 'rgba(242, 54, 69, 0.14)';
      ctx.fillRect(boxLeft, topY, boxWidth, zoneH);
      ctx.strokeStyle = isTrailingInProfit
        ? 'rgba(245, 158, 11, 0.35)'
        : 'rgba(242, 54, 69, 0.38)';
      ctx.lineWidth = 1;
      ctx.strokeRect(boxLeft, topY, boxWidth, zoneH);
    }

    ctx.restore();
  }

  public onToolSelected(tool: DrawingType): void {
    this.activeTool = tool;
    this.drawingEngine.currentTool = tool;
    if (tool !== 'cursor') {
      this.selectedItem = null;
      this.drawingEngine.selectedDrawingId = null;
      this.isHoveringDrawing = false;
    }
    this.requestOverlayRepaint();
  }

  public onCanvasMouseDown(event: MouseEvent): void {
    if (event.button !== 0) return;
    this.isContextMenuOpen = false;
    const rect = this.drawingCanvasRef.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const converters = this.getConverters();

    if (this.activeTool === 'cursor') {
      const hit = this.drawingEngine.hitTest(x, y, converters);
      if (hit.drawingId) {
        this.drawingEngine.selectedDrawingId = hit.drawingId;
        this.selectedItem = this.drawingEngine.drawings.find(d => d.id === hit.drawingId) || null;
        if (hit.anchorIndex !== null && this.selectedItem && !this.selectedItem.isLocked) {
          this.isDraggingAnchor = true;
          this.activeAnchorIndex = hit.anchorIndex;
        } else if (hit.anchorIndex === null && this.selectedItem && !this.selectedItem.isLocked) {
          this.isDraggingWholeDrawing = true;
          this.dragStartMouse = { x, y };
          this.dragStartAnchors = this.selectedItem.anchors.map(a => ({ ...a }));
        }
      } else {
        this.selectedItem = null;
        this.drawingEngine.selectedDrawingId = null;
        this.isHoveringDrawing = false;
        this.isDraggingWholeDrawing = false;
      }
      this.updateUndoRedoStatus();
      this.requestOverlayRepaint();
      return;
    }

    const time = converters.xToTime(x);
    const price = converters.yToPrice(y);
    if (time === null || price === null) return;

    if (!this.drawingEngine.inProgressDrawing) {
      if (this.activeTool === 'long_position' || this.activeTool === 'short_position') {
        const tf = ChartDataService.TIMEFRAMES.find(t => t.id === this.selectedTimeframe);
        const stepSec = tf ? tf.seconds : 900;
        const anchors = this.drawingEngine.createDefaultPositionAnchors(this.activeTool, time, price, this.selectedSymbol, stepSec);
        const newDrawing: DrawingItem = {
          id: 'pos_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          type: this.activeTool,
          anchors,
          properties: this.drawingEngine.createDefaultProperties(this.activeTool),
          isLocked: false,
          isVisible: true,
          symbol: this.selectedSymbol,
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        this.drawingEngine.drawings.push(newDrawing);
        this.drawingEngine.recordState();
        this.drawingEngine.selectedDrawingId = newDrawing.id;
        this.selectedItem = newDrawing;
        this.activeTool = 'cursor';
        this.drawingEngine.currentTool = 'cursor';
        this.saveDrawings();
        this.updateUndoRedoStatus();
        this.requestOverlayRepaint();
        return;
      }

      this.drawingEngine.inProgressDrawing = {
        id: 'draw_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type: this.activeTool,
        anchors: [{ time, price }, { time, price }],
        properties: this.drawingEngine.createDefaultProperties(this.activeTool),
        isLocked: false,
        isVisible: true,
        symbol: this.selectedSymbol,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
    } else {
      this.drawingEngine.inProgressDrawing.anchors[1] = { time, price };
      this.drawingEngine.drawings.push(this.drawingEngine.inProgressDrawing);
      this.drawingEngine.recordState();
      this.drawingEngine.inProgressDrawing = null;
      this.activeTool = 'cursor';
      this.drawingEngine.currentTool = 'cursor';
      this.isHoveringDrawing = false;
      this.saveDrawings();
    }

    this.updateUndoRedoStatus();
    this.requestOverlayRepaint();
  }

  public onCanvasMouseMove(event: MouseEvent): void {
    const rect = this.drawingCanvasRef.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const converters = this.getConverters();

    if (this.drawingEngine.inProgressDrawing) {
      const time = converters.xToTime(x);
      const price = converters.yToPrice(y);
      if (time !== null && price !== null) {
        this.drawingEngine.inProgressDrawing.anchors[1] = { time, price };
        this.requestOverlayRepaint();
      }
      return;
    }

    if (this.isDraggingAnchor && this.selectedItem && this.activeAnchorIndex !== null) {
      const time = converters.xToTime(x);
      const price = converters.yToPrice(y);
      if (time !== null && price !== null) {
        if (this.selectedItem.type === 'long_position' || this.selectedItem.type === 'short_position') {
          if (this.activeAnchorIndex === 0) this.selectedItem.anchors[0].price = price;
          else if (this.activeAnchorIndex === 1) this.selectedItem.anchors[1].price = price;
          else if (this.activeAnchorIndex === 2) {
            if (!this.selectedItem.anchors[2]) this.selectedItem.anchors[2] = { time: this.selectedItem.anchors[1].time, price };
            else this.selectedItem.anchors[2].price = price;
          } else if (this.activeAnchorIndex === 3) {
            this.selectedItem.anchors[1].time = time;
            if (this.selectedItem.anchors[2]) this.selectedItem.anchors[2].time = time;
          }
        } else {
          this.selectedItem.anchors[this.activeAnchorIndex] = { time, price };
        }
        this.selectedItem.updatedAt = Date.now();
        this.requestOverlayRepaint();
      }
      return;
    }

    if (this.isDraggingWholeDrawing && this.selectedItem && this.dragStartMouse && !this.selectedItem.isLocked) {
      const curTime = converters.xToTime(x);
      const curPrice = converters.yToPrice(y);
      const startTime = converters.xToTime(this.dragStartMouse.x);
      const startPrice = converters.yToPrice(this.dragStartMouse.y);
      if (curTime !== null && curPrice !== null && startTime !== null && startPrice !== null) {
        const deltaTime = curTime - startTime;
        const deltaPrice = curPrice - startPrice;
        for (let i = 0; i < this.selectedItem.anchors.length; i++) {
          if (this.dragStartAnchors[i]) {
            this.selectedItem.anchors[i].time = Math.round(this.dragStartAnchors[i].time + deltaTime);
            this.selectedItem.anchors[i].price = +(this.dragStartAnchors[i].price + deltaPrice).toFixed(5);
          }
        }
        this.selectedItem.updatedAt = Date.now();
        this.requestOverlayRepaint();
      }
      return;
    }

    if (this.activeTool === 'cursor' && !this.isDraggingAnchor && !this.isDraggingWholeDrawing) {
      const hit = this.drawingEngine.hitTest(x, y, converters);
      this.isHoveringDrawing = !!hit.drawingId;
      if (hit.drawingId !== this.drawingEngine.hoveredDrawingId) {
        this.drawingEngine.hoveredDrawingId = hit.drawingId;
        this.requestOverlayRepaint();
      }
    }
  }

  public onCanvasMouseUp(): void {
    if (this.isDraggingAnchor || this.isDraggingWholeDrawing) {
      this.isDraggingAnchor = false;
      this.isDraggingWholeDrawing = false;
      this.activeAnchorIndex = null;
      this.dragStartMouse = null;
      this.dragStartAnchors = [];
      this.drawingEngine.recordState();
      this.saveDrawings();
      this.updateUndoRedoStatus();
    }
  }

  public onChartContextMenu(event: MouseEvent): void {
    event.preventDefault();
    if (!this.drawingCanvasRef) return;
    const rect = this.drawingCanvasRef.nativeElement.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const price = this.getConverters().yToPrice(y);
    this.contextMenuPos = { x: event.clientX - rect.left, y };
    this.contextMenuPrice = price !== null ? price : (this.currentOHLC?.close || 0);
    this.contextMenuFormattedPrice = this.contextMenuPrice.toFixed(2);
    this.isContextMenuOpen = true;
    this.cdr.detectChanges();
  }

  public onContextMenuAddHorizontalLine(): void {
    this.isContextMenuOpen = false;
    const time = this.baseCandles.length > 0 ? this.baseCandles[this.baseCandles.length - 1].time : Math.floor(Date.now() / 1000);
    const newDrawing: DrawingItem = {
      id: 'hline_' + Date.now(),
      type: 'horizontal_line',
      anchors: [{ time, price: this.contextMenuPrice }],
      properties: this.drawingEngine.createDefaultProperties('horizontal_line'),
      isLocked: false,
      isVisible: true,
      symbol: this.selectedSymbol,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    this.drawingEngine.drawings.push(newDrawing);
    this.drawingEngine.recordState();
    this.saveDrawings();
    this.updateUndoRedoStatus();
    this.requestOverlayRepaint();
  }

  public onContextMenuCopyPrice(): void {
    this.isContextMenuOpen = false;
    try {
      navigator.clipboard?.writeText(this.contextMenuFormattedPrice);
      this.toastr.info(`Copied ${this.contextMenuFormattedPrice}`, 'Price Copied');
    } catch (e) {}
  }

  public deselectDrawing(): void {
    this.selectedItem = null;
    this.drawingEngine.selectedDrawingId = null;
    this.isHoveringDrawing = false;
    this.requestOverlayRepaint();
    this.cdr.detectChanges();
  }

  public deleteSelectedDrawing(): void {
    if (!this.selectedItem) return;
    const id = this.selectedItem.id;
    this.drawingEngine.drawings = this.drawingEngine.drawings.filter(d => d.id !== id);
    this.drawingEngine.recordState();
    this.selectedItem = null;
    this.drawingEngine.selectedDrawingId = null;
    this.saveDrawings();
    this.updateUndoRedoStatus();
    this.requestOverlayRepaint();
  }

  public duplicateSelectedDrawing(): void {
    if (!this.selectedItem) return;
    const original = this.selectedItem;
    const clone: DrawingItem = {
      id: 'draw_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      type: original.type,
      anchors: original.anchors.map(a => ({ time: a.time + 7200, price: a.price })),
      properties: JSON.parse(JSON.stringify(original.properties)),
      isLocked: false,
      isVisible: true,
      symbol: original.symbol,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    this.drawingEngine.drawings.push(clone);
    this.drawingEngine.recordState();
    this.drawingEngine.selectedDrawingId = clone.id;
    this.selectedItem = clone;
    this.saveDrawings();
    this.updateUndoRedoStatus();
    this.requestOverlayRepaint();
  }

  public flipPositionDirection(): void {
    if (!this.selectedItem) return;
    const item = this.selectedItem;
    if (item.type !== 'long_position' && item.type !== 'short_position') return;
    const entryPrice = item.anchors[0].price;
    const targetPrice = item.anchors[1]?.price || entryPrice;
    const stopPrice = item.anchors[2]?.price || (entryPrice - (targetPrice - entryPrice) / 2);
    const targetDelta = Math.abs(targetPrice - entryPrice);
    const stopDelta = Math.abs(stopPrice - entryPrice);

    if (item.type === 'long_position') {
      item.type = 'short_position';
      item.properties.color = DrawingEngineService.COLOR_CORAL;
      item.anchors[1].price = +(entryPrice - targetDelta).toFixed(4);
      if (item.anchors[2]) item.anchors[2].price = +(entryPrice + stopDelta).toFixed(4);
    } else {
      item.type = 'long_position';
      item.properties.color = DrawingEngineService.COLOR_EMERALD;
      item.anchors[1].price = +(entryPrice + targetDelta).toFixed(4);
      if (item.anchors[2]) item.anchors[2].price = +(entryPrice - stopDelta).toFixed(4);
    }
    item.updatedAt = Date.now();
    this.drawingEngine.recordState();
    this.saveDrawings();
    this.updateUndoRedoStatus();
    this.requestOverlayRepaint();
  }

  public onUndo(): void {
    this.drawingEngine.undo();
    this.selectedItem = null;
    this.updateUndoRedoStatus();
    this.saveDrawings();
    this.requestOverlayRepaint();
  }

  public onRedo(): void {
    this.drawingEngine.redo();
    this.selectedItem = null;
    this.updateUndoRedoStatus();
    this.saveDrawings();
    this.requestOverlayRepaint();
  }

  public onClearAll(): void {
    if (confirm('Clear all technical drawings from this chart?')) {
      this.drawingEngine.setDrawings([]);
      this.selectedItem = null;
      this.drawingStorage.clearDrawings(this.selectedSymbol);
      this.updateUndoRedoStatus();
      this.requestOverlayRepaint();
    }
  }

  public confirmClearDrawings(): void {
    if (confirm('Are you sure you want to clear all drawings?')) {
      this.drawingEngine.setDrawings([]);
      this.selectedItem = null;
      this.drawingStorage.clearDrawings(this.selectedSymbol);
      this.updateUndoRedoStatus();
      this.requestOverlayRepaint();
    }
  }

  public confirmClearAiOverlays(): void {
    if (confirm('Are you sure you want to clear all AI overlays?')) {
      this.showAiTargetLines = false;
      this.showAiSmcOverlays = false;
      this.updateAiTargetChartLines();
      this.updateAiSmcOverlays();
      this.requestOverlayRepaint();
    }
  }

  public confirmClearAllVisuals(): void {
    if (confirm('Are you sure you want to clear all drawings, AI overlays, and indicator visuals?')) {
      this.drawingEngine.setDrawings([]);
      this.selectedItem = null;
      this.drawingStorage.clearDrawings(this.selectedSymbol);
      this.showAiTargetLines = false;
      this.showAiSmcOverlays = false;
      this.updateAiTargetChartLines();
      this.updateAiSmcOverlays();
      this.clearIndicators();
      this.updateUndoRedoStatus();
      this.requestOverlayRepaint();
    }
  }

  public saveDrawings(): void {
    this.drawingStorage.saveDrawings(this.selectedSymbol, this.drawingEngine.drawings);
  }

  public onDrawingPropertyChanged(): void {
    this.saveDrawings();
    this.requestOverlayRepaint();
  }

  private loadSavedDrawings(): void {
    const saved = this.drawingStorage.loadDrawings(this.selectedSymbol);
    this.drawingEngine.setDrawings(saved);
    this.updateUndoRedoStatus();
    this.requestOverlayRepaint();
  }

  private updateUndoRedoStatus(): void {
    this.canUndo = this.drawingEngine.canUndo();
    this.canRedo = this.drawingEngine.canRedo();
  }

  private setupResizeObserver(): void {
    if (!this.chartContainerRef) return;
    this.resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0 && this.chart) {
          this.chart.resize(width, height);
          this.requestOverlayRepaint();
        }
      }
    });
    this.resizeObserver.observe(this.chartContainerRef.nativeElement);
    if (this.chartContainerRef.nativeElement.parentElement) {
      this.resizeObserver.observe(this.chartContainerRef.nativeElement.parentElement);
    }
  }

  @HostListener('window:resize')
  public onWindowResize(): void {
    if (!this.chart || !this.chartContainerRef) return;
    const container = this.chartContainerRef.nativeElement;
    const w = container.clientWidth || container.parentElement?.clientWidth || 800;
    const h = container.clientHeight || container.parentElement?.clientHeight || 560;
    if (w > 0 && h > 0) {
      this.chart.resize(w, h);
      this.requestOverlayRepaint();
    }
  }

  @HostListener('window:keydown', ['$event'])
  public onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    if (event.key === 'Escape') {
      if (this.isContextMenuOpen) {
        this.isContextMenuOpen = false;
        this.cdr.detectChanges();
      } else if (this.drawingEngine.inProgressDrawing) {
        this.drawingEngine.inProgressDrawing = null;
        this.activeTool = 'cursor';
        this.requestOverlayRepaint();
      } else if (this.selectedItem) {
        this.selectedItem = null;
        this.drawingEngine.selectedDrawingId = null;
        this.requestOverlayRepaint();
      } else if (this.showSettingsPanel) {
        this.showSettingsPanel = false;
      } else if (this.isFullscreen) {
        this.exitFullscreen();
      }
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.selectedItem) {
        this.deleteSelectedDrawing();
      }
    } else if (event.ctrlKey && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      this.onUndo();
    } else if (event.ctrlKey && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      this.onRedo();
    } else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      const k = event.key.toLowerCase();
      if (k === 'v') this.onToolSelected('cursor');
      else if (k === 'l') this.onToolSelected('long_position');
      else if (k === 's') this.onToolSelected('short_position');
      else if (k === 't') this.onToolSelected('trendline');
      else if (k === 'h') this.onToolSelected('horizontal_line');
      else if (k === 'f') this.onToolSelected('fib_retracement');
      else if (k === 'r') this.onToolSelected('rectangle');
      else if (k === 'm') this.onToolSelected('measure_ruler');
    }
  }

  public toggleFullscreen(): void {
    if (!this.isFullscreen) {
      this.isFullscreen = true;
      document.body.classList.add('chart-fullscreen-active');
      const docEl = document.documentElement as any;
      const reqFn = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
      if (reqFn && !document.fullscreenElement) {
        try { reqFn.call(docEl).catch(() => {}); } catch (e) {}
      }
      setTimeout(() => { window.dispatchEvent(new Event('resize')); this.cdr.detectChanges(); }, 150);
    } else {
      this.exitFullscreen(true);
    }
  }

  public exitFullscreen(triggerNativeExit: boolean = true): void {
    this.isFullscreen = false;
    document.body.classList.remove('chart-fullscreen-active');
    if (triggerNativeExit) {
      const doc = document as any;
      const exitFn = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen || doc.msExitFullscreen;
      if (exitFn && (doc.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement)) {
        try { exitFn.call(doc).catch(() => {}); } catch (e) {}
      }
    }
    setTimeout(() => { window.dispatchEvent(new Event('resize')); this.cdr.detectChanges(); }, 150);
  }
}
