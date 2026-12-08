import { TestBed } from '@angular/core/testing';
import { ChartDataService, CandleBar } from './chart-data.service';

describe('ChartDataService', () => {
  let service: ChartDataService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ChartDataService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should validate standard compliant candle bar', () => {
    const valid: CandleBar = { time: 1000, open: 2700, high: 2710, low: 2695, close: 2705, volume: 120 };
    expect(service.isValidCandle(valid)).toBeTrue();
  });

  it('should reject invalid candles with inverted high/low or negative prices', () => {
    expect(service.isValidCandle({ time: 1000, open: 2700, high: 2690, low: 2695, close: 2700 })).toBeFalse(); // high < low
    expect(service.isValidCandle({ time: 1000, open: 2700, high: 2710, low: 2705, close: 2700 })).toBeFalse(); // low > open
    expect(service.isValidCandle({ time: 1000, open: -10, high: 2710, low: 2695, close: 2700 })).toBeFalse();  // negative price
    expect(service.isValidCandle({ time: 0, open: 2700, high: 2710, low: 2695, close: 2700 })).toBeFalse();    // invalid timestamp
  });

  it('should sanitize, sort ascending, and deduplicate identical timestamps', () => {
    const unsorted: CandleBar[] = [
      { time: 1060, open: 2705, high: 2715, low: 2700, close: 2710 },
      { time: 1000, open: 2700, high: 2708, low: 2698, close: 2705 },
      { time: 1000, open: 2700, high: 2712, low: 2698, close: 2709 } // Duplicate, should overwrite previous
    ];

    const result = service.sanitizeCandles(unsorted);
    expect(result.length).toBe(2);
    expect(result[0].time).toBe(1000);
    expect(result[0].close).toBe(2709); // Overwritten with latest
    expect(result[1].time).toBe(1060);
  });

  it('should accurately aggregate five 1m candles into one 5m candle', () => {
    const baseCandles: CandleBar[] = [
      { time: 300, open: 100, high: 105, low: 98,  close: 102, volume: 10 },
      { time: 360, open: 102, high: 108, low: 101, close: 107, volume: 20 },
      { time: 420, open: 107, high: 109, low: 104, close: 106, volume: 15 },
      { time: 480, open: 106, high: 107, low: 95,  close: 99,  volume: 25 },
      { time: 540, open: 99,  high: 103, low: 97,  close: 101, volume: 30 }
    ];

    const m5 = service.aggregateCandles(baseCandles, '5m');
    expect(m5.length).toBe(1);
    expect(m5[0].time).toBe(300);
    expect(m5[0].open).toBe(100);       // First bar open
    expect(m5[0].high).toBe(109);       // Max high across bucket
    expect(m5[0].low).toBe(95);         // Min low across bucket
    expect(m5[0].close).toBe(101);      // Last bar close
    expect(m5[0].volume).toBe(100);     // 10 + 20 + 15 + 25 + 30
  });

  it('should generate deterministic benchmark dataset with expected length and valid candles', () => {
    const benchmark = service.getBenchmark1mCandles('XAUUSD', 200);
    expect(benchmark.length).toBe(200);
    expect(service.isValidCandle(benchmark[0])).toBeTrue();
    expect(benchmark[0].time).toBeLessThan(benchmark[199].time);
  });

  it('should format symbols for Twelve Data provider (e.g. XAUUSD -> XAU/USD)', () => {
    expect(service.formatSymbolForTwelveData('XAUUSD')).toBe('XAU/USD');
    expect(service.formatSymbolForTwelveData('EURUSD')).toBe('EUR/USD');
    expect(service.formatSymbolForTwelveData('XAU/USD')).toBe('XAU/USD');
    expect(service.formatSymbolForTwelveData('US30')).toBe('US30');
  });

  it('should map internal timeframes to Twelve Data intervals', () => {
    expect(service.mapTimeframeToTwelveData('1m')).toBe('1min');
    expect(service.mapTimeframeToTwelveData('5m')).toBe('5min');
    expect(service.mapTimeframeToTwelveData('15m')).toBe('15min');
    expect(service.mapTimeframeToTwelveData('1h')).toBe('1h');
    expect(service.mapTimeframeToTwelveData('1d')).toBe('1day');
  });

  it('should detect unconfigured API state gracefully', async () => {
    localStorage.removeItem('mytradelab_market_data_api_config');
    localStorage.removeItem('TWELVE_DATA_API_KEY');
    delete (window as any).TWELVE_DATA_API_KEY;
    delete (window as any).__env;

    const res = await service.fetchFromApi('XAUUSD', '1m');
    expect(res.isConfigured).toBeFalse();
    expect(res.success).toBeFalse();
    expect(res.candles.length).toBe(0);
    expect(res.errorMessage).toContain('not configured');
  });

  it('should parse Twelve Data JSON payload format (descending values array)', async () => {
    const mockPayload = {
      meta: { symbol: 'XAU/USD', interval: '1min' },
      status: 'ok',
      values: [
        { datetime: '2026-10-28 12:01:00', open: '2745.0', high: '2746.5', low: '2744.5', close: '2746.0', volume: '150' },
        { datetime: '2026-10-28 12:00:00', open: '2744.0', high: '2745.5', low: '2743.5', close: '2745.0', volume: '120' }
      ]
    };

    service.saveMarketDataApiConfig({
      apiUrl: 'https://api.twelvedata.com/time_series',
      apiKey: 'test-token',
      enabled: true
    });

    const originalFetch = window.fetch;
    window.fetch = jasmine.createSpy('fetch').and.returnValue(
      Promise.resolve(new Response(JSON.stringify(mockPayload), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    );

    try {
      const res = await service.fetchFromApi('XAUUSD', '1m');
      expect(res.isConfigured).toBeTrue();
      expect(res.success).toBeTrue();
      expect(res.candles.length).toBe(2);
      // Confirms sorting ascending: 12:00 before 12:01
      expect(res.candles[0].time).toBeLessThan(res.candles[1].time);
      expect(res.candles[0].open).toBe(2744.0);
      expect(res.candles[1].close).toBe(2746.0);
    } finally {
      window.fetch = originalFetch;
      service.saveMarketDataApiConfig(null);
    }
  });

  it('should handle Twelve Data provider error responses gracefully', async () => {
    const errorPayload = {
      status: 'error',
      code: 401,
      message: 'Invalid API key. Please check your credentials.'
    };

    service.saveMarketDataApiConfig({
      apiUrl: 'https://api.twelvedata.com/time_series',
      apiKey: 'invalid-key',
      enabled: true
    });

    const originalFetch = window.fetch;
    window.fetch = jasmine.createSpy('fetch').and.returnValue(
      Promise.resolve(new Response(JSON.stringify(errorPayload), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    );

    try {
      const res = await service.fetchFromApi('XAUUSD', '1m');
      expect(res.isConfigured).toBeTrue();
      expect(res.success).toBeFalse();
      expect(res.candles.length).toBe(0);
      expect(res.errorMessage).toContain('Invalid API key');
    } finally {
      window.fetch = originalFetch;
      service.saveMarketDataApiConfig(null);
    }
  });
});
