import { OrderFlowService, AggressorTick } from './orderflow.service';
import { CandleBar } from '../../../utils/chart-data.service';

describe('OrderFlowService (Phase 3 Volume Analysis)', () => {
  let service: OrderFlowService;

  beforeEach(() => {
    service = new OrderFlowService();
  });

  const createTestCandles = (count: number, basePrice: number, baseVolume: number): CandleBar[] => {
    const list: CandleBar[] = [];
    const startTs = 1700000000;
    for (let i = 0; i < count; i++) {
      const p = basePrice + (i * 2);
      list.push({
        time: startTs + (i * 900),
        open: p,
        high: p + 3,
        low: p - 2,
        close: p + 1,
        volume: baseVolume
      });
    }
    return list;
  };

  it('should correctly classify Real Crypto volume vs OTC Forex tick volume', () => {
    expect(service.classifyVolumeType('BINANCE:BTCUSDT')).toBe('REAL');
    expect(service.classifyVolumeType('ETHUSDT')).toBe('REAL');
    expect(service.classifyVolumeType('OANDA:XAUUSD')).toBe('TICK');
    expect(service.classifyVolumeType('FX:EURUSD')).toBe('TICK');
  });

  it('should calculate 70-bucket VRVP and locate Point of Control (POC)', () => {
    const candles = createTestCandles(10, 2000, 100);
    // Give middle candle 5x more volume to create a distinct POC peak
    candles[4].volume = 500;

    const result = service.calculateVRVP(candles, 70, 0.70, 'XAUUSD');
    expect(result).not.toBeNull();
    if (!result) return;

    expect(result.bucketsCount).toBe(70);
    expect(result.bins.length).toBe(70);
    expect(result.totalVolume).toBe(1400); // 9 * 100 + 500
    expect(result.pocPrice).toBeGreaterThan(candles[3].low);
    expect(result.pocPrice).toBeLessThan(candles[5].high);
    expect(result.vahPrice).toBeGreaterThanOrEqual(result.valPrice);
    expect(result.volumeClassification).toBe('TICK');
  });

  it('should never manufacture volume when volume is 0 or undefined', () => {
    const candles: CandleBar[] = [
      { time: 1700000000, open: 100, high: 105, low: 95, close: 102, volume: 0 },
      { time: 1700000900, open: 102, high: 106, low: 98, close: 104, volume: undefined as any }
    ];

    const result = service.calculateVRVP(candles, 20, 0.70);
    // With 0 total volume, should return null rather than fabricating fake 100 volume
    expect(result).toBeNull();
  });

  it('should calculate VWAP and Anchored VWAP with standard deviation bands', () => {
    const candles = createTestCandles(5, 100, 200);
    const vwapList = service.calculateVWAP(candles);

    expect(vwapList.length).toBe(5);
    expect(vwapList[0].vwap).toBeCloseTo((candles[0].high + candles[0].low + candles[0].close) / 3, 2);
    expect(vwapList[4].upperBand1).toBeGreaterThan(vwapList[4].vwap);
    expect(vwapList[4].lowerBand1).toBeLessThan(vwapList[4].vwap);

    // Anchored VWAP from 3rd candle forward
    const anchorTime = candles[2].time;
    const anchored = service.calculateAnchoredVWAP(candles, anchorTime);
    expect(anchored.length).toBe(3);
    expect(anchored[0].timestamp).toBe(anchorTime);
  });

  it('should refuse to manufacture volume delta from plain OHLCV', () => {
    const limitation = service.getOhlcvDeltaLimitation();
    expect(limitation.isAvailable).toBeFalse();
    expect(limitation.limitationMessage).toContain('Authentic Volume Delta requires tick-level');
  });

  it('should calculate genuine volume delta when real aggressor ticks are provided', () => {
    const ticks: AggressorTick[] = [
      { timestamp: 1700000001, price: 2000.5, volume: 10, side: 'BUY' },
      { timestamp: 1700000002, price: 2000.4, volume: 4, side: 'SELL' },
      { timestamp: 1700000003, price: 2000.6, volume: 15, side: 'BUY' }
    ];

    const result = service.calculateVolumeDeltaFromTicks(ticks);
    expect(result.isAvailable).toBeTrue();
    expect(result.totalBuyVolume).toBe(25);
    expect(result.totalSellVolume).toBe(4);
    expect(result.netDelta).toBe(21);
    expect(result.deltaPoints?.length).toBe(3);
  });
});
