import { Component, EventEmitter, Input, Output, OnInit } from '@angular/core';
import {
  ChartSettingsModel,
  ChartSettingsService,
  CandleColorConfig,
  ChartThemeConfig,
  IndicatorConfig
} from '../../services/chart-settings.service';

@Component({
  selector: 'app-chart-settings',
  templateUrl: './chart-settings.component.html',
  styleUrls: ['./chart-settings.component.css']
})
export class ChartSettingsComponent implements OnInit {
  @Input() settings!: ChartSettingsModel;
  @Output() settingsChanged = new EventEmitter<ChartSettingsModel>();
  @Output() closePanel = new EventEmitter<void>();

  activeTab: 'theme' | 'candles' | 'indicators' = 'theme';

  presetThemes = ChartSettingsService.PRESET_THEMES;

  constructor(private chartSettingsService: ChartSettingsService) {}

  ngOnInit(): void {
    if (!this.settings) {
      this.settings = this.chartSettingsService.loadSettings();
    }
  }

  // ──────── Theme Tab ────────

  onThemePropertyChange(): void {
    this.emitChange();
  }

  applyPreset(preset: { name: string; theme: ChartThemeConfig; candles: CandleColorConfig }): void {
    this.settings.theme = { ...preset.theme };
    this.settings.candles = { ...preset.candles };
    this.emitChange();
  }

  // ──────── Candle Tab ────────

  onCandlePropertyChange(): void {
    this.emitChange();
  }

  // ──────── Indicator Tab ────────

  toggleIndicator(indicator: IndicatorConfig): void {
    indicator.enabled = !indicator.enabled;
    this.emitChange();
  }

  onIndicatorPropertyChange(): void {
    this.emitChange();
  }

  addCustomSMA(): void {
    const id = 'sma_custom_' + Date.now();
    this.settings.indicators.push({
      id: id,
      type: 'sma',
      label: 'SMA Custom',
      enabled: true,
      period: 50,
      color: '#F59E0B',
      lineWidth: 1
    });
    this.emitChange();
  }

  addCustomEMA(): void {
    const id = 'ema_custom_' + Date.now();
    this.settings.indicators.push({
      id: id,
      type: 'ema',
      label: 'EMA Custom',
      enabled: true,
      period: 21,
      color: '#00D6A3',
      lineWidth: 1
    });
    this.emitChange();
  }

  addBollinger(): void {
    const id = 'bb_custom_' + Date.now();
    this.settings.indicators.push({
      id: id,
      type: 'bollinger',
      label: 'Bollinger Bands',
      enabled: true,
      period: 20,
      color: '#3B82F6',
      lineWidth: 1,
      stdDev: 2,
      upperColor: '#3B82F6',
      lowerColor: '#3B82F6',
      fillColor: 'rgba(59, 130, 246, 0.06)'
    });
    this.emitChange();
  }

  removeIndicator(index: number): void {
    this.settings.indicators.splice(index, 1);
    this.emitChange();
  }

  // ──────── General Actions ────────

  resetDefaults(): void {
    this.settings = this.chartSettingsService.resetToDefaults();
    this.emitChange();
  }

  private emitChange(): void {
    this.chartSettingsService.saveSettings(this.settings);
    this.settingsChanged.emit(this.settings);
  }

  close(): void {
    this.closePanel.emit();
  }
}
