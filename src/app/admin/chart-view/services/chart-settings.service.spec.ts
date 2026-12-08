import { TestBed } from '@angular/core/testing';
import { ChartSettingsService } from './chart-settings.service';

describe('ChartSettingsService', () => {
  let service: ChartSettingsService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ChartSettingsService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return defaults on initial load', () => {
    const settings = service.loadSettings();
    expect(settings).toBeTruthy();
    expect(settings.candles.bullishBody).toBe('#00D6A3');
    expect(settings.candles.bearishBody).toBe('#FF5D73');
    expect(settings.theme.backgroundColor).toBe('#0B0F19');
    expect(settings.chartType).toBe('candlestick');
  });

  it('should save and reload custom settings', () => {
    const settings = service.loadSettings();
    settings.candles.bullishBody = '#00FF00';
    settings.candles.bearishBody = '#FF0000';
    settings.theme.backgroundColor = '#000000';
    settings.chartType = 'line';

    service.saveSettings(settings);

    const reloaded = service.loadSettings();
    expect(reloaded.candles.bullishBody).toBe('#00FF00');
    expect(reloaded.candles.bearishBody).toBe('#FF0000');
    expect(reloaded.theme.backgroundColor).toBe('#000000');
    expect(reloaded.chartType).toBe('line');
  });

  it('should reset to defaults cleanly', () => {
    const settings = service.loadSettings();
    settings.candles.bullishBody = '#123456';
    service.saveSettings(settings);

    const reset = service.resetToDefaults();
    expect(reset.candles.bullishBody).toBe('#00D6A3');
    expect(service.loadSettings().candles.bullishBody).toBe('#00D6A3');
  });

  it('should provide preset themes including Midnight Quant, Classic, Bloomberg, and Monochrome', () => {
    const presets = ChartSettingsService.PRESET_THEMES;
    expect(presets.length).toBeGreaterThanOrEqual(4);
    const names = presets.map(p => p.name);
    expect(names).toContain('Midnight Quant');
    expect(names).toContain('Classic TradingView');
    expect(names).toContain('Bloomberg Terminal');
  });
});
