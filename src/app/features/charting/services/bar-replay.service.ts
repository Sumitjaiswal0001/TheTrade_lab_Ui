import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { CandleBar } from '../../../utils/chart-data.service';

export type ReplayMode = 'INACTIVE' | 'SELECTING_CUT' | 'PAUSED' | 'PLAYING' | 'COMPLETED' | 'ERROR';

export interface ReplayState {
  mode: ReplayMode;
  currentIndex: number;
  totalBars: number;
  speedMultiplier: number;
  canStepForward: boolean;
  canStepBackward: boolean;
  initialCutIndex?: number;
  initialCutTimestamp?: number;
  initialCutPrice?: number;
  currentTimestamp?: number;
  currentPrice?: number;
}

@Injectable({
  providedIn: 'root'
})
export class BarReplayService implements OnDestroy {
  private fullDataset: CandleBar[] = [];
  private currentIndex = -1;
  private initialCutIndex = 0;
  private speedMultiplier = 1; // 1x = 1000ms per bar
  private timer: any = null;

  private readonly stateSubject = new BehaviorSubject<ReplayState>({
    mode: 'INACTIVE',
    currentIndex: -1,
    totalBars: 0,
    speedMultiplier: 1,
    canStepForward: false,
    canStepBackward: false
  });
  public readonly replayState$: Observable<ReplayState> = this.stateSubject.asObservable();

  private readonly visibleCandlesSubject = new BehaviorSubject<CandleBar[]>([]);
  public readonly visibleCandles$: Observable<CandleBar[]> = this.visibleCandlesSubject.asObservable();

  constructor() {}

  public get isActive(): boolean {
    return this.stateSubject.value.mode !== 'INACTIVE';
  }

  public get isPlaying(): boolean {
    return this.stateSubject.value.mode === 'PLAYING';
  }

  public get currentMode(): ReplayMode {
    return this.stateSubject.value.mode;
  }

  /**
   * Initializes replay mode with an immutable copy of the historical dataset.
   * If cutIndex is omitted, defaults to the halfway mark (50% history).
   */
  public initializeReplay(dataset: CandleBar[], cutIndex?: number): boolean {
    this.stopTimer();

    if (!dataset || dataset.length === 0) {
      this.exitReplay();
      return false;
    }

    // Clone dataset to guarantee strict immutability
    this.fullDataset = dataset.map(c => ({ ...c }));
    const total = this.fullDataset.length;

    // Default cut point: halfway or specified index
    let targetIndex = cutIndex !== undefined ? cutIndex : Math.max(0, Math.floor(total * 0.5));
    if (targetIndex < 0) targetIndex = 0;
    if (targetIndex >= total) targetIndex = total - 1;

    this.currentIndex = targetIndex;
    this.initialCutIndex = targetIndex;
    this.emitState('PAUSED');
    this.emitVisibleSlice();
    return true;
  }

  /**
   * Sets mode to interactive cut selection.
   * Trader clicks a candle on the chart to set the cut-off point.
   */
  public enterCutSelection(dataset: CandleBar[]): void {
    this.stopTimer();
    if (!dataset || dataset.length === 0) return;

    this.fullDataset = dataset.map(c => ({ ...c }));
    this.currentIndex = this.fullDataset.length - 1;
    this.emitState('SELECTING_CUT');
    this.emitVisibleSlice();
  }

  /**
   * Cut history at the specified timestamp. All bars after timestamp are hidden.
   */
  public cutAtTimestamp(timestamp: number): boolean {
    if (this.fullDataset.length === 0) return false;

    // Binary search or find index where bar.time <= timestamp
    let foundIndex = -1;
    for (let i = 0; i < this.fullDataset.length; i++) {
      if (this.fullDataset[i].time <= timestamp) {
        foundIndex = i;
      } else {
        break;
      }
    }

    if (foundIndex === -1) foundIndex = 0;
    this.currentIndex = foundIndex;
    this.initialCutIndex = foundIndex;
    this.emitState('PAUSED');
    this.emitVisibleSlice();
    return true;
  }

