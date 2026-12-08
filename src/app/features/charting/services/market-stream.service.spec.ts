import { TestBed } from '@angular/core/testing';
import { take } from 'rxjs/operators';
import { MarketStreamService, StreamConfig } from './market-stream.service';
import { ChartDataService, CandleBar } from '../../../utils/chart-data.service';

describe('MarketStreamService', () => {
  let service: MarketStreamService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MarketStreamService, ChartDataService]
    });
    service = TestBed.inject(MarketStreamService);
  });

  afterEach(() => {
    service.disconnect();
  });

  it('should initialize with DISCONNECTED status', () => {
    expect(service.currentStatus).toBe('DISCONNECTED');
    expect(service.isConnected).toBeFalse();
  });

  it('should connect to mock stream and emit SIMULATED status', (done) => {
    const config: StreamConfig = {
      provider: 'mock',
      symbol: 'XAUUSD',
      timeframe: '1m'
    };

    service.connect(config);
    service.connectionStatus$.pipe(take(2)).subscribe((status) => {
      if (status === 'SIMULATED') {
        expect(service.isConnected).toBeTrue();
        expect(service.isSimulated).toBeTrue();
        expect(service.isLive).toBeFalse();
        done();
      }
    });
  });

  it('should normalize Twelve Data price tick to CandleBar', () => {
    const config: StreamConfig = {
      provider: 'twelvedata',
      symbol: 'XAUUSD',
      timeframe: '1m'
    };

    const raw = {
      event: 'price',
      symbol: 'XAUUSD',
      price: 2735.5,
      timestamp: 1730000000000
    };

    const candle = service.normalizeMessageToCandle(raw, config);
    expect(candle).not.toBeNull();
    expect(candle?.open).toBe(2735.5);
    expect(candle?.close).toBe(2735.5);
    expect(candle?.time).toBe(1730000000);
  });

  it('should normalize MT5 local companion message to CandleBar', () => {
    const config: StreamConfig = {
      provider: 'mt5_local',
      symbol: 'EURUSD',
      timeframe: '5m'
    };

    const raw = {
      symbol: 'EURUSD',
      timeframe: '5m',
      time: 1730000300,
      open: 1.0825,
      high: 1.0830,
      low: 1.0820,
      close: 1.0828,
      volume: 120
    };

    const candle = service.normalizeMessageToCandle(raw, config);
    expect(candle).not.toBeNull();
    expect(candle?.open).toBe(1.0825);
    expect(candle?.high).toBe(1.0830);
    expect(candle?.low).toBe(1.0820);
    expect(candle?.close).toBe(1.0828);
    expect(candle?.volume).toBe(120);
  });

  it('should detect gaps when incoming timestamp exceeds threshold', (done) => {
    const config: StreamConfig = {
      provider: 'twelvedata',
      symbol: 'XAUUSD',
      timeframe: '1m' // 60s step
    };

    const bar1: CandleBar = { time: 1000, open: 100, high: 101, low: 99, close: 100 };
    service.setBaselineBar(bar1);

    service.gapDetected$.pipe(take(1)).subscribe((gap) => {
      expect(gap.expectedTime).toBe(1060);
      expect(gap.actualTime).toBe(1200);
      expect(gap.missingSeconds).toBe(140);
      done();
    });

    // Bar 2 arrives 200s later (gap of > 90s)
    const rawGapBar = {
      time: 1200,
      open: 101,
      high: 102,
      low: 100,
      close: 101
    };

    (service as any).handleIncomingRawMessage(rawGapBar, config);
  });

  it('should normalize Twelve Data price tick with 10-digit epoch seconds', () => {
    const config: StreamConfig = {
      provider: 'twelvedata',
      symbol: 'XAUUSD',
      timeframe: '1m'
    };

    const raw = {
      event: 'price',
      symbol: 'XAUUSD',
      price: 2735.5,
      timestamp: 1730000000 // 10 digits
    };

    const candle = service.normalizeMessageToCandle(raw, config);
    expect(candle).not.toBeNull();
    expect(candle?.open).toBe(2735.5);
    expect(candle?.close).toBe(2735.5);
    expect(candle?.time).toBe(1730000000);
  });

  it('should normalize Twelve Data tick with bid/ask midpoint if price is omitted', () => {
    const config: StreamConfig = {
      provider: 'twelvedata',
      symbol: 'EUR/USD',
      timeframe: '1m'
    };

    const raw = {
      event: 'price',
      symbol: 'EUR/USD',
      bid: 1.0850,
      ask: 1.0852,
      timestamp: 1730000000
    };

    const candle = service.normalizeMessageToCandle(raw, config);
    expect(candle).not.toBeNull();
    expect(candle?.close).toBe(1.0851);
    expect(candle?.time).toBe(1730000000);
  });

  it('should normalize MT5 local companion tick message to CandleBar', () => {
    const config: StreamConfig = {
      provider: 'mt5_local',
      symbol: 'XAUUSD',
      timeframe: '1m'
    };

    const raw = {
      symbol: 'XAUUSD',
      price: 2736.25,
      volume: 5,
      time: 1730000100
    };

    const candle = service.normalizeMessageToCandle(raw, config);
    expect(candle).not.toBeNull();
    expect(candle?.open).toBe(2736.25);
    expect(candle?.close).toBe(2736.25);
    expect(candle?.high).toBe(2736.25);
    expect(candle?.low).toBe(2736.25);
    expect(candle?.volume).toBe(5);
    expect(candle?.time).toBe(1730000100);
  });

  it('should normalize MT5 PascalCase bar message to CandleBar', () => {
    const config: StreamConfig = {
      provider: 'mt5_local',
      symbol: 'EURUSD',
      timeframe: '15m'
    };

    const raw = {
      Symbol: 'EURUSD',
      Time: 1730000900,
      Open: 1.0810,
      High: 1.0840,
      Low: 1.0805,
      Close: 1.0835,
      Volume: 250
    };

    const candle = service.normalizeMessageToCandle(raw, config);
    expect(candle).not.toBeNull();
    expect(candle?.open).toBe(1.0810);
    expect(candle?.high).toBe(1.0840);
    expect(candle?.low).toBe(1.0805);
    expect(candle?.close).toBe(1.0835);
    expect(candle?.volume).toBe(250);
  });

  it('should expose activeProvider getter', () => {
    expect(service.activeProvider).toBeNull();
    service.connect({ provider: 'mock', symbol: 'BTCUSD', timeframe: '1m' });
    expect(service.activeProvider).toBe('mock');
  });

  it('should format forex symbols with slash for Twelve Data', () => {
    expect(service.formatSymbolForTwelveData('EURUSD')).toBe('EUR/USD');
    expect(service.formatSymbolForTwelveData('XAUUSD')).toBe('XAU/USD');
    expect(service.formatSymbolForTwelveData('EUR/USD')).toBe('EUR/USD');
    expect(service.formatSymbolForTwelveData('AAPL')).toBe('AAPL');
  });

  it('should handle provider auth errors and stop reconnect loop', () => {
    const config: StreamConfig = {
      provider: 'twelvedata',
      symbol: 'XAUUSD',
      timeframe: '1m',
      apiKey: 'invalid_key'
    };

    const errorEvent = {
      event: 'error',
      code: 401,
      message: 'Invalid API key provided'
    };

    let capturedError = '';
    service.streamError$.subscribe((err) => (capturedError = err));

    (service as any).handleIncomingRawMessage(errorEvent, config);

    expect(service.currentStatus).toBe('ERROR');
    expect(capturedError).toContain('Invalid API key');
    expect((service as any).isExplicitlyStopped).toBeTrue();
  });

  it('should transition to LIVE only when valid incoming market data arrives from real provider', () => {
    const config: StreamConfig = {
      provider: 'twelvedata',
      symbol: 'XAUUSD',
      timeframe: '1m',
      apiKey: 'valid_test_key'
    };

    // Initially status subject can be manually set to CONNECTED to simulate onopen
    (service as any).statusSubject.next('CONNECTED');
    (service as any).currentConfig = config;
    expect(service.currentStatus).toBe('CONNECTED');
    expect(service.isLive).toBeFalse();

    // Now valid tick arrives
    const validTick = {
      event: 'price',
      symbol: 'XAU/USD',
      price: 2735.8,
      timestamp: 1730000000
    };

    (service as any).handleIncomingRawMessage(validTick, config);
    expect(service.currentStatus).toBe('LIVE');
    expect(service.isLive).toBeTrue();
    expect(service.lastUpdateTime).not.toBeNull();
  });

  it('should cleanly disconnect and reset status to DISCONNECTED', () => {
    service.connect({ provider: 'mock', symbol: 'BTCUSD', timeframe: '1m' });
    expect(service.currentStatus).toBe('SIMULATED');

    service.disconnect();
    expect(service.currentStatus).toBe('DISCONNECTED');
    expect(service.isConnected).toBeFalse();
  });
});
