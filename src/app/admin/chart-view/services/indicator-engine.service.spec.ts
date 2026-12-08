import { TestBed } from '@angular/core/testing';
import { IndicatorEngineService } from './indicator-engine.service';
import { CandleBar } from '../../../utils/chart-data.service';
import { IndicatorConfig } from './chart-settings.service';

describe('IndicatorEngineService', () => {
  let service: IndicatorEngineService;

  const mockCandles: CandleBar[] = [
    { time: 100, open: 10, high: 12, low: 9, close: 11 },
    { time: 160, open: 11, high: 14, low: 10, close: 13 },
    { time: 220, open: 13, high: 15, low: 12, close: 14 },
    { time: 280, open: 14, high: 16, low: 13, close: 12 },
    { time: 340, open: 12, high: 17, low: 11, close: 15 }
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(IndicatorEngineService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should compute SMA correctly', () => {
    const config: IndicatorConfig = {
      id: 'sma_3',
      type: 'sma',
      label: 'SMA 3',
      enabled: true,
      period: 3,
      color: '#F59E0B',
      lineWidth: 1
    };

    const result = service.computeSMA(mockCandles, config);
    expect(result.data.length).toBe(3);
    // index 2: (11 + 13 + 14) / 3 = 12.66667
    expect(result.data[0].value).toBeCloseTo(12.66667, 3);
    // index 3: (13 + 14 + 12) / 3 = 13.0
    expect(result.data[1].value).toBe(13.0);
    // index 4: (14 + 12 + 15) / 3 = 13.66667
    expect(result.data[2].value).toBeCloseTo(13.66667, 3);
  });

  it('should compute EMA correctly', () => {
    const config: IndicatorConfig = {
      id: 'ema_3',
      type: 'ema',
      label: 'EMA 3',
      enabled: true,
      period: 3,
      color: '#00D6A3',
      lineWidth: 1
    };

    const result = service.computeEMA(mockCandles, config);
    expect(result.data.length).toBe(3);
    // First value is seed SMA = 12.66667
    expect(result.data[0].value).toBeCloseTo(12.66667, 3);
    // Next: k = 2 / (3 + 1) = 0.5; close = 12; EMA = 12 * 0.5 + 12.66667 * 0.5 = 12.33333
    expect(result.data[1].value).toBeCloseTo(12.33333, 3);
  });

  it('should compute Bollinger Bands correctly', () => {
    const config: IndicatorConfig = {
      id: 'bb_3',
      type: 'bollinger',
      label: 'BB 3',
      enabled: true,
      period: 3,
      stdDev: 2,
      color: '#3B82F6',
      lineWidth: 1
    };

    const result = service.computeBollinger(mockCandles, config);
    expect(result.data.length).toBe(3);
    expect(result.upperData?.length).toBe(3);
    expect(result.lowerData?.length).toBe(3);

    // Upper must be greater than middle, and middle must be greater than lower
    for (let i = 0; i < result.data.length; i++) {
      const mid = result.data[i].value;
      const up = result.upperData![i].value;
      const low = result.lowerData![i].value;
      expect(up).toBeGreaterThanOrEqual(mid);
      expect(mid).toBeGreaterThanOrEqual(low);
    }
  });

  it('should return empty list when given empty candle array', () => {
    const configs: IndicatorConfig[] = [
      { id: 'sma_20', type: 'sma', label: 'SMA', enabled: true, period: 20, color: '#F59E0B', lineWidth: 1 }
    ];
    const result = service.computeAll([], configs);
    expect(result).toEqual([]);
  });
});
