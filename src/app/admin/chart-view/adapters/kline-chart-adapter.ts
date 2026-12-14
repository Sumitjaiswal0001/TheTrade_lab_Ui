import { Injectable, NgZone } from '@angular/core';
import {
  IChartAdapter,
  ChartInitOptions,
  ChartThemeOptions,
  ChartType,
  CrosshairData,
  IndicatorConfig,
  OverlayConfig,
  PriceLineConfig,
  VisibleRange,
  CoordinateConverters
} from './chart-adapter.interface';
import { CandleBar } from '../../../utils/chart-data.service';
import { DrawingType } from '../services/drawing-engine.service';
import { init, Chart, dispose } from 'klinecharts';

@Injectable({
  providedIn: 'root'
})
export class KLineChartAdapter implements IChartAdapter {
  private chart: Chart | null = null;
  private container: HTMLElement | null = null;
  private currentChartType: ChartType = 'candlestick';
  private crosshairCallbacks: Array<(data: CrosshairData | null) => void> = [];
  private clickCallbacks: Array<(point: { x: number; y: number; time: number; price: number } | null) => void> = [];
  private visibleRangeCallbacks: Array<(range: VisibleRange) => void> = [];
  private priceLineIdCounter = 0;
  private overlayIdCounter = 0;
  private indicatorIdCounter = 0;

  constructor(private ngZone: NgZone) {}


