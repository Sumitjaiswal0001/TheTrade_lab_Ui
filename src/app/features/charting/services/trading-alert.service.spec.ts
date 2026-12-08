import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ToastrService } from 'ngx-toastr';
import { Subject, BehaviorSubject } from 'rxjs';
import { TradingAlertService, TradingAlert, AlertTriggerEvent } from './trading-alert.service';
import { MarketStreamService } from './market-stream.service';
import { SmcDetectorService } from './smc-detector.service';
import { LocalService } from '../../../utils/local.service';
import { ConstantData } from '../../../utils/constant-data';

describe('TradingAlertService', () => {
  let service: TradingAlertService;
  let httpMock: HttpTestingController;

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
    getAuthToken: () => 'mock-token-xyz'
  };

  const mockToastr = {
    success: jasmine.createSpy('success'),
    info: jasmine.createSpy('info'),
    warning: jasmine.createSpy('warning'),
    error: jasmine.createSpy('error')
  };

  let tickDetailSubject: BehaviorSubject<{ symbol: string; price: number; time: number } | null>;
  let candleSubject: Subject<any>;

  const mockMarketStream = {
    get lastTickDetail$() {
      return tickDetailSubject.asObservable();
    },
    get candleStream$() {
      return candleSubject.asObservable();
    },
    currentConfig: { symbol: 'XAUUSD' }
  };

  beforeEach(() => {
    localStorage.clear();
    currentMockUser = { StaffLoginId: 101, StaffName: 'Trader Alpha' };
    tickDetailSubject = new BehaviorSubject<{ symbol: string; price: number; time: number } | null>(null);
    candleSubject = new Subject<any>();

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        TradingAlertService,
        { provide: MarketStreamService, useValue: mockMarketStream },
        { provide: SmcDetectorService, useClass: SmcDetectorService },
        { provide: ToastrService, useValue: mockToastr },
        { provide: LocalService, useValue: mockLocalService }
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(TradingAlertService);

    // Remove any starter/default alerts so each test begins with a 100% clean alerts state
    const existingAlerts = service.getAlerts();
    for (const a of existingAlerts) {
      service.deleteAlert(a.id);
    }

    // Flush initial sync GET and any DELETE requests from setup
    httpMock.match(() => true).forEach(req => req.flush({ Success: true, Alerts: [] }));

    // Reset history and unread count to clean slate
    service.clearHistory();
    httpMock.match(() => true).forEach(req => req.flush({ Success: true }));

    // Mock playAlertChime to avoid AudioContext warnings in headless runner
    spyOn(service, 'playAlertChime').and.stub();
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should be created and have a clean initial state', () => {
    expect(service).toBeTruthy();
    expect(service.getAlerts().length).toBe(0);
  });

  // =========================================================================
  // 1. CROSSING ABOVE AND BELOW
  // =========================================================================
  describe('1. Crossing Above and Below Conditions', () => {
    it('should trigger CROSSING_ABOVE when price moves from at/below target to strictly above target', () => {
      const alert = service.createAlert({
        id: 'alt_cross_above',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Tick 1: Price strictly below target
      service.evaluateTick('OANDA:XAUUSD', 2740.00);
      expect(service.getAlerts().find(a => a.id === alert.id)?.status).toBe('ACTIVE');

      // Tick 2: Price crosses above target
      service.evaluateTick('OANDA:XAUUSD', 2755.00);
      const updated = service.getAlerts().find(a => a.id === alert.id);
      expect(updated?.status).toBe('TRIGGERED');
      expect(updated?.triggerPrice).toBe(2755.00);

      // Backend trigger sync call
      const evalReq = httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price');
      expect(evalReq.request.body.currentPrice).toBe(2755.00);
      evalReq.flush({ Success: true });
    });

    it('should trigger CROSSING_BELOW when price moves from at/above target to strictly below target', () => {
      const alert = service.createAlert({
        id: 'alt_cross_below',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_BELOW',
        targetValue: 2700.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Tick 1: Price at/above target
      service.evaluateTick('OANDA:XAUUSD', 2715.00);
      expect(service.getAlerts().find(a => a.id === alert.id)?.status).toBe('ACTIVE');

      // Tick 2: Price crosses strictly below target
      service.evaluateTick('OANDA:XAUUSD', 2692.00);
      const updated = service.getAlerts().find(a => a.id === alert.id);
      expect(updated?.status).toBe('TRIGGERED');
      expect(updated?.triggerPrice).toBe(2692.00);

      const evalReq = httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price');
      evalReq.flush({ Success: true });
    });
  });

  // =========================================================================
  // 2. PRICE ALREADY BEYOND THRESHOLD WHEN CREATED
  // =========================================================================
  describe('2. Price Already Beyond Threshold When Alert is Created', () => {
    it('should NOT trigger CROSSING_ABOVE if price is already above threshold before evaluation', () => {
      // Market was already trading at 2760
      service.evaluateTick('OANDA:XAUUSD', 2760.00);

      const alert = service.createAlert({
        id: 'alt_already_above',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00, // already below current price
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Next tick: price rises from 2760 to 2768 (both > 2750, no upward crossing across 2750)
      service.evaluateTick('OANDA:XAUUSD', 2768.00);
      const updated = service.getAlerts().find(a => a.id === alert.id);
      expect(updated?.status).toBe('ACTIVE'); // must NOT trigger without crossing
    });

    it('should NOT trigger CROSSING_BELOW if price is already below threshold before evaluation', () => {
      // Market was already trading at 2680
      service.evaluateTick('OANDA:XAUUSD', 2680.00);

      const alert = service.createAlert({
        id: 'alt_already_below',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_BELOW',
        targetValue: 2700.00, // already above current price
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Next tick: price drops from 2680 to 2670 (both < 2700, no downward crossing across 2700)
      service.evaluateTick('OANDA:XAUUSD', 2670.00);
      const updated = service.getAlerts().find(a => a.id === alert.id);
      expect(updated?.status).toBe('ACTIVE');
    });
  });

  // =========================================================================
  // 3. NO TRIGGER WHEN PRICE DOES NOT CROSS
  // =========================================================================
  describe('3. No Trigger When Price Does Not Cross', () => {
    it('should NOT trigger CROSSING_ABOVE when price fluctuates strictly below target', () => {
      const alert = service.createAlert({
        id: 'alt_no_cross_above',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      service.evaluateTick('OANDA:XAUUSD', 2730.00);
      service.evaluateTick('OANDA:XAUUSD', 2742.00);
      service.evaluateTick('OANDA:XAUUSD', 2749.50);

      const updated = service.getAlerts().find(a => a.id === alert.id);
      expect(updated?.status).toBe('ACTIVE');
      expect(service.getAlerts().filter(a => a.status === 'TRIGGERED').length).toBe(0);
    });

    it('should NOT trigger CROSSING_BELOW when price fluctuates strictly above target', () => {
      const alert = service.createAlert({
        id: 'alt_no_cross_below',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_BELOW',
        targetValue: 2700.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      service.evaluateTick('OANDA:XAUUSD', 2730.00);
      service.evaluateTick('OANDA:XAUUSD', 2715.00);
      service.evaluateTick('OANDA:XAUUSD', 2701.00);

      const updated = service.getAlerts().find(a => a.id === alert.id);
      expect(updated?.status).toBe('ACTIVE');
    });
  });

  // =========================================================================
  // 4. ONCE-ONLY ALERT DISARMING
  // =========================================================================
  describe('4. Once-Only Alert Disarming', () => {
    it('should disarm and transition once-only alert (isRecurring: false) to TRIGGERED status permanently', () => {
      jasmine.clock().install();
      try {
        const alert = service.createAlert({
          id: 'alt_once_only',
          symbol: 'OANDA:XAUUSD',
          condition: 'CROSSING_ABOVE',
          targetValue: 2750.00,
          isRecurring: false
        });
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

        // Trigger once
        service.evaluateTick('OANDA:XAUUSD', 2745.00);
        service.evaluateTick('OANDA:XAUUSD', 2755.00);
        expect(service.getAlerts().find(a => a.id === alert.id)?.status).toBe('TRIGGERED');
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });

        // Advance past debounce
        jasmine.clock().tick(3500);

        // Price dips and recrosses
        service.evaluateTick('OANDA:XAUUSD', 2740.00);
        service.evaluateTick('OANDA:XAUUSD', 2760.00);

        // Should still be TRIGGERED and NOT re-triggered
        expect(service.getAlerts().find(a => a.id === alert.id)?.status).toBe('TRIGGERED');
        httpMock.expectNone(ConstantData.getApiUrl() + 'alerts/evaluate-price');
      } finally {
        jasmine.clock().uninstall();
      }
    });
  });

  // =========================================================================
  // 5. EVERY-TIME ALERT REARMING
  // =========================================================================
  describe('5. Every-Time Alert Rearming', () => {
    it('should temporarily disarm recurring alert and re-arm when price dips back below threshold', () => {
      jasmine.clock().install();
      try {
        const alert = service.createAlert({
          id: 'alt_recurring',
          symbol: 'OANDA:XAUUSD',
          condition: 'CROSSING_ABOVE',
          targetValue: 2750.00,
          isRecurring: true
        });
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

        // Trigger 1
        service.evaluateTick('OANDA:XAUUSD', 2745.00);
        service.evaluateTick('OANDA:XAUUSD', 2755.00);

        let currentAlert = service.getAlerts().find(a => a.id === alert.id);
        expect(currentAlert?.status).toBe('ACTIVE'); // remains active
        expect(currentAlert?.armed).toBe(false); // disarmed until dip
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });

        jasmine.clock().tick(3500);

        // Price stays above target at 2758: should NOT trigger because armed is false
        service.evaluateTick('OANDA:XAUUSD', 2758.00);
        httpMock.expectNone(ConstantData.getApiUrl() + 'alerts/evaluate-price');

        // Price dips below target to 2740: re-arms the alert
        service.evaluateTick('OANDA:XAUUSD', 2740.00);
        currentAlert = service.getAlerts().find(a => a.id === alert.id);
        expect(currentAlert?.armed).toBe(true);

        // Price rallies above target again to 2756: Trigger 2!
        service.evaluateTick('OANDA:XAUUSD', 2756.00);
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });
      } finally {
        jasmine.clock().uninstall();
      }
    });
  });

  // =========================================================================
  // 6. DUPLICATE TICK PREVENTION
  // =========================================================================
  describe('6. Duplicate Tick Prevention', () => {
    it('should suppress evaluation when consecutive incoming ticks have identical price', () => {
      const alert = service.createAlert({
        id: 'alt_dup_test',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Initial price 2740
      service.evaluateTick('OANDA:XAUUSD', 2740.00);

      // Crossing tick to 2755
      service.evaluateTick('OANDA:XAUUSD', 2755.00);
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });

      // Duplicate tick with identical price 2755.00
      service.evaluateTick('OANDA:XAUUSD', 2755.00);
      httpMock.expectNone(ConstantData.getApiUrl() + 'alerts/evaluate-price');
      expect(service.getAlerts().find(a => a.id === alert.id)?.status).toBe('TRIGGERED');
    });
  });

  // =========================================================================
  // 7. RAPID RECROSSING AND 3-SECOND DEBOUNCE
  // =========================================================================
  describe('7. Rapid Recrossing and 3-Second Debounce', () => {
    it('should suppress rapid recrossing within 3 seconds and allow triggering once 3 seconds elapse', () => {
      jasmine.clock().install();
      try {
        const alert = service.createAlert({
          id: 'alt_debounce_test',
          symbol: 'OANDA:XAUUSD',
          condition: 'CROSSING_ABOVE',
          targetValue: 2750.00,
          isRecurring: true
        });
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

        // Trigger 1 at t=0
        service.evaluateTick('OANDA:XAUUSD', 2745.00);
        service.evaluateTick('OANDA:XAUUSD', 2755.00);
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });

        // Advance 1 second (still in debounce window)
        jasmine.clock().tick(1000);

        // Price dips and crosses back within 1s
        service.evaluateTick('OANDA:XAUUSD', 2742.00);
        service.evaluateTick('OANDA:XAUUSD', 2758.00);

        // Suppressed by recentlyTriggeredIds debounce set
        httpMock.expectNone(ConstantData.getApiUrl() + 'alerts/evaluate-price');

        // Advance remaining 2.5 seconds (total > 3s)
        jasmine.clock().tick(2500);

        // Price dips and rallies after debounce window
        service.evaluateTick('OANDA:XAUUSD', 2744.00);
        service.evaluateTick('OANDA:XAUUSD', 2759.00);

        // Second trigger allowed!
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });
        expect(service.getAlerts().find(a => a.id === alert.id)?.status).toBe('ACTIVE');
      } finally {
        jasmine.clock().uninstall();
      }
    });
  });

  // =========================================================================
  // 8. SYMBOL ISOLATION
  // =========================================================================
  describe('8. Symbol Isolation', () => {
    it('should strictly isolate alerts by symbol and never trigger from ticks of different symbols', () => {
      const goldAlert = service.createAlert({
        id: 'alt_gold',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Ticks arrive on BTCUSDT and EURUSD with crossing price
      service.evaluateTick('BINANCE:BTCUSDT', 2755.00);
      service.evaluateTick('FX:EURUSD', 2755.00);

      // Gold alert must remain untouched
      expect(service.getAlerts().find(a => a.id === goldAlert.id)?.status).toBe('ACTIVE');
      httpMock.expectNone(ConstantData.getApiUrl() + 'alerts/evaluate-price');

      // Ticks arrive on Gold with canonical match
      service.evaluateTick('XAUUSD', 2740.00);
      service.evaluateTick('XAUUSD', 2755.00);
      expect(service.getAlerts().find(a => a.id === goldAlert.id)?.status).toBe('TRIGGERED');
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });
    });
  });

  // =========================================================================
  // 9. EXPIRED ALERTS
  // =========================================================================
  describe('9. Expired Alerts', () => {
    it('should mark alert as EXPIRED and prevent triggering when expiresAt is in the past', () => {
      const pastTime = new Date(Date.now() - 60000).toISOString();
      const alert = service.createAlert({
        id: 'alt_expired',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        expiresAt: pastTime,
        expirationOption: 'custom',
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Tick crosses price level
      service.evaluateTick('OANDA:XAUUSD', 2740.00);
      service.evaluateTick('OANDA:XAUUSD', 2755.00);

      const currentAlert = service.getAlerts().find(a => a.id === alert.id);
      expect(currentAlert?.status).toBe('EXPIRED');
      expect(mockToastr.warning).toHaveBeenCalledWith(jasmine.stringMatching(/expired/i), 'Alert Expired');
      httpMock.expectNone(ConstantData.getApiUrl() + 'alerts/evaluate-price');
    });
  });

  // =========================================================================
  // 10. INVALID OR MISSING PRICES
  // =========================================================================
  describe('10. Invalid or Missing Prices', () => {
    it('should gracefully handle zero, negative, NaN, null, and empty symbols without crashing', () => {
      const alert = service.createAlert({
        id: 'alt_robustness',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Stream emits null or invalid tick
      tickDetailSubject.next(null);
      tickDetailSubject.next({ symbol: 'OANDA:XAUUSD', price: 0, time: Date.now() });
      tickDetailSubject.next({ symbol: 'OANDA:XAUUSD', price: -500, time: Date.now() });

      // Direct calls with invalid data
      service.evaluateTick('', 2755.00);
      service.evaluateTick('OANDA:XAUUSD', NaN);

      // Alert must remain ACTIVE and untouched
      expect(service.getAlerts().find(a => a.id === alert.id)?.status).toBe('ACTIVE');
      httpMock.expectNone(ConstantData.getApiUrl() + 'alerts/evaluate-price');
    });
  });

  // =========================================================================
  // 11. BROWSER NOTIFICATION PERMISSION DENIED
  // =========================================================================
  describe('11. Browser Notification Permission Denied', () => {
    it('should handle denied permission gracefully without throwing errors during trigger', async () => {
      const origNotification = (window as any).Notification;
      (window as any).Notification = {
        permission: 'denied',
        requestPermission: () => Promise.resolve('denied')
      };

      try {
        const permission = await service.requestBrowserNotificationPermission();
        expect(permission).toBe('denied');

        const alert = service.createAlert({
          id: 'alt_denied_notif',
          symbol: 'OANDA:XAUUSD',
          condition: 'CROSSING_ABOVE',
          targetValue: 2750.00,
          browserNotification: true,
          isRecurring: false
        });
        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

        // Trigger alert
        expect(() => {
          service.evaluateTick('OANDA:XAUUSD', 2740.00);
          service.evaluateTick('OANDA:XAUUSD', 2755.00);
        }).not.toThrow();

        httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });
      } finally {
        (window as any).Notification = origNotification;
      }
    });
  });

  // =========================================================================
  // 12. BACKEND API FAILURE AND LOCAL/SERVER SYNCHRONIZATION
  // =========================================================================
  describe('12. Backend API Failure and Local/Server Synchronization', () => {
    it('should maintain local alert state even when backend POST /api/alerts fails with HTTP 500', () => {
      const alert = service.createAlert({
        id: 'alt_backend_fail',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });

      // Backend fails
      const req = httpMock.expectOne(ConstantData.getApiUrl() + 'alerts');
      req.flush({ Message: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });

      // Local state is still preserved
      const stored = service.getAlerts().find(a => a.id === alert.id);
      expect(stored).toBeDefined();
      expect(stored?.status).toBe('ACTIVE');

      // LocalStorage is also intact
      const localData = JSON.parse(localStorage.getItem('mytradelab_alerts_v2:101') || '[]');
      expect(localData.some((a: any) => a.id === alert.id)).toBeTrue();
    });

    it('should synchronize alerts from backend when syncAlertsFromBackend succeeds', () => {
      const serverAlerts = [
        {
          id: 'server_alt_1',
          symbol: 'OANDA:XAUUSD',
          targetValue: 2780.00,
          condition: 'CROSSING_ABOVE',
          alertType: 'PRICE',
          isRecurring: true,
          status: 'ACTIVE',
          soundEnabled: true,
          browserNotification: false
        }
      ];

      service.syncAlertsFromBackend();
      const req = httpMock.expectOne(ConstantData.getApiUrl() + 'alerts');
      req.flush({ Success: true, Alerts: serverAlerts });

      const alerts = service.getAlerts();
      expect(alerts.length).toBe(1);
      expect(alerts[0].id).toBe('server_alt_1');
      expect(alerts[0].targetValue).toBe(2780.00);
    });

    it('should retain local alerts if syncAlertsFromBackend fails with network error', () => {
      service.createAlert({
        id: 'alt_retained_on_offline',
        symbol: 'OANDA:XAUUSD',
        targetValue: 2750.00
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Trigger sync which fails
      service.syncAlertsFromBackend();
      const req = httpMock.expectOne(ConstantData.getApiUrl() + 'alerts');
      req.error(new ErrorEvent('Network error'));

      // Alert was not wiped
      expect(service.getAlerts().length).toBe(1);
      expect(service.getAlerts()[0].id).toBe('alt_retained_on_offline');
    });
  });

  // =========================================================================
  // 13. USER ISOLATION
  // =========================================================================
  describe('13. Multi-User Isolation', () => {
    it('should strictly partition alerts in localStorage between User 101 and User 202', () => {
      // User 101 creates alert
      currentMockUser = { StaffLoginId: 101, StaffName: 'Trader Alpha' };
      service.createAlert({
        id: 'user101_alert',
        symbol: 'OANDA:XAUUSD',
        targetValue: 2750.00
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      const rawUser101 = localStorage.getItem('mytradelab_alerts_v2:101');
      expect(rawUser101).toContain('user101_alert');

      // Now User 202 instantiates the service
      currentMockUser = { StaffLoginId: 202, StaffName: 'Trader Beta' };
      localStorage.setItem('mytradelab_alerts_v2:202', JSON.stringify([]));

      const serviceUser202 = new TradingAlertService(
        mockMarketStream as any,
        new SmcDetectorService(),
        mockToastr as any,
        TestBed.inject(TradingAlertService)['http'],
        mockLocalService as any
      );
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true, Alerts: [] });

      const user202Alerts = serviceUser202.getAlerts();
      expect(user202Alerts.some(a => a.id === 'user101_alert')).toBeFalse();
    });
  });

  // =========================================================================
  // 14. ALERT HISTORY PERSISTENCE
  // =========================================================================
  describe('14. Alert History Persistence', () => {
    it('should record trigger events in historySubject and unreadCount, and persist to localStorage', () => {
      service.createAlert({
        id: 'alt_history_test',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      // Trigger
      service.evaluateTick('OANDA:XAUUSD', 2740.00);
      service.evaluateTick('OANDA:XAUUSD', 2755.00);
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });

      let history: AlertTriggerEvent[] = [];
      service.history$.subscribe(h => history = h);

      expect(history.length).toBe(1);
      expect(history[0].alert.id).toBe('alt_history_test');
      expect(history[0].triggerPrice).toBe(2755.00);
      expect(history[0].unread).toBe(true);

      let unread = 0;
      service.unreadCount$.subscribe(u => unread = u);
      expect(unread).toBe(1);

      // Verify localStorage persistence
      const rawHistory = localStorage.getItem('mytradelab_alert_history_v2:101');
      expect(rawHistory).not.toBeNull();
      const parsed = JSON.parse(rawHistory!);
      expect(parsed.length).toBe(1);
      expect(parsed[0].alert.id).toBe('alt_history_test');
    });

    it('should mark all history as read and clear history', () => {
      service.createAlert({
        id: 'alt_history_clear',
        symbol: 'OANDA:XAUUSD',
        condition: 'CROSSING_ABOVE',
        targetValue: 2750.00,
        isRecurring: false
      });
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts').flush({ Success: true });

      service.evaluateTick('OANDA:XAUUSD', 2740.00);
      service.evaluateTick('OANDA:XAUUSD', 2755.00);
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/evaluate-price').flush({ Success: true });

      // Mark all read
      service.markAllAsRead();
      let unread = 0;
      service.unreadCount$.subscribe(u => unread = u);
      expect(unread).toBe(0);

      // Clear history
      service.clearHistory();
      httpMock.expectOne(ConstantData.getApiUrl() + 'alerts/history/clear').flush({ Success: true });

      let history: AlertTriggerEvent[] = [];
      service.history$.subscribe(h => history = h);
      expect(history.length).toBe(0);

      const rawHistory = localStorage.getItem('mytradelab_alert_history_v2:101');
      expect(JSON.parse(rawHistory || '[]').length).toBe(0);
    });
  });
});
