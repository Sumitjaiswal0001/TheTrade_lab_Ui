import { Injectable } from '@angular/core';

/**
 * Chart visual customization settings — persisted per-user in localStorage.
 * Covers chart background/grid theming, candlestick color overrides, and indicator toggles.
 */

export interface CandleColorConfig {
  bullishBody: string;
  bearishBody: string;
  bullishWick: string;
  bearishWick: string;
  bullishBorder: string;
  bearishBorder: string;
  borderVisible: boolean;
}

export interface ChartThemeConfig {
  backgroundColor: string;
  textColor: string;
  gridVertColor: string;
  gridHorzColor: string;
  crosshairColor: string;
  scalesBorderColor: string;
  volumeBullishColor: string;
  volumeBearishColor: string;
  volumeVisible: boolean;
  volumeHeightPercent: number;
}

export type IndicatorType = 'sma' | 'ema' | 'bollinger' | 'rsi' | 'macd' | 'vwap';

export interface IndicatorConfig {
  id: string;
  type: IndicatorType;
  label: string;
  enabled: boolean;
  period: number;
  color: string;
  lineWidth: number;
  // Bollinger-specific
  stdDev?: number;
  upperColor?: string;
  lowerColor?: string;
  fillColor?: string;
  // MACD-specific
  fastPeriod?: number;
  slowPeriod?: number;
  signalPeriod?: number;
  signalColor?: string;
  histogramBullColor?: string;
  histogramBearColor?: string;
}

export interface ChartSettingsModel {
  candles: CandleColorConfig;
  theme: ChartThemeConfig;
  indicators: IndicatorConfig[];
  chartType: 'candlestick' | 'bar' | 'line' | 'area';
}

@Injectable({
  providedIn: 'root'
})
export class ChartSettingsService {

  private static readonly STORAGE_KEY = 'mytradelab_chart_settings';

  // ──────────── Default Midnight Quant Palette ────────────
  public static readonly DEFAULT_CANDLE_COLORS: CandleColorConfig = {
    bullishBody: '#00D6A3',
    bearishBody: '#FF5D73',
    bullishWick: '#00D6A3',
    bearishWick: '#FF5D73',
    bullishBorder: '#00D6A3',
    bearishBorder: '#FF5D73',
    borderVisible: true
  };

  public static readonly DEFAULT_THEME: ChartThemeConfig = {
    backgroundColor: '#0B0F19',
    textColor: '#9CA3AF',
    gridVertColor: '#161B26',
    gridHorzColor: '#161B26',
    crosshairColor: '#9CA3AF',
    scalesBorderColor: '#273449',
    volumeBullishColor: 'rgba(0, 214, 163, 0.4)',
    volumeBearishColor: 'rgba(255, 93, 115, 0.4)',
    volumeVisible: true,
    volumeHeightPercent: 18
  };

  public static readonly PRESET_THEMES: { name: string; theme: ChartThemeConfig; candles: CandleColorConfig }[] = [
    {
      name: 'Midnight Quant',
      theme: { ...ChartSettingsService.DEFAULT_THEME },
      candles: { ...ChartSettingsService.DEFAULT_CANDLE_COLORS }
    },
    {
      name: 'Classic TradingView',
      theme: {
        backgroundColor: '#131722',
        textColor: '#D1D4DC',
        gridVertColor: '#1E222D',
        gridHorzColor: '#1E222D',
        crosshairColor: '#758696',
        scalesBorderColor: '#2A2E39',
        volumeBullishColor: 'rgba(38, 166, 154, 0.5)',
        volumeBearishColor: 'rgba(239, 83, 80, 0.5)',
        volumeVisible: true,
        volumeHeightPercent: 18
      },
      candles: {
        bullishBody: '#26A69A',
        bearishBody: '#EF5350',
        bullishWick: '#26A69A',
        bearishWick: '#EF5350',
        bullishBorder: '#26A69A',
        bearishBorder: '#EF5350',
        borderVisible: true
      }
    },
    {
      name: 'Bloomberg Terminal',
      theme: {
        backgroundColor: '#000000',
        textColor: '#FF8800',
        gridVertColor: '#1A1A1A',
        gridHorzColor: '#1A1A1A',
        crosshairColor: '#FF8800',
        scalesBorderColor: '#333333',
        volumeBullishColor: 'rgba(0, 180, 0, 0.5)',
        volumeBearishColor: 'rgba(255, 60, 60, 0.5)',
        volumeVisible: true,
        volumeHeightPercent: 18
      },
      candles: {
        bullishBody: '#00B400',
        bearishBody: '#FF3C3C',
        bullishWick: '#00B400',
        bearishWick: '#FF3C3C',
        bullishBorder: '#00B400',
        bearishBorder: '#FF3C3C',
        borderVisible: true
      }
    },
    {
      name: 'Monochrome',
      theme: {
        backgroundColor: '#0E0E0E',
        textColor: '#AAAAAA',
        gridVertColor: '#1A1A1A',
        gridHorzColor: '#1A1A1A',
        crosshairColor: '#666666',
        scalesBorderColor: '#2A2A2A',
        volumeBullishColor: 'rgba(200, 200, 200, 0.3)',
        volumeBearishColor: 'rgba(100, 100, 100, 0.3)',
        volumeVisible: true,
        volumeHeightPercent: 18
      },
      candles: {
        bullishBody: '#E0E0E0',
        bearishBody: '#505050',
        bullishWick: '#CCCCCC',
        bearishWick: '#666666',
        bullishBorder: '#E0E0E0',
        bearishBorder: '#505050',
        borderVisible: true
      }
    },
    {
      name: 'Ocean Blue',
      theme: {
        backgroundColor: '#0A1628',
        textColor: '#7EB5D6',
        gridVertColor: '#122240',
        gridHorzColor: '#122240',
        crosshairColor: '#4A90D9',
        scalesBorderColor: '#1B3A5C',
        volumeBullishColor: 'rgba(56, 189, 248, 0.4)',
        volumeBearishColor: 'rgba(251, 146, 60, 0.4)',
        volumeVisible: true,
        volumeHeightPercent: 18
      },
      candles: {
        bullishBody: '#38BDF8',
        bearishBody: '#FB923C',
        bullishWick: '#38BDF8',
        bearishWick: '#FB923C',
        bullishBorder: '#38BDF8',
        bearishBorder: '#FB923C',
        borderVisible: true
      }
    }
  ];

