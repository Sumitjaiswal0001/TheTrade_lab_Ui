/**
 * Drawing Tool Data Contracts & Models for MyTradeLab Charting Engine.
 * Midnight Quant Theme: #0B0F19 (Background), #151C2C (Surface), #00D6A3 (Primary/Long), #3B82F6 (Secondary/Interactive), #FF5D73 (Loss/Short).
 * Strictly read-only financial data visualization. Zero broker order execution.
 */

export enum ToolCategory {
  Lines = 'Lines',
  Fibonacci = 'Fibonacci',
  Shapes = 'Shapes',
  Position = 'Position',
  Measurement = 'Measurement'
}

export enum ToolType {
  Cursor = 'Cursor',
  // Lines
  Trendline = 'Trendline',
  HorizontalLine = 'HorizontalLine',
  VerticalLine = 'VerticalLine',
  Ray = 'Ray',
  ExtendedLine = 'ExtendedLine',
  ParallelChannel = 'ParallelChannel',
  // Fibonacci
  FibRetracement = 'FibRetracement',
  FibExtension = 'FibExtension',
  // Shapes
  Rectangle = 'Rectangle',
  Ellipse = 'Ellipse',
  Arrow = 'Arrow',
  Brush = 'Brush',
  Text = 'Text',
  // Position Planning
  LongPosition = 'LongPosition',
  ShortPosition = 'ShortPosition',
  // Measurement
  MeasureRange = 'MeasureRange'
}

export interface PointAnchor {
  time: number;          // UTC timestamp in seconds
  price: number;         // Financial quote price
  logicalIndex?: number; // Bar index on time scale
}

export interface FibLevel {
  ratio: number;
  label: string;
  color: string;
  visible: boolean;
}

export interface DrawingProperties {
  color: string;
  strokeWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  fillOpacity?: number;
  fillColor?: string;
  fibLevels?: FibLevel[];
  isLocked?: boolean;
  isHidden?: boolean;
  text?: string;
  fontSize?: number;
  entryPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  riskRewardRatio?: number;
}

export interface ChartDrawingItem {
  id: string;
  toolType: ToolType;
  anchors: PointAnchor[];
  properties: DrawingProperties;
  createdAt?: number;
  updatedAt?: number;
}

export interface PixelPoint {
  x: number;
  y: number;
}

export interface CoordinateConverter {
  timeToX: (time: number) => number | null;
  priceToY: (price: number) => number | null;
  xToTime: (x: number) => number | null;
  yToPrice: (y: number) => number | null;
}

export interface PositionMetrics {
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  riskDistance: number;
  rewardDistance: number;
  riskPercent: number;
  rewardPercent: number;
  rrRatio: number;
}

export interface MeasurementMetrics {
  priceDiff: number;
  percentDiff: number;
  barCount: number;
  durationSeconds: number;
}
