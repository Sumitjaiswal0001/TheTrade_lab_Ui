import { Injectable } from '@angular/core';
import { IChartApi, ISeriesApi } from 'lightweight-charts';
import {
  ToolType,
  PointAnchor,
  ChartDrawingItem,
  CoordinateConverter,
  PixelPoint,
  FibLevel,
  PositionMetrics,
  MeasurementMetrics
} from '../models/drawing-tool.models';

export interface CandleLike {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface SnapResult {
  time: number;
  price: number;
  snapped: boolean;
  snapType?: 'open' | 'high' | 'low' | 'close';
}

@Injectable({
  providedIn: 'root'
})
export class DrawingRendererService {
  // Midnight Quant Palette tokens
  public static readonly COLOR_EMERALD = '#00D6A3';
  public static readonly COLOR_CORAL = '#FF5D73';
  public static readonly COLOR_BLUE = '#3B82F6';
  public static readonly COLOR_VIOLET = '#A78BFA';
  public static readonly COLOR_AMBER = '#F59E0B';
  public static readonly COLOR_TEXT = '#F3F4F6';
  public static readonly COLOR_SURFACE = '#151C2C';
  public static readonly COLOR_BORDER = '#1E293B';

  public static readonly DEFAULT_FIB_LEVELS: FibLevel[] = [
    { ratio: 0.0, label: '0.0%', color: '#9CA3AF', visible: true },
    { ratio: 0.236, label: '23.6%', color: '#3B82F6', visible: true },
    { ratio: 0.382, label: '38.2%', color: '#A78BFA', visible: true },
    { ratio: 0.5, label: '50.0%', color: '#F59E0B', visible: true },
    { ratio: 0.618, label: '61.8%', color: '#00D6A3', visible: true },
    { ratio: 0.786, label: '78.6%', color: '#3B82F6', visible: true },
    { ratio: 1.0, label: '100.0%', color: '#9CA3AF', visible: true },
    { ratio: 1.618, label: '161.8%', color: '#FF5D73', visible: true },
    { ratio: 2.618, label: '261.8%', color: '#E11D48', visible: true }
  ];

  public static readonly DEFAULT_FIB_EXT_LEVELS: FibLevel[] = [
    { ratio: 0.0, label: '0.0%', color: '#9CA3AF', visible: true },
    { ratio: 0.382, label: '38.2%', color: '#A78BFA', visible: true },
    { ratio: 0.618, label: '61.8%', color: '#00D6A3', visible: true },
    { ratio: 1.0, label: '100.0%', color: '#F59E0B', visible: true },
    { ratio: 1.272, label: '127.2%', color: '#3B82F6', visible: true },
    { ratio: 1.618, label: '161.8%', color: '#FF5D73', visible: true },
    { ratio: 2.618, label: '261.8%', color: '#E11D48', visible: true }
  ];

  public readonly HIT_THRESHOLD_PX = 6;
  public readonly SNAP_THRESHOLD_PX = 10;

  constructor() {}

  /**
   * 1. Coordinate Projection Engine:
   * Maps between screen pixel coordinates and chart financial domain coordinates:
   * (pixelX, pixelY) -> (TimestampUtc, Price)
   * (TimestampUtc, Price) -> (pixelX, pixelY)
   */
  public buildCoordinateConverter(chart: IChartApi | null, series: ISeriesApi<any> | null): CoordinateConverter {
    return {
      timeToX: (time: number): number | null => {
        if (!chart) return null;
        try {
          const coord = chart.timeScale().timeToCoordinate(time as any);
          return typeof coord === 'number' && !isNaN(coord) ? coord : null;
        } catch {
          return null;
        }
      },
      priceToY: (price: number): number | null => {
        if (!series) return null;
        try {
          const coord = series.priceToCoordinate(price);
          return typeof coord === 'number' && !isNaN(coord) ? coord : null;
        } catch {
          return null;
        }
      },
      xToTime: (x: number): number | null => {
        if (!chart) return null;
        try {
          const t = chart.timeScale().coordinateToTime(x as any);
          return typeof t === 'number' && !isNaN(t) ? t : null;
        } catch {
          return null;
        }
      },
      yToPrice: (y: number): number | null => {
        if (!series) return null;
        try {
          const p = series.coordinateToPrice(y as any);
          return typeof p === 'number' && !isNaN(p) ? p : null;
        } catch {
          return null;
        }
      }
    };
  }

