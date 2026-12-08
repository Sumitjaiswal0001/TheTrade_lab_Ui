import { TestBed } from '@angular/core/testing';
import { Mt5ParserService } from './mt5-parser.service';
import { ChartDataService } from '../../../utils/chart-data.service';

describe('Mt5ParserService', () => {
  let service: Mt5ParserService;

  const sampleDealsCsv = `Time,Deal,Symbol,Type,Direction,Volume,Price,Order,Commission,Fee,Swap,Profit,Comment
2026.10.28 10:00:00,1001,XAUUSD,buy,in,0.10,2730.00,5001,-3.50,0.00,0.00,0.00,test entry
2026.10.28 12:30:00,1002,XAUUSD,sell,out,0.10,2740.00,5001,-3.50,0.00,0.00,100.00,test exit
2026.10.28 09:00:00,999,,balance,,0.00,0.00,0,0.00,0.00,0.00,5000.00,Deposit`;

  const sampleBarsCsv = `<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>
2026.10.28\t10:00:00\t2730.00\t2735.00\t2728.00\t2734.00\t150\t0\t10
2026.10.28\t10:01:00\t2734.00\t2738.00\t2733.00\t2736.50\t210\t0\t10`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [Mt5ParserService, ChartDataService]
    });
    service = TestBed.inject(Mt5ParserService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should parse MT5 Deals CSV and pair entry/exit into closed trades', () => {
    const result = service.parseMt5DealsCsv(sampleDealsCsv);
    expect(result.trades.length).toBe(1);
    const trade = result.trades[0];
    expect(trade.symbol).toBe('XAUUSD');
    expect(trade.tradeType).toBe(1); // Buy
    expect(trade.volume).toBe(0.10);
    expect(trade.openPrice).toBe(2730.00);
    expect(trade.closePrice).toBe(2740.00);
    expect(trade.commission).toBe(-7.00); // -3.50 in + -3.50 out
    expect(trade.netProfit).toBe(93.00); // 100.00 profit + -7.00 comm
    expect(trade.ticketId).toContain('1002');
  });

  it('should extract balance adjustments without treating them as trades', () => {
    const result = service.parseMt5DealsCsv(sampleDealsCsv);
    expect(result.adjustments.length).toBe(1);
    expect(result.adjustments[0].type).toBe('deposit');
    expect(result.adjustments[0].amount).toBe(5000.00);
  });

  it('should parse MT5 bar CSV into sanitized CandleBars', () => {
    const candles = service.parseCandlesCsv(sampleBarsCsv);
    expect(candles.length).toBe(2);
    expect(candles[0].open).toBe(2730.00);
    expect(candles[0].high).toBe(2735.00);
    expect(candles[0].low).toBe(2728.00);
    expect(candles[0].close).toBe(2734.00);
    expect(candles[0].volume).toBe(150);
  });
});
