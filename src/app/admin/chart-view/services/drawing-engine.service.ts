import { Injectable } from '@angular/core';

export type DrawingCategory = 'lines' | 'fibonacci' | 'shapes' | 'position' | 'measurement' | 'cursor';

export type DrawingType =
  | 'cursor'
  // Lines
  | 'trendline'
  | 'horizontal_line'
  | 'vertical_line'
  | 'ray'
  | 'extended_line'
  | 'parallel_channel'
  | 'support_resistance'
  // Fibonacci
  | 'fib_retracement'
  | 'fib_extension'
  | 'fib_fan'
  // Shapes
  | 'rectangle'
  | 'ellipse'
  | 'arrow'
  | 'brush'
  | 'text'
  // Position Planning
  | 'long_position'
  | 'short_position'
  // Measurement
  | 'measure_ruler';

export interface AnchorPoint {
  time: number;   // UTC Timestamp in seconds
  price: number;  // Financial price
}

export interface FibLevelConfig {
  ratio: number;
  label: string;
  color: string;
  visible: boolean;
}

export interface DrawingProperties {
  color: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  fillColor?: string;
  opacity?: number;
  text?: string;
  fontSize?: number;
  fibLevels?: FibLevelConfig[];
  entryPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  lotSize?: number;
  contractSize?: number;
}

export interface DrawingItem {
  id: string;
  type: DrawingType;
  anchors: AnchorPoint[];
  properties: DrawingProperties;
  isLocked: boolean;
  isVisible: boolean;
  symbol: string;
  createdAt: number;
  updatedAt: number;
}

export interface CoordinateConverters {
  timeToX: (time: number) => number | null;
  priceToY: (price: number) => number | null;
  xToTime: (x: number) => number | null;
  yToPrice: (y: number) => number | null;
}

export interface InstrumentSpecs {
  contractSize: number;
  tickSize: number;
  tickValue: number;
  pipSize: number;
  pipDecimals: number;
  currency: string;
  name: string;
  isAvailable: boolean;
}

export interface PositionCalculation {
  riskDistance: number;
  rewardDistance: number;
  riskPercent: number;
  rewardPercent: number;
  rrRatio: number;
  monetaryRisk: number;
  monetaryReward: number;
  lotSize: number;
  riskPips: number;
  rewardPips: number;
  accountEquity: number;
  riskAccountPercent: number;
  isAvailable: boolean;
  unavailableReason?: string;
}

export interface MeasurementResult {
  priceDiff: number;
  percentDiff: number;
  barCount: number;
  durationSeconds: number;
}

@Injectable({
  providedIn: 'root'
})
export class DrawingEngineService {
  // Midnight Quant Default Colors
  public static readonly COLOR_EMERALD = '#00D6A3';
  public static readonly COLOR_CORAL = '#FF5D73';
  public static readonly COLOR_BLUE = '#3B82F6';
  public static readonly COLOR_VIOLET = '#A78BFA';
  public static readonly COLOR_AMBER = '#F59E0B';
  public static readonly COLOR_TEXT = '#F3F4F6';
  public static readonly COLOR_BORDER = '#273449';

  public static readonly DEFAULT_FIB_LEVELS: FibLevelConfig[] = [
    { ratio: 0.0, label: '0.0% (0.0)', color: '#9CA3AF', visible: true },
    { ratio: 0.236, label: '23.6% (0.236)', color: '#3B82F6', visible: true },
    { ratio: 0.382, label: '38.2% (0.382)', color: '#A78BFA', visible: true },
    { ratio: 0.5, label: '50.0% (0.50)', color: '#F59E0B', visible: true },
    { ratio: 0.618, label: '61.8% (0.618)', color: '#00D6A3', visible: true },
    { ratio: 0.786, label: '78.6% (0.786)', color: '#3B82F6', visible: true },
    { ratio: 1.0, label: '100.0% (1.0)', color: '#9CA3AF', visible: true },
    { ratio: 1.618, label: '161.8% (1.618)', color: '#FF5D73', visible: true }
  ];

  // Active drawings for current symbol
  public drawings: DrawingItem[] = [];
  public selectedDrawingId: string | null = null;
  public hoveredDrawingId: string | null = null;
  public selectedAnchorIndex: number | null = null;

  // Active in-progress drawing
  public inProgressDrawing: DrawingItem | null = null;
  public currentTool: DrawingType = 'cursor';

  // Undo / Redo Memento Stacks
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private readonly MAX_STACK = 50;

  constructor() {}

  /**
   * Resets and loads drawings for a symbol.
   */
  public setDrawings(items: DrawingItem[]): void {
    this.drawings = items ? [...items] : [];
    this.selectedDrawingId = null;
    this.inProgressDrawing = null;
    this.undoStack = [];
    this.redoStack = [];
    this.recordState();
  }

