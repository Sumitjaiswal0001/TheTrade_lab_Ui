import { CandleBar, TimeframeId } from '../../../utils/chart-data.service';
import { DrawingItem, DrawingType, CoordinateConverters } from '../services/drawing-engine.service';
import { ChartSettingsModel } from '../services/chart-settings.service';
import { IndicatorSeries } from '../services/indicator-engine.service';
import { Observable } from 'rxjs';

export type ChartType = 'candlestick' | 'line' | 'area';

export interface CrosshairData {
  time: number;
  price: number;
  ohlc?: {
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    time: string;
  };
}

export interface PriceLineConfig {
  price: number;
  color: string;
  lineWidth?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  label?: string;
  labelPosition?: 'left' | 'right';
  axisLabelVisible?: boolean;
}

export interface VisibleRange {
  from: number;
  to: number;
}

export interface IChartAdapter {
  /** Initialize the chart in the given container */
  init(container: HTMLElement, options: ChartInitOptions): void;

  /** Destroy the chart and clean up resources */
  destroy(): void;

  /** Set candle/line/area data */
  setData(candles: CandleBar[]): void;

  /** Update the last candle (for live updates) */
  updateLastCandle(candle: CandleBar): void;

  /** Add a new candle (for historical loading) */
  addCandles(candles: CandleBar[]): void;

  /** Clear all data */
  clearData(): void;

  /** Set chart type */
  setChartType(type: ChartType): void;

  /** Get current chart type */
  getChartType(): ChartType;

  /** Apply theme/settings */
  applyTheme(theme: ChartThemeOptions): void;

  /** Add an indicator */
  addIndicator(indicator: IndicatorConfig): string | null;

  /** Remove an indicator by ID */
  removeIndicator(id: string): void;

  /** Clear all indicators */
  clearIndicators(): void;

  /** Add a custom overlay (drawing, price line, etc.) */
  addOverlay(overlay: OverlayConfig): string | null;

  /** Remove an overlay by ID */
  removeOverlay(id: string): void;

  /** Clear all overlays */
  clearOverlays(): void;

  /** Add a horizontal price line */
  addPriceLine(config: PriceLineConfig): string | null;

  /** Remove a price line by ID */
  removePriceLine(id: string): void;

  /** Clear all price lines */
  clearPriceLines(): void;

  /** Fit chart to content (price and time) */
  fitContent(): void;

  /** Set visible time range */
  setVisibleRange(range: VisibleRange): void;

  /** Get current visible time range */
  getVisibleRange(): VisibleRange | null;

  /** Subscribe to crosshair movement */
  subscribeCrosshair(callback: (data: CrosshairData | null) => void): () => void;

  /** Subscribe to click events */
  subscribeClick(callback: (point: { x: number; y: number; time: number; price: number } | null) => void): () => void;

  /** Subscribe to visible range changes */
  subscribeVisibleRangeChange(callback: (range: VisibleRange) => void): () => void;

  /** Get coordinate converters for drawing tools */
  getConverters(): CoordinateConverters;

  /** Get chart DOM element */
  getDomElement(): HTMLElement | null;

  /** Resize chart */
  resize(): void;

  /** Export chart as image */
  exportImage(type?: 'png' | 'jpeg'): string | null;

  /** Enable/disable auto scale */
  setAutoScale(enabled: boolean): void;

  /** Get chart width/height */
  getSize(): { width: number; height: number } | null;

  /** Time to pixel conversion */
  timeToX(time: number): number | null;

  /** Price to pixel conversion */
  priceToY(price: number): number | null;

  /** Pixel to time conversion */
  xToTime(x: number): number | null;

  /** Pixel to price conversion */
  yToPrice(y: number): number | null;
}

export interface ChartInitOptions {
  width: number;
  height: number;
  theme: ChartThemeOptions;
  chartType: ChartType;
  handleScroll: {
    mouseWheel: boolean;
    pressedMouseMove: boolean;
    horzTouchDrag: boolean;
    vertTouchDrag: boolean;
  };
  handleScale: {
    mouseWheel: boolean;
    pinch: boolean;
    axisPressedMouseMove: { time: boolean; price: boolean };
    axisDoubleClickReset: { time: boolean; price: boolean };
  };
  crosshairMode: number;
  autoScale: boolean;
}

export interface ChartThemeOptions {
  backgroundColor: string;
  textColor: string;
  gridVertColor: string;
  gridHorzColor: string;
  crosshairColor: string;
  scalesBorderColor: string;
  volumeBullishColor: string;
  volumeBearishColor: string;
  candleColors: {
    bullishBody: string;
    bearishBody: string;
    bullishWick: string;
    bearishWick: string;
    bullishBorder: string;
    bearishBorder: string;
    borderVisible: boolean;
  };
}

export interface IndicatorConfig {
  id: string;
  type: 'EMA' | 'SMA' | 'RSI' | 'MACD' | 'BOLLINGER' | 'VRVP' | 'SMC' | 'VOLUME';
  name: string;
  enabled: boolean;
  period?: number;
  fastPeriod?: number;
  slowPeriod?: number;
  signalPeriod?: number;
  color?: string;
  lineWidth?: number;
  stdDev?: number;
  upperColor?: string;
  lowerColor?: string;
  fillColor?: string;
  signalColor?: string;
  histogramBullColor?: string;
  histogramBearColor?: string;
  paneId?: string; // 'main' or separate pane
  yAxisId?: string;
}

export interface OverlayConfig {
  id: string;
  type: DrawingType | 'price_line' | 'position_tool' | 'measure_ruler' | 'fibonacci_fan' | 'rectangle' | 'ellipse' | 'arrow' | 'smc_overlay';
  points: Array<{ time: number; price: number }>;
  styles: {
    color: string;
    lineWidth: number;
    lineStyle: 'solid' | 'dashed' | 'dotted';
    fillColor?: string;
    opacity?: number;
    text?: string;
    fontSize?: number;
    fibLevels?: Array<{ ratio: number; label: string; color: string; visible: boolean }>;
    entryPrice?: number;
    stopLoss?: number;
    takeProfit?: number;
    lotSize?: number;
    contractSize?: number;
    [key: string]: any;
  };
  isLocked?: boolean;
  isVisible?: boolean;
  zLevel?: number;
}