  /**
   * Project PointAnchor (financial domain: time/price) to PixelPoint (screen domain: x/y).
   */
  public projectToPixel(anchor: PointAnchor, converter: CoordinateConverter): PixelPoint | null {
    const x = converter.timeToX(anchor.time);
    const y = converter.priceToY(anchor.price);
    if (x === null || y === null) return null;
    return { x, y };
  }

  /**
   * Magnetic Snapping Routine:
   * When Magnet mode is active (or holding Ctrl), snaps anchor to the nearest candle's Open, High, Low, or Close
   * within a 10px threshold.
   */
  public snapToCandle(
    pixelX: number,
    pixelY: number,
    candles: CandleLike[],
    converter: CoordinateConverter,
    thresholdPx: number = this.SNAP_THRESHOLD_PX
  ): SnapResult {
    const rawTime = converter.xToTime(pixelX);
    const rawPrice = converter.yToPrice(pixelY);

    if (rawTime === null || rawPrice === null || !candles || candles.length === 0) {
      return { time: rawTime || 0, price: rawPrice || 0, snapped: false };
    }

    // Find nearest candle horizontally
    let nearestCandle: CandleLike | null = null;
    let minXDist = Infinity;

    for (const c of candles) {
      const cx = converter.timeToX(c.time);
      if (cx === null) continue;
      const dist = Math.abs(cx - pixelX);
      if (dist < minXDist) {
        minXDist = dist;
        nearestCandle = c;
      }
    }

    if (!nearestCandle) {
      return { time: rawTime, price: rawPrice, snapped: false };
    }

    // Candle candidate levels
    const levels: { type: 'open' | 'high' | 'low' | 'close'; price: number }[] = [
      { type: 'high', price: nearestCandle.high },
      { type: 'low', price: nearestCandle.low },
      { type: 'open', price: nearestCandle.open },
      { type: 'close', price: nearestCandle.close }
    ];

    let bestLevel = levels[0];
    let minYDist = Infinity;

    for (const lvl of levels) {
      const ly = converter.priceToY(lvl.price);
      if (ly === null) continue;
      const yDist = Math.abs(ly - pixelY);
      if (yDist < minYDist) {
        minYDist = yDist;
        bestLevel = lvl;
      }
    }

    // Snap if within threshold
    if (minYDist <= thresholdPx) {
      return {
        time: nearestCandle.time,
        price: bestLevel.price,
        snapped: true,
        snapType: bestLevel.type
      };
    }

    return { time: rawTime, price: rawPrice, snapped: false };
  }

  /**
   * Main render pass for all drawings on HTML5 Canvas.
   */
  public renderAll(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    drawings: ChartDrawingItem[],
    converter: CoordinateConverter,
    selectedId: string | null = null,
    inProgressItem: ChartDrawingItem | null = null
  ): void {
    ctx.clearRect(0, 0, width, height);

    // 1. Render completed drawings
    for (const item of drawings) {
      if (item.properties.isHidden) continue;
      this.renderItem(ctx, item, converter, width, height, item.id === selectedId);
    }

    // 2. Render rubber-band in-progress item
    if (inProgressItem && inProgressItem.anchors.length > 0) {
      this.renderItem(ctx, inProgressItem, converter, width, height, true);
    }
  }