  /**
   * Records a snapshot for Undo.
   */
  public recordState(): void {
    const snapshot = JSON.stringify(this.drawings);
    if (this.undoStack.length === 0 || this.undoStack[this.undoStack.length - 1] !== snapshot) {
      this.undoStack.push(snapshot);
      if (this.undoStack.length > this.MAX_STACK) {
        this.undoStack.shift();
      }
      this.redoStack = []; // Clear redo branch
    }
  }

  public canUndo(): boolean {
    return this.undoStack.length > 1;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(): void {
    if (!this.canUndo()) return;
    const current = this.undoStack.pop()!;
    this.redoStack.push(current);
    const previous = this.undoStack[this.undoStack.length - 1];
    this.drawings = JSON.parse(previous);
    this.selectedDrawingId = null;
  }

  public redo(): void {
    if (!this.canRedo()) return;
    const next = this.redoStack.pop()!;
    this.undoStack.push(next);
    this.drawings = JSON.parse(next);
    this.selectedDrawingId = null;
  }

  /**
   * Returns required anchor count for a tool type.
   */
  public getRequiredAnchorCount(type: DrawingType): number {
    switch (type) {
      case 'horizontal_line':
      case 'vertical_line':
      case 'support_resistance':
      case 'text':
        return 1;
      case 'long_position':
      case 'short_position':
      case 'fib_extension':
      case 'parallel_channel':
        return 3;
      case 'brush':
        return 100; // Continuous
      default:
        return 2; // Trendline, Fib Retracement, Rectangle, Ellipse, Position, Arrow, Ruler
    }
  }

  /**
   * Creates default properties for a tool type.
   */
  public createDefaultProperties(type: DrawingType): DrawingProperties {
    switch (type) {
      case 'long_position':
        return {
          color: DrawingEngineService.COLOR_EMERALD,
          lineWidth: 1,
          lineStyle: 'solid',
          fillColor: 'rgba(0, 214, 163, 0.15)',
          opacity: 0.15
        };
      case 'short_position':
        return {
          color: DrawingEngineService.COLOR_CORAL,
          lineWidth: 1,
          lineStyle: 'solid',
          fillColor: 'rgba(255, 93, 115, 0.15)',
          opacity: 0.15
        };
      case 'fib_retracement':
      case 'fib_extension':
      case 'fib_fan':
        return {
          color: DrawingEngineService.COLOR_BLUE,
          lineWidth: 1,
          lineStyle: 'solid',
          fibLevels: JSON.parse(JSON.stringify(DrawingEngineService.DEFAULT_FIB_LEVELS))
        };
      case 'support_resistance':
        return {
          color: DrawingEngineService.COLOR_AMBER,
          lineWidth: 1,
          lineStyle: 'dashed',
          fillColor: 'rgba(245, 158, 11, 0.12)'
        };
      case 'rectangle':
      case 'ellipse':
      case 'parallel_channel':
        return {
          color: DrawingEngineService.COLOR_VIOLET,
          lineWidth: 1,
          lineStyle: 'solid',
          fillColor: 'rgba(167, 139, 250, 0.12)',
          opacity: 0.12
        };
      case 'text':
        return {
          color: DrawingEngineService.COLOR_TEXT,
          lineWidth: 1,
          lineStyle: 'solid',
          text: 'Annotate...',
          fontSize: 12
        };
      default:
        return {
          color: DrawingEngineService.COLOR_BLUE,
          lineWidth: 1.5,
          lineStyle: 'solid'
        };
    }
  }

  /**
   * Calculates Fibonacci Retracement price levels between two anchors.
   */
  public calculateFibRetracement(anchor1: AnchorPoint, anchor2: AnchorPoint, levels: FibLevelConfig[]): { ratio: number; price: number; label: string; color: string }[] {
    const p1 = anchor1.price;
    const p2 = anchor2.price;
    const delta = p2 - p1;

    return levels.filter(lvl => lvl.visible).map(lvl => ({
      ratio: lvl.ratio,
      price: +(p1 + delta * lvl.ratio).toFixed(4),
      label: `${(lvl.ratio * 100).toFixed(1)}% (${(p1 + delta * lvl.ratio).toFixed(2)})`,
      color: lvl.color
    }));
  }

  /**
   * Institutional Instrument Metadata & Contract Specifications.
   * Strictly distinguishes between broker CFDs and Delta Exchange derivatives.
   * If specifications are unverified or unknown, isAvailable is false to prevent fabricating values.
   */
  public static getInstrumentSpecs(symbol: string): InstrumentSpecs {
    if (!symbol) {
      return { contractSize: 0, tickSize: 0, tickValue: 0, pipSize: 0, pipDecimals: 2, currency: 'USD', name: 'Unknown Specs', isAvailable: false };
    }
    const s = symbol.toUpperCase().trim();

    // 1. Delta Exchange Crypto & Gold Derivatives
    if (s === 'XAUTUSD' || s === 'PAXGUSD') {
      return { contractSize: 0.001, tickSize: 0.01, tickValue: 0.00001, pipSize: 0.1, pipDecimals: 2, currency: 'USD', name: 'Tether Gold Perp (0.001 oz)', isAvailable: true };
    }
    if (s === 'BTCUSD_DELTA' || s === 'BTCUSD_PERP') {
      return { contractSize: 0.001, tickSize: 0.1, tickValue: 0.0001, pipSize: 1.0, pipDecimals: 2, currency: 'USD', name: 'Bitcoin Delta Perp (0.001 BTC)', isAvailable: true };
    }
    if (s === 'ETHUSD_DELTA' || s === 'ETHUSD_PERP') {
      return { contractSize: 0.01, tickSize: 0.01, tickValue: 0.0001, pipSize: 1.0, pipDecimals: 2, currency: 'USD', name: 'Ethereum Delta Perp (0.01 ETH)', isAvailable: true };
    }

    // 2. Standard MT5 Metals CFDs
    if (s === 'XAUUSD' || s === 'GOLD' || s.startsWith('XAUUSD.')) {
      return { contractSize: 100, tickSize: 0.01, tickValue: 1, pipSize: 0.1, pipDecimals: 2, currency: 'USD', name: 'Gold Spot (100 oz)', isAvailable: true };
    }
    if (s === 'XAGUSD' || s === 'SILVER') {
      return { contractSize: 5000, tickSize: 0.001, tickValue: 5, pipSize: 0.01, pipDecimals: 3, currency: 'USD', name: 'Silver Spot (5000 oz)', isAvailable: true };
    }

    // 3. Crypto Standard CFD
    if (s === 'BTCUSD' || s === 'BTC') {
      return { contractSize: 1, tickSize: 0.01, tickValue: 0.01, pipSize: 1.0, pipDecimals: 2, currency: 'USD', name: 'Bitcoin (1 BTC)', isAvailable: true };
    }
    if (s === 'ETHUSD' || s === 'ETH') {
      return { contractSize: 1, tickSize: 0.01, tickValue: 0.01, pipSize: 1.0, pipDecimals: 2, currency: 'USD', name: 'Ethereum (1 ETH)', isAvailable: true };
    }

    // 4. Equity Indices
    if (s.includes('US30') || s.includes('DJ30') || s.includes('YM')) {
      return { contractSize: 1, tickSize: 1.0, tickValue: 1, pipSize: 1.0, pipDecimals: 1, currency: 'USD', name: 'US Wall St 30', isAvailable: true };
    }
    if (s.includes('NAS') || s.includes('NQ') || s.includes('USTEC')) {
      return { contractSize: 1, tickSize: 0.25, tickValue: 0.25, pipSize: 1.0, pipDecimals: 2, currency: 'USD', name: 'US Tech 100', isAvailable: true };
    }
    if (s.includes('SPX') || s.includes('ES') || s.includes('US500')) {
      return { contractSize: 1, tickSize: 0.25, tickValue: 0.25, pipSize: 1.0, pipDecimals: 2, currency: 'USD', name: 'US 500', isAvailable: true };
    }

    // 5. Standard Forex Pairs
    if (s.includes('JPY')) {
      return { contractSize: 100000, tickSize: 0.001, tickValue: 9.1, pipSize: 0.01, pipDecimals: 3, currency: 'JPY', name: 'Forex JPY (100k)', isAvailable: true };
    }
    const forexBases = ['EUR', 'GBP', 'USD', 'AUD', 'NZD', 'CAD', 'CHF'];
    if (s.length >= 6 && forexBases.some(b => s.startsWith(b))) {
      return { contractSize: 100000, tickSize: 0.0001, tickValue: 10, pipSize: 0.0001, pipDecimals: 5, currency: 'USD', name: 'Forex (100k)', isAvailable: true };
    }

    // Unverified / Unknown specification: do not fabricate arbitrary lot/contract sizes
    return {
      contractSize: 0,
      tickSize: 0,
      tickValue: 0,
      pipSize: 0.0001,
      pipDecimals: 4,
      currency: 'USD',
      name: `${s} (Unknown Specs)`,
      isAvailable: false
    };
  }

  /**
   * Generates initial 3-anchor setup for a Long or Short Position Tool.
   * Anchor 0 = Entry, Anchor 1 = Take Profit, Anchor 2 = Stop Loss.
   */
  public createDefaultPositionAnchors(
    type: DrawingType,
    time: number,
    price: number,
    symbol: string,
    barStepSeconds: number = 900
  ): AnchorPoint[] {
    const isLong = type === 'long_position';
    const specs = DrawingEngineService.getInstrumentSpecs(symbol);
    const defaultOffset = Math.max(
      specs.pipSize > 0 ? specs.pipSize * 80 : 0,
      Math.abs(price) * 0.005
    );

    const targetPrice = isLong ? price + defaultOffset * 2 : price - defaultOffset * 2;
    const stopPrice = isLong ? price - defaultOffset : price + defaultOffset;
    const safeStep = Math.max(60, Number(barStepSeconds) || 900);
    const targetTime = time + safeStep * 16;

    return [
      { time, price: +price.toFixed(specs.pipDecimals) },
      { time: targetTime, price: +targetPrice.toFixed(specs.pipDecimals) },
      { time: targetTime, price: +stopPrice.toFixed(specs.pipDecimals) }
    ];
  }

  /**
   * Calculates Long / Short Position Risk/Reward metrics with broker specifications.
   */
  public static calculatePositionMetrics(
    entryPrice: number,
    targetPrice: number,
    stopPrice: number,
    isLong: boolean,
    symbol: string = 'XAUUSD',
    accountEquity: number = 10000,
    riskAccountPercent: number = 1.0,
    userLotSize?: number
  ): PositionCalculation {
    let riskDistance = 0;
    let rewardDistance = 0;

    if (isLong) {
      rewardDistance = Math.max(0, targetPrice - entryPrice);
      riskDistance = Math.max(0, entryPrice - stopPrice);
    } else {
      rewardDistance = Math.max(0, entryPrice - targetPrice);
      riskDistance = Math.max(0, stopPrice - entryPrice);
    }

    const rrRatio = riskDistance > 0 ? +(rewardDistance / riskDistance).toFixed(2) : 0;
    const riskPercent = entryPrice > 0 ? +((riskDistance / entryPrice) * 100).toFixed(2) : 0;
    const rewardPercent = entryPrice > 0 ? +((rewardDistance / entryPrice) * 100).toFixed(2) : 0;

    const specs = DrawingEngineService.getInstrumentSpecs(symbol);
    const riskPips = specs.pipSize > 0 ? +(riskDistance / specs.pipSize).toFixed(1) : 0;
    const rewardPips = specs.pipSize > 0 ? +(rewardDistance / specs.pipSize).toFixed(1) : 0;

    if (!specs.isAvailable || specs.contractSize <= 0) {
      return {
        riskDistance: +riskDistance.toFixed(4),
        rewardDistance: +rewardDistance.toFixed(4),
        riskPercent,
        rewardPercent,
        rrRatio,
        monetaryRisk: 0,
        monetaryReward: 0,
        lotSize: 0,
        riskPips,
        rewardPips,
        accountEquity,
        riskAccountPercent,
        isAvailable: false,
        unavailableReason: `Broker contract specifications unavailable for ${symbol}`
      };
    }

    let lotSize = 0.01;
    if (userLotSize && userLotSize > 0) {
      lotSize = userLotSize;
    } else {
      const plannedRiskDollars = accountEquity * (riskAccountPercent / 100);
      if (riskDistance > 0 && specs.contractSize > 0) {
        lotSize = Math.max(0.01, +(plannedRiskDollars / (riskDistance * specs.contractSize)).toFixed(2));
      }
    }

    const monetaryRisk = +(riskDistance * lotSize * specs.contractSize).toFixed(2);
    const monetaryReward = +(rewardDistance * lotSize * specs.contractSize).toFixed(2);

    return {
      riskDistance: +riskDistance.toFixed(4),
      rewardDistance: +rewardDistance.toFixed(4),
      riskPercent,
      rewardPercent,
      rrRatio,
      monetaryRisk,
      monetaryReward,
      lotSize,
      riskPips,
      rewardPips,
      accountEquity,
      riskAccountPercent,
      isAvailable: true
    };
  }

  /**
   * Calculates measurement metrics between two points.
   */
  public calculateMeasurement(anchor1: AnchorPoint, anchor2: AnchorPoint, candleSeconds: number = 60): MeasurementResult {
    const priceDiff = +(anchor2.price - anchor1.price).toFixed(4);
    const percentDiff = anchor1.price !== 0 ? +((priceDiff / anchor1.price) * 100).toFixed(2) : 0;
    const durationSeconds = Math.abs(anchor2.time - anchor1.time);
    const barCount = Math.max(1, Math.round(durationSeconds / candleSeconds));

    return {
      priceDiff,
      percentDiff,
      barCount,
      durationSeconds
    };
  }

  /**
   * Point-to-segment Euclidean distance in screen pixels.
   */
  public distanceToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  /**
   * Hit test against existing drawings.
   */
  public hitTest(x: number, y: number, converters: CoordinateConverters, threshold: number = 8): { drawingId: string | null; anchorIndex: number | null } {
    // 1. Check anchor handles of selected drawing first
    if (this.selectedDrawingId) {
      const selected = this.drawings.find(d => d.id === this.selectedDrawingId);
      if (selected && selected.isVisible && !selected.isLocked) {
        if (selected.type === 'long_position' || selected.type === 'short_position') {
          const x0 = converters.timeToX(selected.anchors[0].time);
          const x1Raw = converters.timeToX(selected.anchors[1]?.time || selected.anchors[0].time);
          const y0 = converters.priceToY(selected.anchors[0].price);
          const y1 = converters.priceToY(selected.anchors[1]?.price || selected.anchors[0].price);
          const y2 = selected.anchors[2] ? converters.priceToY(selected.anchors[2].price) : null;

          if (x0 !== null && y0 !== null && y1 !== null) {
            const x1 = x1Raw !== null ? x1Raw : x0 + 160;
            const minX = Math.min(x0, x1);
            const boxWidth = Math.max(140, Math.abs(x1 - x0));
            const midX = minX + boxWidth / 2;
            const actualY2 = y2 !== null ? y2 : (selected.type === 'long_position' ? y0 + Math.abs(y1 - y0) / 2 : y0 - Math.abs(y0 - y1) / 2);

            // Anchor 1: Take Profit handle
            if (Math.hypot(x - midX, y - y1) <= threshold + 5) {
              return { drawingId: selected.id, anchorIndex: 1 };
            }
            // Anchor 0: Entry handle
            if (Math.hypot(x - midX, y - y0) <= threshold + 5) {
              return { drawingId: selected.id, anchorIndex: 0 };
            }
            // Anchor 2: Stop Loss handle
            if (Math.hypot(x - midX, y - actualY2) <= threshold + 5) {
              return { drawingId: selected.id, anchorIndex: 2 };
            }
            // Anchor 3: Width resize handle (right edge at entry level)
            if (Math.hypot(x - (minX + boxWidth), y - y0) <= threshold + 5) {
              return { drawingId: selected.id, anchorIndex: 3 };
            }
          }
        } else {
          for (let i = 0; i < selected.anchors.length; i++) {
            const ax = converters.timeToX(selected.anchors[i].time);
            const ay = converters.priceToY(selected.anchors[i].price);
            if (ax !== null && ay !== null && Math.hypot(x - ax, y - ay) <= threshold + 4) {
              return { drawingId: selected.id, anchorIndex: i };
            }
          }
        }
      }
    }

    // 2. Check all drawings in reverse order (top-most first)
    for (let i = this.drawings.length - 1; i >= 0; i--) {
      const d = this.drawings[i];
      if (!d.isVisible) continue;

      if (d.type === 'long_position' || d.type === 'short_position') {
        const x0 = converters.timeToX(d.anchors[0].time);
        const x1Raw = converters.timeToX(d.anchors[1]?.time || d.anchors[0].time);
        const y0 = converters.priceToY(d.anchors[0].price);
        const y1 = converters.priceToY(d.anchors[1]?.price || d.anchors[0].price);
        const y2 = d.anchors[2] ? converters.priceToY(d.anchors[2].price) : null;
        if (x0 !== null && y0 !== null && y1 !== null) {
          const x1 = x1Raw !== null ? x1Raw : x0 + 160;
          const minX = Math.min(x0, x1);
          const boxWidth = Math.max(140, Math.abs(x1 - x0));
          const actualY2 = y2 !== null ? y2 : (d.type === 'long_position' ? y0 + Math.abs(y1 - y0) / 2 : y0 - Math.abs(y0 - y1) / 2);
          const minY = Math.min(y0, y1, actualY2) - threshold;
          const maxY = Math.max(y0, y1, actualY2) + threshold;
          if (x >= minX - threshold && x <= minX + boxWidth + threshold && y >= minY && y <= maxY) {
            return { drawingId: d.id, anchorIndex: null };
          }
        }
        continue;
      }

      if (d.anchors.length >= 2) {
        const x1 = converters.timeToX(d.anchors[0].time);
        const y1 = converters.priceToY(d.anchors[0].price);
        const x2 = converters.timeToX(d.anchors[1].time);
        const y2 = converters.priceToY(d.anchors[1].price);

        if (x1 === null || y1 === null || x2 === null || y2 === null) continue;

        if (d.type === 'rectangle' || d.type === 'measure_ruler') {
          const minX = Math.min(x1, x2) - threshold;
          const maxX = Math.max(x1, x2) + threshold;
          const minY = Math.min(y1, y2) - threshold;
          const maxY = Math.max(y1, y2) + threshold;
          if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
            return { drawingId: d.id, anchorIndex: null };
          }
        } else {
          const dist = this.distanceToSegment(x, y, x1, y1, x2, y2);
          if (dist <= threshold) {
            return { drawingId: d.id, anchorIndex: null };
          }
        }
      } else if (d.anchors.length === 1) {
        const py = converters.priceToY(d.anchors[0].price);
        if (py !== null && Math.abs(y - py) <= threshold) {
          return { drawingId: d.id, anchorIndex: null };
        }
      }
    }

    return { drawingId: null, anchorIndex: null };
  }

