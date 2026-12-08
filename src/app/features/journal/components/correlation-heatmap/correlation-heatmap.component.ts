import { Component, Input, OnInit, OnChanges, SimpleChanges } from '@angular/core';
import { ExcursionItem, HeatmapCell, JournalAnalyticsService } from '../../services/journal-analytics.service';

@Component({
  selector: 'app-correlation-heatmap',
  templateUrl: './correlation-heatmap.component.html',
  styleUrls: ['./correlation-heatmap.component.scss']
})
export class CorrelationHeatmapComponent implements OnInit, OnChanges {
  @Input() trades: ExcursionItem[] = [];

  public rowDimension: 'emotion' | 'mistake' = 'emotion';
  public colDimension: 'session' | 'asset' = 'session';

  public rowKeys: string[] = [];
  public colKeys: string[] = [];
  public matrix: HeatmapCell[][] = [];

  public hoveredCell: HeatmapCell | null = null;

  constructor(private analyticsService: JournalAnalyticsService) {}

  ngOnInit(): void {
    this.computeMatrix();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['trades']) {
      this.computeMatrix();
    }
  }

  public setRowDimension(dim: 'emotion' | 'mistake'): void {
    this.rowDimension = dim;
    this.computeMatrix();
  }

  public setColDimension(dim: 'session' | 'asset'): void {
    this.colDimension = dim;
    this.computeMatrix();
  }

  public computeMatrix(): void {
    const res = this.analyticsService.generateHeatmapMatrix(this.trades, this.rowDimension, this.colDimension);
    this.rowKeys = res.rowKeys;
    this.colKeys = res.colKeys;
    this.matrix = res.matrix;
  }
}