  /**
   * Renders a single geometric item on canvas with precision mathematics.
   */
  public renderItem(
    ctx: CanvasRenderingContext2D,
    item: ChartDrawingItem,
    converter: CoordinateConverter,
    width: number,
    height: number,
    isSelected: boolean
  ): void {
    const pixels: PixelPoint[] = [];
    for (const anchor of item.anchors) {
      const p = this.projectToPixel(anchor, converter);
      if (p) pixels.push(p);
    }

    if (pixels.length === 0) return;

    ctx.save();

    const props = item.properties;
    ctx.strokeStyle = isSelected ? DrawingRendererService.COLOR_BLUE : props.color;
    ctx.lineWidth = isSelected ? props.strokeWidth + 1 : props.strokeWidth;

    if (props.lineStyle === 'dashed') {
      ctx.setLineDash([6, 4]);
    } else if (props.lineStyle === 'dotted') {
      ctx.setLineDash([2, 3]);
    } else {
      ctx.setLineDash([]);
    }

    switch (item.toolType) {
      // ── Category 1: Lines & Rays ──────────────────────────────────────────
      case ToolType.Trendline:
        if (pixels.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pixels[0].x, pixels[0].y);
          ctx.lineTo(pixels[1].x, pixels[1].y);
          ctx.stroke();
        }
        break;

      case ToolType.Ray:
        if (pixels.length >= 2) {
          const dx = pixels[1].x - pixels[0].x;
          const dy = pixels[1].y - pixels[0].y;
          const len = Math.hypot(dx, dy);
          if (len > 0) {
            ctx.beginPath();
            ctx.moveTo(pixels[0].x, pixels[0].y);
            ctx.lineTo(pixels[0].x + (dx / len) * 3500, pixels[0].y + (dy / len) * 3500);
            ctx.stroke();
          }
        }
        break;

      case ToolType.ExtendedLine:
        if (pixels.length >= 2) {
          const dx = pixels[1].x - pixels[0].x;
          const dy = pixels[1].y - pixels[0].y;
          ctx.beginPath();
          if (dx !== 0) {
            const slope = dy / dx;
            ctx.moveTo(0, pixels[0].y - pixels[0].x * slope);
            ctx.lineTo(width, pixels[0].y + (width - pixels[0].x) * slope);
          } else {
            ctx.moveTo(pixels[0].x, 0);
            ctx.lineTo(pixels[0].x, height);
          }
          ctx.stroke();
        }
        break;

      case ToolType.HorizontalLine:
        ctx.beginPath();
        ctx.moveTo(0, pixels[0].y);
        ctx.lineTo(width, pixels[0].y);
        ctx.stroke();
        this.renderPriceTag(ctx, width, pixels[0].y, item.anchors[0].price, props.color);
        break;

      case ToolType.VerticalLine:
        ctx.beginPath();
        ctx.moveTo(pixels[0].x, 0);
        ctx.lineTo(pixels[0].x, height);
        ctx.stroke();
        break;

      case ToolType.ParallelChannel:
        this.renderParallelChannel(ctx, pixels, props);
        break;

      // ── Category 2: Fibonacci Suite ───────────────────────────────────────
      case ToolType.FibRetracement:
        if (pixels.length >= 2) {
          this.renderFibRetracement(ctx, item, converter, width);
        }
        break;

      case ToolType.FibExtension:
        if (pixels.length >= 2) {
          this.renderFibExtension(ctx, item, converter, width);
        }
        break;

      // ── Category 3: Shapes & Zones ────────────────────────────────────────
      case ToolType.Rectangle:
        if (pixels.length >= 2) {
          const rx = Math.min(pixels[0].x, pixels[1].x);
          const ry = Math.min(pixels[0].y, pixels[1].y);
          const rw = Math.abs(pixels[1].x - pixels[0].x);
          const rh = Math.abs(pixels[1].y - pixels[0].y);

          ctx.fillStyle = props.fillColor || 'rgba(59, 130, 246, 0.15)';
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
        break;

      case ToolType.Ellipse:
        if (pixels.length >= 2) {
          const cx = (pixels[0].x + pixels[1].x) / 2;
          const cy = (pixels[0].y + pixels[1].y) / 2;
          const rx = Math.abs(pixels[1].x - pixels[0].x) / 2;
          const ry = Math.abs(pixels[1].y - pixels[0].y) / 2;

          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
          ctx.fillStyle = props.fillColor || 'rgba(167, 139, 250, 0.15)';
          ctx.fill();
          ctx.stroke();
        }
        break;

      case ToolType.Arrow:
        if (pixels.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pixels[0].x, pixels[0].y);
          ctx.lineTo(pixels[1].x, pixels[1].y);
          ctx.stroke();
          this.renderArrowHead(ctx, pixels[0], pixels[1]);
        }
        break;

      case ToolType.Brush:
        if (pixels.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pixels[0].x, pixels[0].y);
          for (let i = 1; i < pixels.length; i++) {
            ctx.lineTo(pixels[i].x, pixels[i].y);
          }
          ctx.stroke();
        }
        break;

      case ToolType.Text:
        if (pixels.length >= 1) {
          this.renderTextAnnotation(ctx, pixels[0], props.text || 'Annotation', isSelected);
        }
        break;

