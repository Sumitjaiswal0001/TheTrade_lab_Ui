import { Component, EventEmitter, Input, Output } from '@angular/core';
import { DrawingType, DrawingEngineService } from '../../services/drawing-engine.service';

interface ToolItem {
  id: DrawingType;
  label: string;
  icon: string;
  shortcut?: string;
  category: string;
}

@Component({
  selector: 'app-drawing-toolbar',
  templateUrl: './drawing-toolbar.component.html',
  styleUrls: ['./drawing-toolbar.component.css']
})
export class DrawingToolbarComponent {
  @Input() activeTool: DrawingType = 'cursor';
  @Input() canUndo: boolean = false;
  @Input() canRedo: boolean = false;

  @Output() toolSelected = new EventEmitter<DrawingType>();
  @Output() undoTriggered = new EventEmitter<void>();
  @Output() redoTriggered = new EventEmitter<void>();
  @Output() clearAllTriggered = new EventEmitter<void>();

  activeDropdown: string | null = null;

  lineTools: ToolItem[] = [
    { id: 'trendline', label: 'Trendline', icon: 'bi-slash-lg', shortcut: 'T', category: 'lines' },
    { id: 'ray', label: 'Ray', icon: 'bi-arrow-up-right', category: 'lines' },
    { id: 'extended_line', label: 'Extended Line', icon: 'bi-arrows-angle-expand', category: 'lines' },
    { id: 'horizontal_line', label: 'Horizontal Line', icon: 'bi-dash-lg', shortcut: 'H', category: 'lines' },
    { id: 'vertical_line', label: 'Vertical Line', icon: 'bi-pause', category: 'lines' },
    { id: 'parallel_channel', label: 'Parallel Channel', icon: 'bi-distribute-vertical', category: 'lines' },
    { id: 'support_resistance', label: 'Support / Resistance Zone', icon: 'bi-layers', category: 'lines' }
  ];

  fibTools: ToolItem[] = [
    { id: 'fib_retracement', label: 'Fib Retracement', icon: 'bi-grid-1x2', shortcut: 'F', category: 'fibonacci' },
    { id: 'fib_extension', label: 'Fib Extension', icon: 'bi-grid-3x2', category: 'fibonacci' },
    { id: 'fib_fan', label: 'Fib Fan', icon: 'bi-cone-striped', category: 'fibonacci' }
  ];

  shapeTools: ToolItem[] = [
    { id: 'rectangle', label: 'Rectangle / Zone', icon: 'bi-square', shortcut: 'R', category: 'shapes' },
    { id: 'ellipse', label: 'Ellipse', icon: 'bi-circle', category: 'shapes' },
    { id: 'arrow', label: 'Arrow', icon: 'bi-arrow-right', category: 'shapes' },
    { id: 'brush', label: 'Brush / Freehand', icon: 'bi-brush', category: 'shapes' },
    { id: 'text', label: 'Text Annotation', icon: 'bi-fonts', category: 'shapes' }
  ];

  positionTools: ToolItem[] = [
    { id: 'long_position', label: 'Long Position (Reward/Risk)', icon: 'bi-arrow-up-circle-fill', shortcut: 'L', category: 'position' },
    { id: 'short_position', label: 'Short Position (Reward/Risk)', icon: 'bi-arrow-down-circle-fill', shortcut: 'S', category: 'position' }
  ];

  selectTool(tool: DrawingType): void {
    this.activeTool = tool;
    this.activeDropdown = null;
    this.toolSelected.emit(tool);
  }

  toggleDropdown(name: string): void {
    this.activeDropdown = this.activeDropdown === name ? null : name;
  }

  onUndo(): void {
    this.undoTriggered.emit();
  }

  onRedo(): void {
    this.redoTriggered.emit();
  }

  onClear(): void {
    this.clearAllTriggered.emit();
  }
}
