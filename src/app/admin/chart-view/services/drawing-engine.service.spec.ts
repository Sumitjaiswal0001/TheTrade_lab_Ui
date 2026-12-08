import { TestBed } from '@angular/core/testing';
import { DrawingEngineService, AnchorPoint, DrawingItem } from './drawing-engine.service';

describe('DrawingEngineService', () => {
  let service: DrawingEngineService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(DrawingEngineService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should calculate Fibonacci Retracement levels accurately', () => {
    const a1: AnchorPoint = { time: 1000, price: 100 };
    const a2: AnchorPoint = { time: 2000, price: 200 };

    const levels = service.calculateFibRetracement(a1, a2, DrawingEngineService.DEFAULT_FIB_LEVELS);
    expect(levels.length).toBe(8);

    const f50 = levels.find(l => l.ratio === 0.5);
    expect(f50?.price).toBe(150.0);

    const f618 = levels.find(l => l.ratio === 0.618);
    expect(f618?.price).toBe(161.8);
  });

  it('should compute long position Risk/Reward ratio and percentages', () => {
    // Entry: 2700, Target: 2750 (+50 reward), Stop: 2680 (-20 risk) -> R:R = 50 / 20 = 2.50R
    const metrics = DrawingEngineService.calculatePositionMetrics(2700, 2750, 2680, true, 'XAUUSD', 10000, 1.0, 1.0);

    expect(metrics.rewardDistance).toBe(50.0);
    expect(metrics.riskDistance).toBe(20.0);
    expect(metrics.rrRatio).toBe(2.50);
    expect(metrics.monetaryRisk).toBe(2000.0);
    expect(metrics.monetaryReward).toBe(5000.0);
  });

  it('should compute short position Risk/Reward ratio accurately', () => {
    // Entry: 2740, Target: 2700 (+40 reward), Stop: 2760 (-20 risk) -> R:R = 40 / 20 = 2.00R
    const metrics = DrawingEngineService.calculatePositionMetrics(2740, 2700, 2760, false);

    expect(metrics.rewardDistance).toBe(40.0);
    expect(metrics.riskDistance).toBe(20.0);
    expect(metrics.rrRatio).toBe(2.00);
  });

  it('should compute ruler measurement metrics', () => {
    const a1: AnchorPoint = { time: 1000, price: 100 };
    const a2: AnchorPoint = { time: 1300, price: 105 };

    const m = service.calculateMeasurement(a1, a2, 60);
    expect(m.priceDiff).toBe(5.0);
    expect(m.percentDiff).toBe(5.0);
    expect(m.durationSeconds).toBe(300);
    expect(m.barCount).toBe(5);
  });

  it('should push snapshots to undo stack and restore state on undo', () => {
    const d1: DrawingItem = {
      id: 'd1',
      type: 'trendline',
      anchors: [{ time: 100, price: 50 }, { time: 200, price: 60 }],
      properties: service.createDefaultProperties('trendline'),
      isLocked: false,
      isVisible: true,
      symbol: 'XAUUSD',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    service.setDrawings([d1]);
    expect(service.drawings.length).toBe(1);

    // Add another item
    const d2: DrawingItem = { ...d1, id: 'd2' };
    service.drawings.push(d2);
    service.recordState();
    expect(service.drawings.length).toBe(2);
    expect(service.canUndo()).toBeTrue();

    // Undo should revert to 1 item
    service.undo();
    expect(service.drawings.length).toBe(1);
    expect(service.drawings[0].id).toBe('d1');
    expect(service.canRedo()).toBeTrue();

    // Redo should revert to 2 items
    service.redo();
    expect(service.drawings.length).toBe(2);
  });
});