      // ── Category 4: Position Planning & Risk/Reward ───────────────────────
      case ToolType.LongPosition:
      case ToolType.ShortPosition:
        if (pixels.length >= 2) {
          this.renderPositionTool(ctx, item, pixels, converter);
        }
        break;

      // ── Category 5: Measurement ───────────────────────────────────────────
      case ToolType.MeasureRange:
        if (pixels.length >= 2) {
          this.renderMeasureTool(ctx, item, pixels);
        }
        break;
    }

    // Render anchor handles if selected and not locked
    if (isSelected && !props.isLocked) {
      for (const p of pixels) {
        this.renderAnchorHandle(ctx, p.x, p.y);
      }
    }

    ctx.restore();
  }

  /**
   * Parallel channel: base trendline (P0 to P1) + channel width offset (P2).
   * Fill interior with translucent rgba(59, 130, 246, 0.15).
   */
  private renderParallelChannel(ctx: CanvasRenderingContext2D, pixels: PixelPoint[], props: any): void {
    if (pixels.length < 2) return;
    const p0 = pixels[0];
    const p1 = pixels[1];

    let offX = 0;
    let offY = 30;
    if (pixels.length >= 3) {
      offX = pixels[2].x - p0.x;
      offY = pixels[2].y - p0.y;
    }

    const p0Parallel = { x: p0.x + offX, y: p0.y + offY };
    const p1Parallel = { x: p1.x + offX, y: p1.y + offY };

    // Translucent interior fill
    ctx.fillStyle = props.fillColor || 'rgba(59, 130, 246, 0.15)';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p1Parallel.x, p1Parallel.y);
    ctx.lineTo(p0Parallel.x, p0Parallel.y);
    ctx.closePath();
    ctx.fill();

    // Baseline
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();

    // Parallel line
    ctx.beginPath();
    ctx.moveTo(p0Parallel.x, p0Parallel.y);
    ctx.lineTo(p1Parallel.x, p1Parallel.y);
    ctx.stroke();

    // Dashed Centerline
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo((p0.x + p0Parallel.x) / 2, (p0.y + p0Parallel.y) / 2);
    ctx.lineTo((p1.x + p1Parallel.x) / 2, (p1.y + p1Parallel.y) / 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Fibonacci Retracement: calculates swing levels between Anchor 1 and Anchor 2:
   * LevelPrice = P1 + (P2 - P1) * Ratio.
   * Levels: 0.0, 0.236, 0.382, 0.500, 0.618, 0.786, 1.000, 1.618, 2.618.
   */
  private renderFibRetracement(ctx: CanvasRenderingContext2D, item: ChartDrawingItem, c: CoordinateConverter, width: number): void {
    const a0 = item.anchors[0];
    const a1 = item.anchors[1];
    const delta = a1.price - a0.price;

    const x0 = c.timeToX(a0.time);
    const x1 = c.timeToX(a1.time);
    if (x0 === null || x1 === null) return;

    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1, width);

    const levels = item.properties.fibLevels || DrawingRendererService.DEFAULT_FIB_LEVELS;

    for (const lvl of levels) {
      if (!lvl.visible) continue;
      const targetPrice = a0.price + delta * lvl.ratio;
      const y = c.priceToY(targetPrice);
      if (y === null) continue;

      ctx.strokeStyle = lvl.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
      ctx.stroke();

      ctx.fillStyle = lvl.color;
      ctx.font = '10px monospace';
      ctx.fillText(`${lvl.label} (${targetPrice.toFixed(2)})`, minX + 6, y - 4);
    }
  }

  /**
   * Fibonacci Extension: 3 anchors (origin P0, impulse high P1, corrective low P2).
   * LevelPrice = P2 + (P1 - P0) * Ratio.
   */
  private renderFibExtension(ctx: CanvasRenderingContext2D, item: ChartDrawingItem, c: CoordinateConverter, width: number): void {
    if (item.anchors.length < 2) return;
    const a0 = item.anchors[0];
    const a1 = item.anchors[1];
    const a2 = item.anchors.length >= 3 ? item.anchors[2] : a1;

    const impulse = a1.price - a0.price;
    const originPrice = a2.price;

    const x2 = c.timeToX(a2.time);
    if (x2 === null) return;

    const maxX = Math.max(x2 + 200, width);
    const levels = item.properties.fibLevels || DrawingRendererService.DEFAULT_FIB_EXT_LEVELS;

    for (const lvl of levels) {
      if (!lvl.visible) continue;
      const targetPrice = originPrice + impulse * lvl.ratio;
      const y = c.priceToY(targetPrice);
      if (y === null) continue;

      ctx.strokeStyle = lvl.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x2, y);
      ctx.lineTo(maxX, y);
      ctx.stroke();

      ctx.fillStyle = lvl.color;
      ctx.font = '10px monospace';
      ctx.fillText(`Ext ${lvl.label} (${targetPrice.toFixed(2)})`, x2 + 6, y - 4);
    }
  }

  /**
   * Text Annotation: Movable markdown label badge anchored to (Time, Price).
   */
  private renderTextAnnotation(ctx: CanvasRenderingContext2D, pixel: PixelPoint, text: string, isSelected: boolean): void {
    ctx.save();
    ctx.font = '11px monospace';
    const textMetrics = ctx.measureText(text);
    const boxW = Math.max(60, textMetrics.width + 16);
    const boxH = 24;

    const boxX = pixel.x;
    const boxY = pixel.y - boxH;

    // Translucent dark badge
    ctx.fillStyle = DrawingRendererService.COLOR_SURFACE;
    ctx.strokeStyle = isSelected ? DrawingRendererService.COLOR_BLUE : DrawingRendererService.COLOR_BORDER;
    ctx.lineWidth = 1;

    // Rounded rectangle badge
    this.roundRect(ctx, boxX, boxY, boxW, boxH, 4, true, true);

    ctx.fillStyle = DrawingRendererService.COLOR_TEXT;
    ctx.fillText(text, boxX + 8, boxY + 16);

    ctx.restore();
  }

  /**
   * Category 4: Position Planning & Risk/Reward:
   * Long Position Box & Short Position Box: 3 price levels (Entry, Stop Loss, Take Profit).
   * Calculates: Price Delta, percentage move, exact R:R = |TP - Entry| / |Entry - SL|.
   * Green target area rgba(0, 214, 163, 0.15) and red risk area rgba(255, 93, 115, 0.15).
   */
  private renderPositionTool(ctx: CanvasRenderingContext2D, item: ChartDrawingItem, pixels: PixelPoint[], c: CoordinateConverter): void {
    const isLong = item.toolType === ToolType.LongPosition;
    const entryX = pixels[0].x;
    const entryY = pixels[0].y;
    const targetY = pixels[1].y;
    const boxWidth = Math.max(140, Math.abs(pixels[1].x - entryX));

    // Stop distance: anchor 2 if provided, else symmetric/half
    let stopY: number;
    if (pixels.length >= 3) {
      stopY = pixels[2].y;
    } else {
      const targetDist = Math.abs(targetY - entryY);
      stopY = isLong ? entryY + targetDist / 2 : entryY - targetDist / 2;
    }

    // Target Reward Area (Green: rgba(0, 214, 163, 0.15))
    ctx.fillStyle = 'rgba(0, 214, 163, 0.15)';
    ctx.fillRect(entryX, Math.min(entryY, targetY), boxWidth, Math.abs(targetY - entryY));

    // Risk Stop Loss Area (Red: rgba(255, 93, 115, 0.15))
    ctx.fillStyle = 'rgba(255, 93, 115, 0.15)';
    ctx.fillRect(entryX, Math.min(entryY, stopY), boxWidth, Math.abs(stopY - entryY));

    // Entry Midline (Blue solid)
    ctx.strokeStyle = DrawingRendererService.COLOR_BLUE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(entryX, entryY);
    ctx.lineTo(entryX + boxWidth, entryY);
    ctx.stroke();

    // Target Line (Green)
    ctx.strokeStyle = DrawingRendererService.COLOR_EMERALD;
    ctx.beginPath();
    ctx.moveTo(entryX, targetY);
    ctx.lineTo(entryX + boxWidth, targetY);
    ctx.stroke();

    // Stop Line (Red)
    ctx.strokeStyle = DrawingRendererService.COLOR_CORAL;
    ctx.beginPath();
    ctx.moveTo(entryX, stopY);
    ctx.lineTo(entryX + boxWidth, stopY);
    ctx.stroke();

    // Calculate Metrics
    const entryPrice = item.anchors[0].price;
    const targetPrice = item.anchors[1].price;
    const stopPrice = item.anchors.length >= 3 && item.anchors[2]
      ? item.anchors[2].price
      : (c.yToPrice ? (c.yToPrice(stopY) || (isLong ? entryPrice * 0.99 : entryPrice * 1.01)) : entryPrice * 0.99);

    const metrics = this.computePositionMetrics(entryPrice, targetPrice, stopPrice, isLong);

    // Stats HUD Card
    ctx.fillStyle = 'rgba(21, 28, 44, 0.94)';
    ctx.strokeStyle = DrawingRendererService.COLOR_BORDER;
    ctx.lineWidth = 1;
    this.roundRect(ctx, entryX + 6, entryY - 22, 132, 44, 4, true, true);

    ctx.fillStyle = DrawingRendererService.COLOR_TEXT;
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`${isLong ? 'LONG' : 'SHORT'} | R:R ${metrics.rrRatio.toFixed(2)}`, entryX + 12, entryY - 8);

    ctx.fillStyle = DrawingRendererService.COLOR_EMERALD;
    ctx.font = '9px monospace';
    ctx.fillText(`TP: +${metrics.rewardDistance.toFixed(2)} (+${metrics.rewardPercent.toFixed(2)}%)`, entryX + 12, entryY + 4);

    ctx.fillStyle = DrawingRendererService.COLOR_CORAL;
    ctx.fillText(`SL: -${metrics.riskDistance.toFixed(2)} (-${metrics.riskPercent.toFixed(2)}%)`, entryX + 12, entryY + 16);
  }

  /**
   * Category 5: Measurement:
   * Price/Bar Range Tool: Calculates price difference (ΔP), percentage change (%Δ), bar count (Δbars), and duration (Δt).
   */
  private renderMeasureTool(ctx: CanvasRenderingContext2D, item: ChartDrawingItem, pixels: PixelPoint[]): void {
    const rx = Math.min(pixels[0].x, pixels[1].x);
    const ry = Math.min(pixels[0].y, pixels[1].y);
    const rw = Math.abs(pixels[1].x - pixels[0].x);
    const rh = Math.abs(pixels[1].y - pixels[0].y);

    ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
    ctx.strokeStyle = DrawingRendererService.COLOR_BLUE;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);

    const m = this.computeMeasurementMetrics(item.anchors[0], item.anchors[1]);
    const durationStr = this.formatDuration(m.durationSeconds);
    const infoLine1 = `ΔP: ${m.priceDiff >= 0 ? '+' : ''}${m.priceDiff.toFixed(2)} (${m.percentDiff.toFixed(2)}%)`;
    const infoLine2 = `Bars: ${m.barCount} | Δt: ${durationStr}`;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.strokeStyle = DrawingRendererService.COLOR_BORDER;
    this.roundRect(ctx, rx + 4, ry + 4, 160, 34, 4, true, true);

    ctx.fillStyle = m.priceDiff >= 0 ? DrawingRendererService.COLOR_EMERALD : DrawingRendererService.COLOR_CORAL;
    ctx.font = 'bold 10px monospace';
    ctx.fillText(infoLine1, rx + 10, ry + 18);

    ctx.fillStyle = DrawingRendererService.COLOR_TEXT;
    ctx.font = '9px monospace';
    ctx.fillText(infoLine2, rx + 10, ry + 30);
  }

  public computePositionMetrics(entryPrice: number, targetPrice: number, stopPrice: number, isLong: boolean): PositionMetrics {
    const riskDistance = Math.abs(entryPrice - stopPrice);
    const rewardDistance = Math.abs(targetPrice - entryPrice);
    const rrRatio = riskDistance > 0 ? rewardDistance / riskDistance : 0;
    const riskPercent = entryPrice > 0 ? (riskDistance / entryPrice) * 100 : 0;
    const rewardPercent = entryPrice > 0 ? (rewardDistance / entryPrice) * 100 : 0;

    return {
      entryPrice,
      stopPrice,
      targetPrice,
      riskDistance,
      rewardDistance,
      riskPercent,
      rewardPercent,
      rrRatio
    };
  }

  public computeMeasurementMetrics(a0: PointAnchor, a1: PointAnchor, candleSeconds: number = 60): MeasurementMetrics {
    const priceDiff = a1.price - a0.price;
    const percentDiff = a0.price !== 0 ? (priceDiff / a0.price) * 100 : 0;
    const durationSeconds = Math.abs(a1.time - a0.time);
    const barCount = Math.max(1, Math.round(durationSeconds / candleSeconds));

    return {
      priceDiff,
      percentDiff,
      barCount,
      durationSeconds
    };
  }

  private formatDuration(seconds: number): string {
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const remMin = minutes % 60;
    if (hours < 24) return `${hours}h ${remMin}m`;
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h`;
  }

  /**
   * Hit-testing algorithm with 6px tolerance threshold.
   */
  public hitTest(
    x: number,
    y: number,
    drawings: ChartDrawingItem[],
    converter: CoordinateConverter
  ): { drawingId: string | null; anchorIndex: number | null } {
    for (let i = drawings.length - 1; i >= 0; i--) {
      const item = drawings[i];
      if (item.properties.isHidden) continue;

      const pixels: PixelPoint[] = [];
      for (const a of item.anchors) {
        const p = this.projectToPixel(a, converter);
        if (p) pixels.push(p);
      }

      // 1. Check anchor handles (8px radius)
      for (let j = 0; j < pixels.length; j++) {
        if (Math.hypot(x - pixels[j].x, y - pixels[j].y) <= this.HIT_THRESHOLD_PX + 4) {
          return { drawingId: item.id, anchorIndex: j };
        }
      }

      // 2. Check geometry lines or bounding boxes
      if (pixels.length >= 2) {
        if (
          item.toolType === ToolType.Rectangle ||
          item.toolType === ToolType.LongPosition ||
          item.toolType === ToolType.ShortPosition ||
          item.toolType === ToolType.MeasureRange
        ) {
          const minX = Math.min(pixels[0].x, pixels[1].x) - this.HIT_THRESHOLD_PX;
          const maxX = Math.max(pixels[0].x, pixels[1].x) + this.HIT_THRESHOLD_PX;
          const minY = Math.min(pixels[0].y, pixels[1].y) - this.HIT_THRESHOLD_PX;
          const maxY = Math.max(pixels[0].y, pixels[1].y) + this.HIT_THRESHOLD_PX;
          if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
            return { drawingId: item.id, anchorIndex: null };
          }
        } else {
          const dist = this.distanceToSegment(x, y, pixels[0].x, pixels[0].y, pixels[1].x, pixels[1].y);
          if (dist <= this.HIT_THRESHOLD_PX) {
            return { drawingId: item.id, anchorIndex: null };
          }
        }
      } else if (pixels.length === 1) {
        if (item.toolType === ToolType.HorizontalLine) {
          if (Math.abs(y - pixels[0].y) <= this.HIT_THRESHOLD_PX) {
            return { drawingId: item.id, anchorIndex: null };
          }
        } else if (item.toolType === ToolType.VerticalLine) {
          if (Math.abs(x - pixels[0].x) <= this.HIT_THRESHOLD_PX) {
            return { drawingId: item.id, anchorIndex: null };
          }
        } else if (item.toolType === ToolType.Text) {
          if (Math.hypot(x - pixels[0].x, y - pixels[0].y) <= 25) {
            return { drawingId: item.id, anchorIndex: null };
          }
        }
      }
    }

    return { drawingId: null, anchorIndex: null };
  }

  public distanceToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  private renderAnchorHandle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.fillStyle = DrawingRendererService.COLOR_BLUE;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderPriceTag(ctx: CanvasRenderingContext2D, width: number, y: number, price: number, color: string): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(width - 65, y - 9, 60, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(price.toFixed(2), width - 10, y + 4);
    ctx.restore();
  }

  private renderArrowHead(ctx: CanvasRenderingContext2D, from: PixelPoint, to: PixelPoint): void {
    const headlen = 12;
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - headlen * Math.cos(angle - Math.PI / 7), to.y - headlen * Math.sin(angle - Math.PI / 7));
    ctx.lineTo(to.x - headlen * Math.cos(angle + Math.PI / 7), to.y - headlen * Math.sin(angle + Math.PI / 7));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: boolean,
    stroke: boolean
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }
}