  public static readonly DEFAULT_INDICATORS: IndicatorConfig[] = [
    {
      id: 'sma_20',
      type: 'sma',
      label: 'SMA 20',
      enabled: false,
      period: 20,
      color: '#F59E0B',
      lineWidth: 1
    },
    {
      id: 'sma_50',
      type: 'sma',
      label: 'SMA 50',
      enabled: false,
      period: 50,
      color: '#3B82F6',
      lineWidth: 1
    },
    {
      id: 'sma_200',
      type: 'sma',
      label: 'SMA 200',
      enabled: false,
      period: 200,
      color: '#A78BFA',
      lineWidth: 1
    },
    {
      id: 'ema_9',
      type: 'ema',
      label: 'EMA 9',
      enabled: false,
      period: 9,
      color: '#00D6A3',
      lineWidth: 1
    },
    {
      id: 'ema_21',
      type: 'ema',
      label: 'EMA 21',
      enabled: false,
      period: 21,
      color: '#FF5D73',
      lineWidth: 1
    },
    {
      id: 'bollinger_20',
      type: 'bollinger',
      label: 'Bollinger Bands (20, 2)',
      enabled: false,
      period: 20,
      color: '#3B82F6',
      lineWidth: 1,
      stdDev: 2,
      upperColor: '#3B82F6',
      lowerColor: '#3B82F6',
      fillColor: 'rgba(59, 130, 246, 0.06)'
    }
  ];

  constructor() {}

  /**
   * Load saved chart settings from localStorage (user-scoped).
   */
  public loadSettings(): ChartSettingsModel {
    try {
      const raw = localStorage.getItem(ChartSettingsService.STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ChartSettingsModel>;
        const themeDefaults = { ...ChartSettingsService.DEFAULT_THEME };
        return {
          candles: parsed.candles ? { ...ChartSettingsService.DEFAULT_CANDLE_COLORS, ...parsed.candles } : { ...ChartSettingsService.DEFAULT_CANDLE_COLORS },
          theme: parsed.theme ? { ...themeDefaults, ...parsed.theme } : themeDefaults,
          indicators: parsed.indicators && Array.isArray(parsed.indicators) ? parsed.indicators : JSON.parse(JSON.stringify(ChartSettingsService.DEFAULT_INDICATORS)),
          chartType: parsed.chartType || 'candlestick'
        };
      }
    } catch (e) {
      console.warn('Failed to parse chart settings, using defaults');
    }
    return this.getDefaults();
  }

  /**
   * Save current chart settings to localStorage.
   */
  public saveSettings(settings: ChartSettingsModel): void {
    try {
      localStorage.setItem(ChartSettingsService.STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save chart settings to localStorage');
    }
  }

  /**
   * Returns a fresh copy of default settings.
   */
  public getDefaults(): ChartSettingsModel {
    return {
      candles: { ...ChartSettingsService.DEFAULT_CANDLE_COLORS },
      theme: { ...ChartSettingsService.DEFAULT_THEME },
      indicators: JSON.parse(JSON.stringify(ChartSettingsService.DEFAULT_INDICATORS)),
      chartType: 'candlestick'
    };
  }

  /**
   * Reset all settings to Midnight Quant defaults.
   */
  public resetToDefaults(): ChartSettingsModel {
    const defaults = this.getDefaults();
    this.saveSettings(defaults);
    return defaults;
  }
}