  /**
   * Start or resume automatic bar playback.
   */
  public play(): void {
    if (this.fullDataset.length === 0 || this.currentIndex >= this.fullDataset.length - 1) {
      return;
    }

    this.stopTimer();
    this.emitState('PLAYING');

    const intervalMs = Math.max(20, Math.floor(1000 / this.speedMultiplier));
    this.timer = setInterval(() => {
      const nextBar = this.stepForward();
      if (!nextBar || this.currentIndex >= this.fullDataset.length - 1) {
        this.stopTimer();
        this.emitState('COMPLETED');
      }
    }, intervalMs);
  }

  /**
   * Pause automatic bar playback.
   */
  public pause(): void {
    this.stopTimer();
    if (this.isActive) {
      this.emitState('PAUSED');
    }
  }

  public togglePlayPause(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  /**
   * Reveal exactly one bar forward in time.
   */
  public stepForward(): CandleBar | null {
    if (this.fullDataset.length === 0 || this.currentIndex >= this.fullDataset.length - 1) {
      return null;
    }

    this.currentIndex++;
    const bar = this.fullDataset[this.currentIndex];
    this.emitState(this.currentMode);
    this.emitVisibleSlice();
    return bar;
  }

  /**
   * Rewind exactly one bar backward in time.
   */
  public stepBackward(): CandleBar | null {
    if (this.fullDataset.length === 0 || this.currentIndex <= 0) {
      return null;
    }

    this.currentIndex--;
    const bar = this.fullDataset[this.currentIndex];
    this.emitState('PAUSED');
    this.emitVisibleSlice();
    return bar;
  }

  /**
   * Set playback speed multiplier (e.g. 0.5, 1, 2, 5, 10).
   */
  public setSpeed(speed: number): void {
    if (speed <= 0) return;
    this.speedMultiplier = speed;
    if (this.isPlaying) {
      this.play(); // restarts timer with new interval
    } else {
      this.emitState(this.currentMode);
    }
  }

  /**
   * Jump directly to a specific bar index.
   */
  public jumpToIndex(index: number): void {
    if (this.fullDataset.length === 0) return;
    this.currentIndex = Math.max(0, Math.min(index, this.fullDataset.length - 1));
    this.emitState('PAUSED');
    this.emitVisibleSlice();
  }

  /**
   * Jump back to the initial cut start index.
   */
  public jumpToStart(): void {
    this.jumpToIndex(this.initialCutIndex);
  }

  /**
   * Rewinds to the starting cut point and pauses playback.
   */
  public restartReplay(): void {
    this.pause();
    this.jumpToStart();
  }

  /**
   * Jumps directly to the last available historical bar (revealing all bars).
   */
  public jumpToEnd(): void {
    this.pause();
    if (this.fullDataset.length > 0) {
      this.jumpToIndex(this.fullDataset.length - 1);
    }
  }

  /**
   * Sets the cut point at a specific timestamp and optionally trims the visible history
   * to keep only a specific number of bars before the starting point.
   */
  public cutAtTimestampWithPreload(timestamp: number, preloadBars?: number): boolean {
    if (this.fullDataset.length === 0) return false;
    const ok = this.cutAtTimestamp(timestamp);
    if (!ok) return false;

    if (preloadBars && preloadBars > 0 && this.currentIndex >= preloadBars) {
      const startIndex = this.currentIndex - preloadBars;
      this.fullDataset = this.fullDataset.slice(startIndex);
      this.currentIndex = preloadBars;
      this.initialCutIndex = preloadBars;
      this.emitState('PAUSED');
      this.emitVisibleSlice();
    }
    return true;
  }

  /**
   * Jump to a specific calendar date (ISO string, Date object, or Unix timestamp in seconds).
   */
  public jumpToDate(target: string | Date | number): boolean {
    if (this.fullDataset.length === 0) return false;
    let targetSeconds = 0;
    if (typeof target === 'number') {
      targetSeconds = target > 1e11 ? Math.floor(target / 1000) : target;
    } else {
      targetSeconds = Math.floor(new Date(target).getTime() / 1000);
    }
    if (isNaN(targetSeconds)) return false;
    return this.cutAtTimestamp(targetSeconds);
  }

  /**
   * Jumps to the open of a key trading session:
   *   - ASIA: ~00:00 UTC
   *   - LONDON: ~08:00 UTC
   *   - NY: ~13:30 UTC
   *   - NEXT / PREV: jumps to next or previous session boundary.
   */
  public jumpToSession(target: 'ASIA' | 'LONDON' | 'NY' | 'NEXT' | 'PREV'): boolean {
    if (this.fullDataset.length === 0) return false;

    const currentBar = this.getCurrentBar();
    if (!currentBar) return false;

    if (target === 'NEXT') {
      // Find next bar whose hour transitions into 0, 8, or 13 UTC
      for (let i = this.currentIndex + 1; i < this.fullDataset.length; i++) {
        const d = new Date(this.fullDataset[i].time * 1000);
        const h = d.getUTCHours();
        if (h === 0 || h === 8 || h === 13) {
          this.jumpToIndex(i);
          return true;
        }
      }
      return false;
    }

    if (target === 'PREV') {
      // Find previous bar whose hour transitions into 0, 8, or 13 UTC
      for (let i = this.currentIndex - 1; i >= 0; i--) {
        const d = new Date(this.fullDataset[i].time * 1000);
        const h = d.getUTCHours();
        if (h === 0 || h === 8 || h === 13) {
          this.jumpToIndex(i);
          return true;
        }
      }
      return false;
    }

    const targetHour = target === 'ASIA' ? 0 : (target === 'LONDON' ? 8 : 13);
    for (let i = this.currentIndex + 1; i < this.fullDataset.length; i++) {
      const d = new Date(this.fullDataset[i].time * 1000);
      if (d.getUTCHours() === targetHour) {
        this.jumpToIndex(i);
        return true;
      }
    }
    return false;
  }

  public getCurrentBar(): CandleBar | null {
    if (this.currentIndex >= 0 && this.currentIndex < this.fullDataset.length) {
      return this.fullDataset[this.currentIndex];
    }
    return null;
  }

  public getRevealedCount(): number {
    return Math.max(0, this.currentIndex + 1);
  }

  public getTotalBars(): number {
    return this.fullDataset.length;
  }

  /**
   * Exits replay mode and cleans up resources.
   */
  public exitReplay(): void {
    this.stopTimer();
    this.fullDataset = [];
    this.currentIndex = -1;
    this.stateSubject.next({
      mode: 'INACTIVE',
      currentIndex: -1,
      totalBars: 0,
      speedMultiplier: this.speedMultiplier,
      canStepForward: false,
      canStepBackward: false
    });
    this.visibleCandlesSubject.next([]);
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private emitState(mode: ReplayMode): void {
    const total = this.fullDataset.length;
    const currentBar = this.getCurrentBar();
    const cutBar = (this.initialCutIndex >= 0 && this.initialCutIndex < total) ? this.fullDataset[this.initialCutIndex] : null;

    this.stateSubject.next({
      mode,
      currentIndex: this.currentIndex,
      totalBars: total,
      speedMultiplier: this.speedMultiplier,
      canStepForward: this.currentIndex < total - 1,
      canStepBackward: this.currentIndex > 0,
      initialCutIndex: this.initialCutIndex,
      initialCutTimestamp: cutBar ? cutBar.time : undefined,
      initialCutPrice: cutBar ? cutBar.close : undefined,
      currentTimestamp: currentBar ? currentBar.time : undefined,
      currentPrice: currentBar ? currentBar.close : undefined
    });
  }

  private emitVisibleSlice(): void {
    if (this.fullDataset.length === 0 || this.currentIndex < 0) {
      this.visibleCandlesSubject.next([]);
      return;
    }

    // Emits sliced array up to currentIndex (inclusive) - clone objects to prevent reference mutation
    const slice = this.fullDataset.slice(0, this.currentIndex + 1).map(c => ({ ...c }));
    this.visibleCandlesSubject.next(slice);
  }

  ngOnDestroy(): void {
    this.exitReplay();
    this.stateSubject.complete();
    this.visibleCandlesSubject.complete();
  }
}
