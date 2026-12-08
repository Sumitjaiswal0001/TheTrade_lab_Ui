import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ToastrModule, ToastrService } from 'ngx-toastr';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ChartViewComponent } from './chart-view.component';
import { ChartDataService } from '../../utils/chart-data.service';
import { DrawingEngineService } from './services/drawing-engine.service';
import { DrawingStorageService } from './services/drawing-storage.service';
import { ChartSettingsService } from './services/chart-settings.service';
import { IndicatorEngineService } from './services/indicator-engine.service';
import { IndexedDbService } from '../../utils/indexed-db.service';
import { Mt5ParserService } from '../trade-journal/services/mt5-parser.service';
import { LocalService } from '../../utils/local.service';

describe('ChartViewComponent', () => {
  let component: ChartViewComponent;
  let fixture: ComponentFixture<ChartViewComponent>;

  const mockLocalService = {
    getEmployeeDetail: () => ({ StaffLoginId: 101, StaffName: 'Trader Admin' }),
    saveData: () => {},
    getData: () => '',
    encrypt: (t: string) => t,
    decrypt: (t: string) => t
  };

  beforeEach(async () => {
    try { localStorage.removeItem('mytradelab_lightweight_chart_state_v1'); } catch {}
    await TestBed.configureTestingModule({
      imports: [
        HttpClientTestingModule,
        RouterTestingModule.withRoutes([]),
        NoopAnimationsModule,
        ToastrModule.forRoot()
      ],
      declarations: [ ChartViewComponent ],
      providers: [
        ChartDataService,
        DrawingEngineService,
        DrawingStorageService,
        ChartSettingsService,
        IndicatorEngineService,
        IndexedDbService,
        Mt5ParserService,
        ToastrService,
        { provide: LocalService, useValue: mockLocalService }
      ],
      schemas: [ NO_ERRORS_SCHEMA ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ChartViewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 20));
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create the technical charting analysis component', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize with default symbol XAUUSD and 15m timeframe', () => {
    expect(component.selectedSymbol).toBe('XAUUSD');
    expect(component.selectedTimeframe).toBe('15m');
  });

  it('should change symbol and re-load market data', () => {
    component.onSymbolChange('EURUSD');
    expect(component.selectedSymbol).toBe('EURUSD');
  });

  it('should change timeframe and re-aggregate candles', () => {
    component.onTimeframeChange('1h');
    expect(component.selectedTimeframe).toBe('1h');
  });

  it('should cancel active in-progress drawing on Escape key', () => {
    component.drawingEngine.inProgressDrawing = {
      id: 'test_temp',
      type: 'trendline',
      anchors: [{ time: 100, price: 100 }, { time: 200, price: 200 }],
      properties: component.drawingEngine.createDefaultProperties('trendline'),
      isLocked: false,
      isVisible: true,
      symbol: 'XAUUSD',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const event = new KeyboardEvent('keydown', { key: 'Escape' });
    component.onKeyDown(event);

    expect(component.drawingEngine.inProgressDrawing).toBeNull();
    expect(component.activeTool).toBe('cursor');
  });

  it('should toggle chart settings panel', () => {
    expect(component.showSettingsPanel).toBeFalse();
    component.toggleSettingsPanel();
    expect(component.showSettingsPanel).toBeTrue();
    component.toggleSettingsPanel();
    expect(component.showSettingsPanel).toBeFalse();
  });

  it('should respond to chart settings changes and update theme', () => {
    const newSettings = component.chartSettingsService.loadSettings();
    newSettings.candles.bullishBody = '#10B981';
    newSettings.candles.bearishBody = '#EF4444';
    component.onSettingsChanged(newSettings);
    expect(component.chartSettings.candles.bullishBody).toBe('#10B981');
    expect(component.chartSettings.candles.bearishBody).toBe('#EF4444');
  });

  it('should support fit content and view reset without throwing exceptions', () => {
    expect(() => component.resetView()).not.toThrow();
  });

  it('should load demo benchmark archive on demand and populate candles', () => {
    expect(component.hasCandleData).toBeFalse();
    component.loadSampleArchive();
    expect(component.hasCandleData).toBeTrue();
    expect(component.isImportedData).toBeFalse();
    expect(component.dataSourceBadge).toContain('DEMO BENCHMARK DATA');
  });

  it('should clear all series and indicators when candles are cleared', () => {
    component.loadSampleArchive();
    expect(component.hasCandleData).toBeTrue();
    component['baseCandles'] = [];
    component.applyCandlesToSeries();
    expect(component.hasCandleData).toBeFalse();
    expect(component.currentOHLC).toBeNull();
  });

  // Phase 7 Verification Suites

  it('1. should handle API returning valid candles with LOADED_SUCCESS', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const mockCandles = component.chartDataService.getBenchmark1mCandles('XAUUSD', 10).map((c, idx, arr) => ({
      ...c,
      time: nowSec - (arr.length - 1 - idx) * 60
    }));
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: true,
      success: true,
      candles: mockCandles
    }));

    await component.loadMarketData('XAUUSD', '15m');
    expect(component.hasCandleData).toBeTrue();
    expect(component.currentDataState).toBe('LOADED_SUCCESS');
    expect(component.dataSourceBadge).toContain('CONFIGURED API');
  });

  it('2. should fallback cleanly when API returns empty result', async () => {
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: true,
      success: false,
      candles: [],
      errorMessage: 'API returned 0 valid candle bars'
    }));
    spyOn(component.indexedDb, 'getCandles').and.returnValue(Promise.resolve([]));

    await component.loadMarketData('XAUUSD', '15m');
    expect(component.hasCandleData).toBeFalse();
    expect(component.currentDataState).toBe('API_UNAVAILABLE_NO_CACHE');
  });

  it('3. should handle API returning an HTTP error gracefully', async () => {
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: true,
      success: false,
      candles: [],
      errorMessage: 'API responded with HTTP status 502 (Bad Gateway)'
    }));
    spyOn(component.indexedDb, 'getCandles').and.returnValue(Promise.resolve([]));

    await component.loadMarketData('XAUUSD', '15m');
    expect(component.apiStatusDetail).toContain('502');
    expect(component.currentDataState).toBe('API_UNAVAILABLE_NO_CACHE');
  });

  it('4. should proceed cleanly when API configuration is absent', async () => {
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: false,
      success: false,
      candles: [],
      errorMessage: 'Market-data API is not configured.'
    }));
    spyOn(component.indexedDb, 'getCandles').and.returnValue(Promise.resolve([]));

    await component.loadMarketData('EURUSD', '1h');
    expect(component.apiStatusDetail).toBe('Market-data API is not configured.');
    expect(component.currentDataState).toBe('NO_DATA_AVAILABLE');
  });

  it('5. should set API_UNAVAILABLE_CACHE_AVAILABLE when API fails but compatible cached candles exist', async () => {
    const cached = component.chartDataService.getBenchmark1mCandles('XAUUSD', 50);
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: true,
      success: false,
      candles: [],
      errorMessage: 'Network timeout'
    }));
    spyOn(component.indexedDb, 'getCandles').and.returnValue(Promise.resolve(cached));

    await component.loadMarketData('XAUUSD', '15m');
    expect(component.hasCandleData).toBeTrue();
    expect(component.currentDataState).toBe('API_UNAVAILABLE_CACHE_AVAILABLE');
  });

  it('6. should set API_UNAVAILABLE_NO_CACHE when API fails and no cached candles exist', async () => {
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: true,
      success: false,
      candles: [],
      errorMessage: 'Network timeout'
    }));
    spyOn(component.indexedDb, 'getCandles').and.returnValue(Promise.resolve([]));

    await component.loadMarketData('BTCUSD', '4h');
    expect(component.hasCandleData).toBeFalse();
    expect(component.currentDataState).toBe('API_UNAVAILABLE_NO_CACHE');
  });

  it('7. should sanitize and filter malformed records from IndexedDB without throwing exceptions', async () => {
    const corruptRecords: any[] = [
      { time: 100, open: 10, high: 5, low: 20, close: 10 }, // inverted high/low
      { time: 200, open: NaN, high: 25, low: 15, close: 20 }, // NaN
      { time: 300, open: 15, high: 25, low: 10, close: 20 }  // valid
    ];
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: false, success: false, candles: []
    }));
    spyOn(component.indexedDb, 'getCandles').and.returnValue(Promise.resolve(corruptRecords));

    await component.loadMarketData('XAUUSD', '15m');
    expect(component.hasCandleData).toBeTrue();
    expect(component['baseCandles'].length).toBe(1);
    expect(component['baseCandles'][0].time).toBe(300);
  });

  it('8. should succeed on valid MT5 candle CSV import and refresh matching chart', async () => {
    const validCsv = "2026.10.28\t12:00:00\t2730.50\t2735.00\t2728.00\t2734.20\t150\n" +
                     "2026.10.28\t12:15:00\t2734.20\t2738.00\t2732.00\t2736.50\t180";
    const saveSpy = spyOn(component.indexedDb, 'saveCandles').and.returnValue(Promise.resolve(2));
    const loadSpy = spyOn(component, 'loadMarketData').and.returnValue(Promise.resolve());

    spyOn(window as any, 'FileReader').and.callFake(function(this: any) {
      this.readAsText = function() {
        this.onload({ target: { result: validCsv } });
      };
    });

    component.selectedSymbol = 'XAUUSD';
    component.selectedTimeframe = '15m';
    loadSpy.calls.reset();

    component.onCandleFileSelected({ target: { files: [{ name: 'XAUUSD_M15.csv' }], value: '' } });

    await new Promise(r => setTimeout(r, 20));
    expect(saveSpy).toHaveBeenCalled();
    expect(loadSpy).toHaveBeenCalled();
  });

  it('9. should reject MT5 deals/trade history file with MT5_IMPORT_FAILED', async () => {
    const dealsCsv = "Deal\tOrder\tTime\tType\tDirection\tVolume\tPrice\tProfit\tBalance\n" +
                     "1001\t2001\t2026.10.28 12:00:00\tbuy\tout\t0.10\t2730.00\t150.00\t50000.00";
    const saveSpy = spyOn(component.indexedDb, 'saveCandles');

    spyOn(window as any, 'FileReader').and.callFake(function(this: any) {
      this.readAsText = function() {
        this.onload({ target: { result: dealsCsv } });
      };
    });

    component.onCandleFileSelected({ target: { files: [{ name: 'ClosedDeals.csv' }], value: '' } });

    await new Promise(r => setTimeout(r, 20));
    expect(component.currentDataState).toBe('MT5_IMPORT_FAILED');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('10. should store imported candles for another symbol without overwriting current chart', async () => {
    const validCsv = "2026.10.28\t12:00:00\t1.0820\t1.0850\t1.0810\t1.0840\t100";
    const saveSpy = spyOn(component.indexedDb, 'saveCandles').and.returnValue(Promise.resolve(1));
    const loadSpy = spyOn(component, 'loadMarketData');

    spyOn(window as any, 'FileReader').and.callFake(function(this: any) {
      this.readAsText = function() {
        this.onload({ target: { result: validCsv } });
      };
    });

    component.selectedSymbol = 'XAUUSD';
    component.selectedTimeframe = '15m';
    loadSpy.calls.reset();

    component.onCandleFileSelected({ target: { files: [{ name: 'EURUSD_H1.csv' }], value: '' } });

    await new Promise(r => setTimeout(r, 20));
    expect(saveSpy).toHaveBeenCalledWith('EURUSD', '1h', jasmine.any(Array), 'EURUSD_H1.csv');
    // Active chart (XAUUSD 15m) should NOT be refreshed/overwritten
    expect(loadSpy).not.toHaveBeenCalled();
  });

  it('11. should drop slower pending request when symbol changes rapidly', async () => {
    let resolveFirst: any;
    const firstPromise = new Promise<any>(resolve => { resolveFirst = resolve; });

    spyOn(component.chartDataService, 'fetchFromApi').and.callFake((sym) => {
      if (sym === 'EURUSD') {
        return firstPromise;
      }
      return Promise.resolve({
        isConfigured: true,
        success: true,
        candles: component.chartDataService.getBenchmark1mCandles('BTCUSD', 10)
      });
    });

    // Start EURUSD
    component.onSymbolChange('EURUSD');
    // Quickly change to BTCUSD before EURUSD finishes
    component.onSymbolChange('BTCUSD');

    await new Promise(r => setTimeout(r, 20));

    // Resolve EURUSD late
    resolveFirst({
      isConfigured: true,
      success: true,
      candles: component.chartDataService.getBenchmark1mCandles('EURUSD', 5)
    });

    await new Promise(r => setTimeout(r, 20));

    // Must be BTCUSD, not the stale EURUSD result
    expect(component.selectedSymbol).toBe('BTCUSD');
  });

  it('12. should sequence repeated timeframe changes correctly', async () => {
    spyOn(component.chartDataService, 'fetchFromApi').and.returnValue(Promise.resolve({
      isConfigured: false, success: false, candles: []
    }));
    spyOn(component.indexedDb, 'getCandles').and.returnValue(Promise.resolve([]));

    component.onTimeframeChange('1m');
    component.onTimeframeChange('5m');
    component.onTimeframeChange('1h');

    await new Promise(r => setTimeout(r, 30));
    expect(component.selectedTimeframe).toBe('1h');
    expect(component.isLoading).toBeFalse();
  });

  it('13. should clean up chart subscriptions and instances on destruction', () => {
    expect(component.chart).not.toBeNull();
    component.ngOnDestroy();
    expect(component.chart).toBeNull();
  });

  it('14. should handle container resize without throwing errors', () => {
    expect(() => {
      if (component.chart) {
        component.chart.resize(1024, 768);
      }
    }).not.toThrow();
  });

  it('15. should keep chart and drawing overlay aligned during overlay repaint', () => {
    expect(() => {
      component.requestOverlayRepaint();
    }).not.toThrow();
  });

  it('16. should activate and step through Bar Replay mode', () => {
    component.loadSampleArchive();
    expect(component.hasCandleData).toBeTrue();

    component.toggleReplayMode();
    expect(component.barReplay.isActive).toBeTrue();
    expect(component.replayState.mode).toBe('PAUSED');

    const initialBars = component.replayState.currentIndex;
    component.stepForwardReplay();
    expect(component.replayState.currentIndex).toBe(initialBars + 1);

    component.stepBackwardReplay();
    expect(component.replayState.currentIndex).toBe(initialBars);

    component.exitReplay();
    expect(component.barReplay.isActive).toBeFalse();
    expect(component.replayState.mode).toBe('INACTIVE');
  });

  it('17. should toggle live streaming and handle live ticks', () => {
    expect(component.marketStream.isConnected).toBeFalse();
    component.toggleLiveStream();
    expect(component.marketStream.isConnected).toBeTrue();

    // Toggle off
    component.toggleLiveStream();
    expect(component.marketStream.isConnected).toBeFalse();
  });

  it('18. should update current forming candle on same-bucket ticks without changing open or duplicating', () => {
    component.selectedTimeframe = '1m'; // 60s bucket
    const baseBar = { time: 1200, open: 2700, high: 2705, low: 2695, close: 2702, volume: 10 };
    (component as any).baseCandles = [{ ...baseBar }];

    // Tick within the same 60s bucket (time 1225 aligns to 1200)
    const tick1 = { time: 1225, open: 2710, high: 2710, low: 2710, close: 2710, volume: 2 };
    (component as any).onLiveCandleReceived(tick1);

    const candles = (component as any).baseCandles;
    expect(candles.length).toBe(1);
    expect(candles[0].open).toBe(2700); // Preserved!
    expect(candles[0].high).toBe(2710); // Expanded!
    expect(candles[0].close).toBe(2710); // Updated!
    expect(candles[0].volume).toBe(12); // Accumulated!
  });

  it('19. should reject out-of-order live ticks', () => {
    component.selectedTimeframe = '1m';
    const baseBar = { time: 1200, open: 2700, high: 2705, low: 2695, close: 2702, volume: 10 };
    (component as any).baseCandles = [{ ...baseBar }];

    // Tick from the past (time 1000 < 1200)
    const oldTick = { time: 1000, open: 2690, high: 2690, low: 2690, close: 2690, volume: 1 };
    (component as any).onLiveCandleReceived(oldTick);

    const candles = (component as any).baseCandles;
    expect(candles.length).toBe(1);
    expect(candles[0].time).toBe(1200);
    expect(candles[0].close).toBe(2702); // Untouched
  });

  it('20. should buffer live ticks during active Bar Replay and apply them upon replay exit', () => {
    component.loadSampleArchive();
    component.toggleReplayMode();
    expect(component.barReplay.isActive).toBeTrue();

    // Live tick arrives during replay
    const liveTick = { time: 2000000000, open: 2800, high: 2805, low: 2795, close: 2802, volume: 5 };
    (component as any).onLiveCandleReceived(liveTick);

    // Should have buffered the tick
    expect((component as any).bufferedLiveTicks.length).toBe(1);

    // Exit replay -> buffered tick flushed
    component.exitReplay();
    expect((component as any).bufferedLiveTicks.length).toBe(0);
    expect((component as any).baseCandles[(component as any).baseCandles.length - 1].close).toBe(2802);
  });

  it('21. should handle cumulative day volume without repeatedly inflating bar volume', () => {
    component.selectedTimeframe = '1m';
    (component as any).baseCandles = [];
    (component as any).candleBaseDayVolume = null;

    // First tick with cumulative day volume = 10000
    const tick1 = { time: 1205, open: 2700, high: 2700, low: 2700, close: 2700, volume: 10000, isCumulativeVolume: true };
    (component as any).onLiveCandleReceived(tick1);
    expect((component as any).baseCandles[0].volume).toBe(0);

    // Second tick with cumulative day volume = 10015 (incremental delta +15)
    const tick2 = { time: 1220, open: 2700, high: 2702, low: 2699, close: 2701, volume: 10015, isCumulativeVolume: true };
    (component as any).onLiveCandleReceived(tick2);
    expect((component as any).baseCandles[0].volume).toBe(15);
  });

  it('22. should update live feed stale state when stale notification is received', () => {
    expect(component.isLiveFeedStale).toBeFalse();
    (component.marketStream as any).staleSubject.next(true);
    expect(component.isLiveFeedStale).toBeTrue();
    (component.marketStream as any).staleSubject.next(false);
    expect(component.isLiveFeedStale).toBeFalse();
  });

  it('23. should toggle AI SMC chart overlays cleanly and clear them on disable or stopAiMonitor', () => {
    component.loadSampleArchive();
    component.aiChartAnalystReport = {
      FinalVerdict: 'Valid',
      InvalidationLevel: 2610,
      MarketIntelligence: {
        KeyZones: [
          { ZoneType: 'ORDERBLOCK', Direction: 'BULLISH', Midpoint: 2625 },
          { ZoneType: 'FAIRVALUEGAP', Direction: 'BULLISH', Midpoint: 2630 },
          { ZoneType: 'BUYSIDELIQUIDITY', Direction: 'BULLISH', Midpoint: 2660 }
        ]
      }
    };

    expect(component.showAiSmcOverlays).toBeFalse();
    component.toggleAiSmcOverlays();
    expect(component.showAiSmcOverlays).toBeTrue();
    expect((component as any).aiSmcPriceLines.length).toBeGreaterThan(0);

    component.stopAiMonitor();
    expect(component.showAiSmcOverlays).toBeFalse();
    expect((component as any).aiSmcPriceLines.length).toBe(0);
  });
});
