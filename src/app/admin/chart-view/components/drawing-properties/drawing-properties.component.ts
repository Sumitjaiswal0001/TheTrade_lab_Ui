import { Component, EventEmitter, Input, Output } from '@angular/core';
import { DrawingItem, DrawingEngineService, PositionCalculation, InstrumentSpecs } from '../../services/drawing-engine.service';

@Component({
  selector: 'app-drawing-properties',
  templateUrl: './drawing-properties.component.html',
  styleUrls: ['./drawing-properties.component.css']
})
export class DrawingPropertiesComponent {
  @Input() selectedItem: DrawingItem | null = null;

  @Output() propertyChanged = new EventEmitter<void>();
  @Output() deleteRequested = new EventEmitter<void>();
  @Output() duplicateRequested = new EventEmitter<void>();
  @Output() flipDirectionRequested = new EventEmitter<void>();
  @Output() lockToggled = new EventEmitter<void>();
  @Output() closeRequested = new EventEmitter<void>();

  colorSwatches = [
    '#00D6A3', // Emerald
    '#FF5D73', // Coral
    '#3B82F6', // Blue
    '#A78BFA', // Violet
    '#F59E0B', // Amber
    '#F3F4F6'  // Text White
  ];

  get isPositionTool(): boolean {
    return !!this.selectedItem && (this.selectedItem.type === 'long_position' || this.selectedItem.type === 'short_position');
  }

  get isLong(): boolean {
    return this.selectedItem?.type === 'long_position';
  }

  get entryPrice(): number {
    return this.selectedItem?.anchors[0]?.price ?? 0;
  }
  set entryPrice(v: number) {
    if (this.selectedItem && this.selectedItem.anchors[0]) {
      this.selectedItem.anchors[0].price = +v;
      this.selectedItem.updatedAt = Date.now();
      this.propertyChanged.emit();
    }
  }

  get targetPrice(): number {
    return this.selectedItem?.anchors[1]?.price ?? 0;
  }
  set targetPrice(v: number) {
    if (this.selectedItem && this.selectedItem.anchors[1]) {
      this.selectedItem.anchors[1].price = +v;
      this.selectedItem.updatedAt = Date.now();
      this.propertyChanged.emit();
    }
  }

  get stopPrice(): number {
    return this.selectedItem?.anchors[2]?.price ?? 0;
  }
  set stopPrice(v: number) {
    if (this.selectedItem) {
      if (!this.selectedItem.anchors[2]) {
        this.selectedItem.anchors[2] = { time: this.selectedItem.anchors[1]?.time || this.selectedItem.anchors[0].time, price: +v };
      } else {
        this.selectedItem.anchors[2].price = +v;
      }
      this.selectedItem.updatedAt = Date.now();
      this.propertyChanged.emit();
    }
  }

  get lotSize(): number {
    return this.selectedItem?.properties?.lotSize ?? 0.01;
  }
  set lotSize(v: number) {
    if (this.selectedItem) {
      this.selectedItem.properties.lotSize = Math.max(0.01, +v);
      this.selectedItem.updatedAt = Date.now();
      this.propertyChanged.emit();
    }
  }

  get positionMetrics(): PositionCalculation | null {
    if (!this.isPositionTool || !this.selectedItem) return null;
    const entry = this.entryPrice;
    const target = this.targetPrice;
    const stop = this.stopPrice;
    return DrawingEngineService.calculatePositionMetrics(
      entry,
      target,
      stop,
      this.isLong,
      this.selectedItem.symbol,
      10000,
      1.0,
      this.selectedItem.properties.lotSize
    );
  }

  get instrumentSpecs(): InstrumentSpecs {
    return DrawingEngineService.getInstrumentSpecs(this.selectedItem?.symbol || '');
  }

  setColor(color: string): void {
    if (!this.selectedItem) return;
    this.selectedItem.properties.color = color;
    this.propertyChanged.emit();
  }

  setLineWidth(width: number): void {
    if (!this.selectedItem) return;
    this.selectedItem.properties.lineWidth = width;
    this.propertyChanged.emit();
  }

  setLineStyle(style: 'solid' | 'dashed' | 'dotted'): void {
    if (!this.selectedItem) return;
    this.selectedItem.properties.lineStyle = style;
    this.propertyChanged.emit();
  }

  toggleLock(): void {
    if (!this.selectedItem) return;
    this.selectedItem.isLocked = !this.selectedItem.isLocked;
    this.lockToggled.emit();
  }

  deleteDrawing(): void {
    this.deleteRequested.emit();
  }

  duplicateDrawing(): void {
    this.duplicateRequested.emit();
  }

  flipDirection(): void {
    this.flipDirectionRequested.emit();
  }

  closeToolbar(): void {
    this.closeRequested.emit();
  }
}
