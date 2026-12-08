import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { DrawingStorageService } from './drawing-storage.service';
import { DrawingItem } from './drawing-engine.service';
import { LocalService } from '../../../utils/local.service';

describe('DrawingStorageService', () => {
  let service: DrawingStorageService;

  let currentMockUser: any = { StaffLoginId: 101, StaffName: 'Trader Alpha' };

  const mockLocalService = {
    employeeDetail: '455115dfsdfs',
    getData: (key: string) => {
      if (key === '455115dfsdfs') {
        return currentMockUser ? JSON.stringify(currentMockUser) : '';
      }
      return '';
    },
    saveData: () => {},
    encrypt: (t: string) => t,
    decrypt: (t: string) => t
  };

  beforeEach(() => {
    currentMockUser = { StaffLoginId: 101, StaffName: 'Trader Alpha' };
    TestBed.configureTestingModule({
      imports: [ RouterTestingModule.withRoutes([]) ],
      providers: [
        { provide: LocalService, useValue: mockLocalService }
      ]
    });
    service = TestBed.inject(DrawingStorageService);
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should generate multi-user isolated storage keys in format mytradelab_drawings_v1:{stableUserId}:{canonicalSymbol}', () => {
    const keyGold = service.getStorageKey('OANDA:XAUUSD');
    const keyBtc = service.getStorageKey('BINANCE:BTCUSDT');
    const keyEuro = service.getStorageKey('FX:EURUSD');

    expect(keyGold).toBe('mytradelab_drawings_v1:101:XAUUSD');
    expect(keyBtc).toBe('mytradelab_drawings_v1:101:BTCUSDT');
    expect(keyEuro).toBe('mytradelab_drawings_v1:101:EURUSD');
  });

  it('should strictly isolate drawings between two different authenticated users on the same symbol', () => {
    const drawingUser101: DrawingItem = {
      id: 'draw_user101',
      type: 'horizontal_line',
      anchors: [{ time: 1000, price: 2750.50 }],
      properties: { color: '#00D6A3', lineWidth: 2, lineStyle: 'solid' },
      isLocked: false,
      isVisible: true,
      symbol: 'XAUUSD',
      createdAt: 1000,
      updatedAt: 1000
    };

    const drawingUser202: DrawingItem = {
      id: 'draw_user202',
      type: 'trendline',
      anchors: [{ time: 1000, price: 2600 }, { time: 2000, price: 2700 }],
      properties: { color: '#FF3B30', lineWidth: 2, lineStyle: 'solid' },
      isLocked: false,
      isVisible: true,
      symbol: 'XAUUSD',
      createdAt: 1000,
      updatedAt: 1000
    };

    // User 101 saves Gold drawing
    currentMockUser = { StaffLoginId: 101, StaffName: 'Trader Alpha' };
    service.saveDrawings('XAUUSD', [drawingUser101]);

    // User 202 logs in and saves different Gold drawing
    currentMockUser = { StaffLoginId: 202, StaffName: 'Trader Beta' };
    service.saveDrawings('XAUUSD', [drawingUser202]);

    // Verify User 202 only sees User 202's drawing
    const user202Loaded = service.loadDrawings('XAUUSD');
    expect(user202Loaded.length).toBe(1);
    expect(user202Loaded[0].id).toBe('draw_user202');

    // Switch back to User 101 and verify User 101 only sees User 101's drawing
    currentMockUser = { StaffLoginId: 101, StaffName: 'Trader Alpha' };
    const user101Loaded = service.loadDrawings('XAUUSD');
    expect(user101Loaded.length).toBe(1);
    expect(user101Loaded[0].id).toBe('draw_user101');
  });

  it('should NEVER migrate another user\'s legacy drawings into current user\'s namespace', () => {
    const foreignDrawing: DrawingItem = {
      id: 'foreign_xau_draw',
      type: 'rectangle',
      anchors: [{ time: 1000, price: 2600 }, { time: 2000, price: 2650 }],
      properties: { color: '#FF9500', lineWidth: 1, lineStyle: 'solid' },
      isLocked: false,
      isVisible: true,
      symbol: 'XAUUSD',
      createdAt: 1000,
      updatedAt: 1000
    };

    // Legacy drawings belonging to foreign user 999
    localStorage.setItem('mytravelab_chart_drawings_999_XAUUSD', JSON.stringify([foreignDrawing]));

    // Current user is 101
    currentMockUser = { StaffLoginId: 101, StaffName: 'Trader Alpha' };
    const loaded = service.loadDrawings('XAUUSD');

    // Must NOT see foreign drawings
    expect(loaded).toEqual([]);
    // Primary key for user 101 must NOT have foreign drawings
    expect(localStorage.getItem('mytradelab_drawings_v1:101:XAUUSD')).toBeNull();
    // Legacy data must remain intact in local storage
    expect(localStorage.getItem('mytravelab_chart_drawings_999_XAUUSD')).toBeTruthy();
  });

  it('should safely migrate legacy drawings belonging to the current user without deleting legacy data', () => {
    const user101LegacyDrawing: DrawingItem = {
      id: 'legacy_xau_101',
      type: 'fib_retracement',
      anchors: [{ time: 1000, price: 2700 }, { time: 2000, price: 2750 }],
      properties: { color: '#00D6A3', lineWidth: 1, lineStyle: 'solid' },
      isLocked: false,
      isVisible: true,
      symbol: 'XAUUSD',
      createdAt: 1000,
      updatedAt: 1000
    };

    // Stored under legacy key specifically for user 101
    localStorage.setItem('mytravelab_chart_drawings_101_XAUUSD', JSON.stringify([user101LegacyDrawing]));

    currentMockUser = { StaffLoginId: 101, StaffName: 'Trader Alpha' };
    const loaded = service.loadDrawings('OANDA:XAUUSD');

    expect(loaded.length).toBe(1);
    expect(loaded[0].id).toBe('legacy_xau_101');

    // Migrated into the user-isolated primary key
    const primaryStored = localStorage.getItem('mytradelab_drawings_v1:101:XAUUSD');
    expect(primaryStored).toBeTruthy();
    expect(JSON.parse(primaryStored!).length).toBe(1);

    // Legacy key is preserved (not deleted)
    expect(localStorage.getItem('mytravelab_chart_drawings_101_XAUUSD')).toBeTruthy();
  });

  it('should isolate drawings across symbols (XAUUSD, BTCUSDT, EURUSD) for the same user', () => {
    const goldDrawing: DrawingItem = {
      id: 'draw_gold',
      type: 'trendline',
      anchors: [{ time: 1000, price: 2700 }, { time: 2000, price: 2750 }],
      properties: { color: '#FFD700', lineWidth: 2, lineStyle: 'solid' },
      isLocked: false,
      isVisible: true,
      symbol: 'XAUUSD',
      createdAt: 1000,
      updatedAt: 1000
    };

    const btcDrawing: DrawingItem = {
      id: 'draw_btc',
      type: 'horizontal_line',
      anchors: [{ time: 1000, price: 72000 }],
      properties: { color: '#F7931A', lineWidth: 2, lineStyle: 'solid' },
      isLocked: false,
      isVisible: true,
      symbol: 'BTCUSDT',
      createdAt: 1000,
      updatedAt: 1000
    };

    const e盤Drawing: DrawingItem = {
      id: 'draw_eur',
      type: 'ray',
      anchors: [{ time: 1000, price: 1.0850 }, { time: 2000, price: 1.0900 }],
      properties: { color: '#007AFF', lineWidth: 2, lineStyle: 'solid' },
      isLocked: false,
      isVisible: true,
      symbol: 'EURUSD',
      createdAt: 1000,
      updatedAt: 1000
    };

    service.saveDrawings('XAUUSD', [goldDrawing]);
    service.saveDrawings('BTCUSDT', [btcDrawing]);
    service.saveDrawings('EURUSD', [e盤Drawing]);

    const loadedGold = service.loadDrawings('XAUUSD');
    const loadedBtc = service.loadDrawings('BTCUSDT');
    const loadedEur = service.loadDrawings('EURUSD');

    expect(loadedGold.length).toBe(1);
    expect(loadedGold[0].id).toBe('draw_gold');

    expect(loadedBtc.length).toBe(1);
    expect(loadedBtc[0].id).toBe('draw_btc');

    expect(loadedEur.length).toBe(1);
    expect(loadedEur[0].id).toBe('draw_eur');
  });

  it('should handle corrupt JSON gracefully and return empty array', () => {
    const key = service.getStorageKey('BTCUSD');
    localStorage.setItem(key, '{ invalid json string ');

    const loaded = service.loadDrawings('BTCUSD');
    expect(loaded).toEqual([]);
  });
});
