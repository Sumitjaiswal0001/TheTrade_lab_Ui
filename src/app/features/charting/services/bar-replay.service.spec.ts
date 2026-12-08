import { TestBed } from '@angular/core/testing';
import { take } from 'rxjs/operators';
import { BarReplayService } from './bar-replay.service';
import { CandleBar } from '../../../utils/chart-data.service';

describe('BarReplayService', () => {
  let service: BarReplayService;
  let mockDataset: CandleBar[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [BarReplayService]
    });
    service = TestBed.inject(BarReplayService);

    // Create 10 mock bars: time 1000..1900
    mockDataset = [];
    for (let i = 0; i < 10; i++) {
      mockDataset.push({
        time: 1000 + i * 100,
        open: 100 + i,
        high: 105 + i,
        low: 95 + i,
        close: 102 + i,
        volume: 100 + i * 10
      });
    }
  });

  afterEach(() => {
    service.exitReplay();
  });

  it('should initialize with INACTIVE state', () => {
    expect(service.currentMode).toBe('INACTIVE');
    expect(service.isActive).toBeFalse();
  });

  it('should initialize replay with specified cut index', (done) => {
    const success = service.initializeReplay(mockDataset, 4);
    expect(success).toBeTrue();
    expect(service.isActive).toBeTrue();

    service.visibleCandles$.pipe(take(1)).subscribe((candles) => {
      expect(candles.length).toBe(5); // bars 0..4
      expect(candles[candles.length - 1].time).toBe(1400);
      done();
    });
  });

  it('should step forward exactly one bar and emit updated slice', () => {
    service.initializeReplay(mockDataset, 2); // 3 bars visible (0, 1, 2)
    let visibleBars: CandleBar[] = [];
    const sub = service.visibleCandles$.subscribe((c) => (visibleBars = c));

    expect(visibleBars.length).toBe(3);

    const steppedBar = service.stepForward();
    expect(steppedBar).not.toBeNull();
    expect(steppedBar?.time).toBe(1300); // bar index 3
    expect(visibleBars.length).toBe(4);
    sub.unsubscribe();
  });

  it('should step backward exactly one bar', () => {
    service.initializeReplay(mockDataset, 4);
    let visibleBars: CandleBar[] = [];
    const sub = service.visibleCandles$.subscribe((c) => (visibleBars = c));

    expect(visibleBars.length).toBe(5);

    const rewoundBar = service.stepBackward();
    expect(rewoundBar).not.toBeNull();
    expect(rewoundBar?.time).toBe(1300); // bar index 3
    expect(visibleBars.length).toBe(4);
    sub.unsubscribe();
  });

  it('should respect boundary limits on stepping', () => {
    service.initializeReplay(mockDataset, 0); // At first bar
    expect(service.stepBackward()).toBeNull();

    service.initializeReplay(mockDataset, 9); // At last bar
    expect(service.stepForward()).toBeNull();
  });

  it('should cut history at exact timestamp', () => {
    service.enterCutSelection(mockDataset);
    expect(service.currentMode).toBe('SELECTING_CUT');

    // Cut at timestamp 1500 (index 5)
    const cutSuccess = service.cutAtTimestamp(1500);
    expect(cutSuccess).toBeTrue();
    expect(service.currentMode).toBe('PAUSED');

    let visibleBars: CandleBar[] = [];
    const sub = service.visibleCandles$.subscribe((c) => (visibleBars = c));
    expect(visibleBars.length).toBe(6); // bars 0..5
    expect(visibleBars[visibleBars.length - 1].time).toBe(1500);
    sub.unsubscribe();
  });

  it('should toggle play and pause', () => {
    service.initializeReplay(mockDataset, 2);
    expect(service.isPlaying).toBeFalse();

    service.togglePlayPause();
    expect(service.isPlaying).toBeTrue();
    expect(service.currentMode).toBe('PLAYING');

    service.togglePlayPause();
    expect(service.isPlaying).toBeFalse();
    expect(service.currentMode).toBe('PAUSED');
  });

  it('should guarantee strict isolation by emitting cloned candle objects', () => {
    service.initializeReplay(mockDataset, 2);
    let visibleBars: CandleBar[] = [];
    const sub = service.visibleCandles$.subscribe((c) => (visibleBars = c));

    expect(visibleBars.length).toBe(3);
    const originalClose = visibleBars[0].close;

    // Mutate the emitted array element
    visibleBars[0].close = 999999;

    // Step forward and check if original internal dataset was shielded
    service.stepForward();
    service.stepBackward();

    // Re-verify that internal candle was not corrupted by the external mutation
    expect(mockDataset[0].close).toBe(originalClose);
    sub.unsubscribe();
  });

  it('should update playback speed multiplier across all supported levels', () => {
    service.initializeReplay(mockDataset, 2);
    const speeds = [0.25, 0.5, 1, 2, 5, 10];

    for (const speed of speeds) {
      service.setSpeed(speed);
      let currentState: any;
      const sub = service.replayState$.subscribe((s) => (currentState = s));
      expect(currentState.speedMultiplier).toBe(speed);
      sub.unsubscribe();
    }
  });

  it('should restart replay back to initial cut index and pause', () => {
    service.initializeReplay(mockDataset, 3); // initial cut at index 3
    service.stepForward();
    service.stepForward();
    expect(service.getCurrentBar()?.time).toBe(1500); // index 5

    service.restartReplay();
    expect(service.getCurrentBar()?.time).toBe(1300); // back to index 3
    expect(service.currentMode).toBe('PAUSED');
  });

  it('should jump to end of historical data', () => {
    service.initializeReplay(mockDataset, 2);
    expect(service.getRevealedCount()).toBe(3);

    service.jumpToEnd();
    expect(service.getRevealedCount()).toBe(10);
    expect(service.getCurrentBar()?.time).toBe(1900);
  });

  it('should cut history with preload bars option', () => {
    service.enterCutSelection(mockDataset);
    // Cut at timestamp 1600 (index 6) with preloadBars = 3 (keep index 3..6 => 4 bars total)
    const success = service.cutAtTimestampWithPreload(1600, 3);
    expect(success).toBeTrue();
    expect(service.getRevealedCount()).toBe(4);
    expect(service.getCurrentBar()?.time).toBe(1600);
  });

  it('should include starting and current timestamps and prices in state', (done) => {
    service.initializeReplay(mockDataset, 4); // cut at index 4 (time: 1400, close: 106)
    service.replayState$.pipe(take(1)).subscribe((st) => {
      expect(st.initialCutTimestamp).toBe(1400);
      expect(st.initialCutPrice).toBe(106);
      expect(st.currentTimestamp).toBe(1400);
      expect(st.currentPrice).toBe(106);
      done();
    });
  });

  it('should clean up completely on exitReplay', () => {
    service.initializeReplay(mockDataset, 4);
    expect(service.isActive).toBeTrue();

    service.exitReplay();
    expect(service.isActive).toBeFalse();
    expect(service.currentMode).toBe('INACTIVE');
  });
});
