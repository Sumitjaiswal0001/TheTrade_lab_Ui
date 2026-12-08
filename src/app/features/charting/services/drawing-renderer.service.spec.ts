import { TestBed } from '@angular/core/testing';
import { DrawingRendererService } from './drawing-renderer.service';
import { ToolType, PointAnchor } from '../models/drawing-tool.models';

describe('DrawingRendererService', () => {
  let service: DrawingRendererService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(DrawingRendererService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should compute Long Position Risk/Reward metrics correctly', () => {
    const entryPrice = 2700.0;
    const targetPrice = 2760.0; // Reward = 60
    const stopPrice = 2680.0;   // Risk = 20
    const metrics = service.computePositionMetrics(entryPrice, targetPrice, stopPrice, true);

    expect(metrics.rewardDistance).toBe(60.0);
    expect(metrics.riskDistance).toBe(20.0);
    expect(metrics.rrRatio).toBe(3.0);
    expect(metrics.rewardPercent).toBeCloseTo(2.22, 2);
  });

  it('should compute Short Position Risk/Reward metrics correctly', () => {
    const entryPrice = 2700.0;
    const targetPrice = 2640.0; // Reward = 60
    const stopPrice = 2720.0;   // Risk = 20
    const metrics = service.computePositionMetrics(entryPrice, targetPrice, stopPrice, false);

    expect(metrics.rewardDistance).toBe(60.0);
    expect(metrics.riskDistance).toBe(20.0);
    expect(metrics.rrRatio).toBe(3.0);
  });

  it('should calculate measurement delta and percentage correctly', () => {
    const a0: PointAnchor = { time: 1000, price: 100.0 };
    const a1: PointAnchor = { time: 1360, price: 110.0 }; // +10 price (+10%), 360s = 6 bars
    const m = service.computeMeasurementMetrics(a0, a1, 60);

    expect(m.priceDiff).toBe(10.0);
    expect(m.percentDiff).toBe(10.0);
    expect(m.barCount).toBe(6);
  });

  it('should calculate Euclidean distance from point to segment', () => {
    // Segment from (0,0) to (10,0)
    // Point at (5, 5) -> distance is 5
    const dist = service.distanceToSegment(5, 5, 0, 0, 10, 0);
    expect(dist).toBe(5);

    // Point before start (-5, 0) -> distance to (0,0) is 5
    const distBefore = service.distanceToSegment(-5, 0, 0, 0, 10, 0);
    expect(distBefore).toBe(5);
  });
});