  /**
   * Main overlay rendering loop executed via requestAnimationFrame.
   */
  public renderOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, converters: CoordinateConverters): void {
    ctx.clearRect(0, 0, width, height);

    // Render completed drawings
    for (const item of this.drawings) {
      if (!item.isVisible) continue;
      this.drawItem(ctx, item, converters, width, height, item.id === this.selectedDrawingId, item.id === this.hoveredDrawingId);
    }

    // Render in-progress drawing
    if (this.inProgressDrawing && this.inProgressDrawing.anchors.length > 0) {
      this.drawItem(ctx, this.inProgressDrawing, converters, width, height, true, false);
    }
  }

  /**
   * Renders an individual drawing item onto the canvas context.
   */
  private drawItem(
    ctx: CanvasRenderingContext2D,
    item: DrawingItem,
    c: CoordinateConverters,
    canvasWidth: number,
    canvasHeight: number,
    isSelected: boolean,
    isHovered: boolean
  ): void {
    if (item.anchors.length === 0) return;

    ctx.save();

    const props = item.properties;
    ctx.strokeStyle = isSelected ? DrawingEngineService.COLOR_BLUE : (isHovered ? '#60A5FA' : props.color);
    ctx.lineWidth = isSelected ? props.lineWidth + 1 : props.lineWidth;

    if (props.lineStyle === 'dashed') {
      ctx.setLineDash([6, 4]);
    } else if (props.lineStyle === 'dotted') {
      ctx.setLineDash([2, 3]);
    } else {
      ctx.setLineDash([]);
    }

    const pts: { x: number; y: number }[] = [];
    for (const anchor of item.anchors) {
      const x = c.timeToX(anchor.time);
      const y = c.priceToY(anchor.price);
      if (x !== null && y !== null) {
        pts.push({ x, y });
      }
    }

    if (pts.length === 0) {
      ctx.restore();
      return;
    }

    switch (item.type) {
      case 'trendline':
      case 'ray':
      case 'extended_line':
      case 'arrow':
        if (pts.length >= 2) {
          ctx.beginPath();
          if (item.type === 'extended_line') {
            const dx = pts[1].x - pts[0].x;
            const dy = pts[1].y - pts[0].y;
            if (dx !== 0) {
              const slope = dy / dx;
              ctx.moveTo(0, pts[0].y - pts[0].x * slope);
              ctx.lineTo(canvasWidth, pts[0].y + (canvasWidth - pts[0].x) * slope);
            } else {
              ctx.moveTo(pts[0].x, 0);
              ctx.lineTo(pts[0].x, canvasHeight);
            }
          } else if (item.type === 'ray') {
            const dx = pts[1].x - pts[0].x;
            const dy = pts[1].y - pts[0].y;
            const len = Math.hypot(dx, dy);
            if (len > 0) {
              ctx.moveTo(pts[0].x, pts[0].y);
              ctx.lineTo(pts[0].x + (dx / len) * 3000, pts[0].y + (dy / len) * 3000);
            }
          } else {
            ctx.moveTo(pts[0].x, pts[0].y);
            ctx.lineTo(pts[1].x, pts[1].y);
          }
          ctx.stroke();

          if (item.type === 'arrow') {
            this.drawArrowHead(ctx, pts[0].x, pts[0].y, pts[1].x, pts[1].y);
          }
        }
        break;

      case 'horizontal_line':
        ctx.beginPath();
        ctx.moveTo(0, pts[0].y);
        ctx.lineTo(canvasWidth, pts[0].y);
        ctx.stroke();
        this.drawPriceTag(ctx, canvasWidth, pts[0].y, item.anchors[0].price, props.color);
        break;

      case 'vertical_line':
        ctx.beginPath();
        ctx.moveTo(pts[0].x, 0);
        ctx.lineTo(pts[0].x, canvasHeight);
        ctx.stroke();
        break;

      case 'support_resistance':
        const zoneHeight = 18;
        ctx.fillStyle = props.fillColor || 'rgba(245, 158, 11, 0.12)';
        ctx.fillRect(0, pts[0].y - zoneHeight / 2, canvasWidth, zoneHeight);
        ctx.beginPath();
        ctx.moveTo(0, pts[0].y);
        ctx.lineTo(canvasWidth, pts[0].y);
        ctx.stroke();
        this.drawPriceTag(ctx, canvasWidth, pts[0].y, item.anchors[0].price, props.color);
        break;

      case 'rectangle':
        if (pts.length >= 2) {
          const rx = Math.min(pts[0].x, pts[1].x);
          const ry = Math.min(pts[0].y, pts[1].y);
          const rw = Math.abs(pts[1].x - pts[0].x);
          const rh = Math.abs(pts[1].y - pts[0].y);

          ctx.fillStyle = props.fillColor || 'rgba(167, 139, 250, 0.12)';
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
        break;

      case 'fib_retracement':
        if (pts.length >= 2) {
          const levels = this.calculateFibRetracement(item.anchors[0], item.anchors[1], props.fibLevels || DrawingEngineService.DEFAULT_FIB_LEVELS);
          const minX = Math.min(pts[0].x, pts[1].x);
          const maxX = Math.max(pts[0].x, pts[1].x, canvasWidth);

          for (const lvl of levels) {
            const ly = c.priceToY(lvl.price);
            if (ly !== null) {
              ctx.strokeStyle = lvl.color;
              ctx.beginPath();
              ctx.moveTo(minX, ly);
              ctx.lineTo(maxX, ly);
              ctx.stroke();

              ctx.fillStyle = lvl.color;
              ctx.font = '10px monospace';
              ctx.fillText(lvl.label, minX + 8, ly - 3);
            }
          }
        }
        break;

      case 'long_position':
      case 'short_position': {
        const x0 = c.timeToX(item.anchors[0].time);
        const y0 = c.priceToY(item.anchors[0].price);
        const targetAnchor = item.anchors[1] || item.anchors[0];
        const x1Raw = c.timeToX(targetAnchor.time);
        const y1 = c.priceToY(targetAnchor.price);
        if (x0 !== null && y0 !== null && y1 !== null) {
          const posPts = [
            { x: x0, y: y0 },
            { x: x1Raw !== null ? x1Raw : x0 + 160, y: y1 }
          ];
          this.renderPositionOverlay(ctx, item, posPts, canvasWidth, c, isSelected);
        }
        break;
      }

      case 'measure_ruler':
        if (pts.length >= 2) {
          this.renderMeasurementRuler(ctx, item, pts);
        }
        break;

      case 'brush':
        if (pts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
        }
        break;

      case 'text':
        ctx.fillStyle = DrawingEngineService.COLOR_BORDER;
        ctx.font = '12px sans-serif';
        const txt = props.text || 'Annotation';
        const tw = ctx.measureText(txt).width + 12;
        ctx.fillRect(pts[0].x, pts[0].y - 20, tw, 24);
        ctx.fillStyle = DrawingEngineService.COLOR_TEXT;
        ctx.fillText(txt, pts[0].x + 6, pts[0].y - 4);
        break;
    }

    // Draw interactive handles if selected
    if (isSelected && !item.isLocked) {
      for (let i = 0; i < pts.length; i++) {
        this.drawAnchorHandle(ctx, pts[i].x, pts[i].y, i === this.selectedAnchorIndex);
      }
    }

    ctx.restore();
  }

  private drawAnchorHandle(ctx: CanvasRenderingContext2D, x: number, y: number, isActive: boolean): void {
    ctx.save();
    ctx.fillStyle = isActive ? DrawingEngineService.COLOR_EMERALD : DrawingEngineService.COLOR_BLUE;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawPriceTag(ctx: CanvasRenderingContext2D, width: number, y: number, price: number, color: string): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(width - 70, y - 9, 65, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(price.toFixed(2), width - 10, y + 4);
    ctx.restore();
  }

  private drawArrowHead(ctx: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number): void {
    const headlen = 10;
    const angle = Math.atan2(toY - fromY, toX - fromX);
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }

  private renderPositionOverlay(
    ctx: CanvasRenderingContext2D,
    item: DrawingItem,
    pts: { x: number; y: number }[],
    width: number,
    c: CoordinateConverters,
    isSelected: boolean = false
  ): void {
    const isLong = item.type === 'long_position';
    const entryX = pts[0].x;
    const entryY = pts[0].y;
    const targetX = pts[1].x;
    const targetY = pts[1].y;

    const minX = Math.min(entryX, targetX);
    const boxWidth = Math.max(140, Math.abs(targetX - entryX));
    const maxX = minX + boxWidth;
    const midX = minX + boxWidth / 2;

    const entryPrice = item.anchors[0].price;
    const targetPrice = item.anchors[1].price;

    let stopPrice: number;
    let stopY: number;

    if (item.anchors.length >= 3 && item.anchors[2]) {
      stopPrice = item.anchors[2].price;
      const y2 = c.priceToY(stopPrice);
      stopY = y2 !== null ? y2 : (isLong ? entryY + Math.abs(targetY - entryY) / 2 : entryY - Math.abs(targetY - entryY) / 2);
    } else {
      const defaultDelta = Math.abs(targetPrice - entryPrice) / 2;
      stopPrice = isLong ? +(entryPrice - defaultDelta).toFixed(4) : +(entryPrice + defaultDelta).toFixed(4);
      item.anchors.push({ time: item.anchors[1]?.time || item.anchors[0].time, price: stopPrice });
      const y2 = c.priceToY(stopPrice);
      stopY = y2 !== null ? y2 : (isLong ? entryY + Math.abs(targetY - entryY) / 2 : entryY - Math.abs(targetY - entryY) / 2);
    }

    const specs = DrawingEngineService.getInstrumentSpecs(item.symbol);

    // 1. Target (Reward) Box - Emerald
    ctx.save();
    ctx.fillStyle = 'rgba(0, 214, 163, 0.16)';
    ctx.fillRect(minX, Math.min(entryY, targetY), boxWidth, Math.abs(targetY - entryY));
    ctx.strokeStyle = 'rgba(0, 214, 163, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(minX, Math.min(entryY, targetY), boxWidth, Math.abs(targetY - entryY));

    // 2. Stop (Risk) Box - Coral
    ctx.fillStyle = 'rgba(255, 93, 115, 0.16)';
    ctx.fillRect(minX, Math.min(entryY, stopY), boxWidth, Math.abs(stopY - entryY));
    ctx.strokeStyle = 'rgba(255, 93, 115, 0.4)';
    ctx.strokeRect(minX, Math.min(entryY, stopY), boxWidth, Math.abs(stopY - entryY));

    // 3. Take Profit Line
    ctx.strokeStyle = DrawingEngineService.COLOR_EMERALD;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(minX, targetY);
    ctx.lineTo(maxX, targetY);
    ctx.stroke();

    // 4. Entry Line
    ctx.strokeStyle = DrawingEngineService.COLOR_BLUE;
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(minX, entryY);
    ctx.lineTo(maxX, entryY);
    ctx.stroke();

    // 5. Stop Loss Line
    ctx.strokeStyle = DrawingEngineService.COLOR_CORAL;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(minX, stopY);
    ctx.lineTo(maxX, stopY);
    ctx.stroke();

    // 6. Price Tags at Right Edge
    this.drawInlinePriceTag(ctx, maxX, targetY, `TP: ${targetPrice.toFixed(specs.pipDecimals)}`, DrawingEngineService.COLOR_EMERALD);
    this.drawInlinePriceTag(ctx, maxX, entryY, `Entry: ${entryPrice.toFixed(specs.pipDecimals)}`, DrawingEngineService.COLOR_BLUE);
    this.drawInlinePriceTag(ctx, maxX, stopY, `SL: ${stopPrice.toFixed(specs.pipDecimals)}`, DrawingEngineService.COLOR_CORAL);

    // 7. Handles if Selected
    if (isSelected && !item.isLocked) {
      this.drawAnchorHandle(ctx, midX, targetY, this.selectedAnchorIndex === 1);
      this.drawAnchorHandle(ctx, midX, entryY, this.selectedAnchorIndex === 0);
      this.drawAnchorHandle(ctx, midX, stopY, this.selectedAnchorIndex === 2);
      this.drawAnchorHandle(ctx, maxX, entryY, this.selectedAnchorIndex === 3);
    }

    ctx.restore();
  }

  private drawInlinePriceTag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string): void {
    ctx.save();
    ctx.font = '10px monospace';
    const textWidth = ctx.measureText(text).width;
    const tagW = textWidth + 10;
    const tagH = 18;
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y - tagH / 2, tagW, tagH);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 6, y + 4);
    ctx.restore();
  }

  private renderMeasurementRuler(ctx: CanvasRenderingContext2D, item: DrawingItem, pts: { x: number; y: number }[]): void {
    const rx = Math.min(pts[0].x, pts[1].x);
    const ry = Math.min(pts[0].y, pts[1].y);
    const rw = Math.abs(pts[1].x - pts[0].x);
    const rh = Math.abs(pts[1].y - pts[0].y);

    ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
    ctx.strokeStyle = DrawingEngineService.COLOR_BLUE;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);

    const m = this.calculateMeasurement(item.anchors[0], item.anchors[1]);
    const infoText = `${m.priceDiff >= 0 ? '+' : ''}${m.priceDiff} (${m.percentDiff}%) | ${m.barCount} bars`;

    ctx.fillStyle = 'rgba(17, 24, 39, 0.92)';
    ctx.fillRect(rx + 4, ry + 4, 150, 20);
    ctx.fillStyle = DrawingEngineService.COLOR_TEXT;
    ctx.font = '10px monospace';
    ctx.fillText(infoText, rx + 8, ry + 17);
  }
}
