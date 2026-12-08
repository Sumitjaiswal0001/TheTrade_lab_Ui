import { Injectable, Optional } from '@angular/core';
import { DrawingItem } from './drawing-engine.service';
import { LocalService } from '../../../utils/local.service';
import { AppService } from '../../../utils/app.service';

@Injectable({
  providedIn: 'root'
})
export class DrawingStorageService {
  public static readonly PRIMARY_KEY_PREFIX = 'mytradelab_drawings_v1:';
  private static readonly LEGACY_PREFIX = 'mytravelab_chart_drawings_';

  constructor(
    private localService: LocalService,
    @Optional() private appService?: AppService
  ) {}

  /**
   * Normalizes any symbol input to a canonical clean uppercase symbol.
   * Strips exchange/broker prefixes (e.g. OANDA:XAUUSD -> XAUUSD, BINANCE:BTCUSDT -> BTCUSDT)
   * and removes delimiters (/, _, -, .).
   */
  public static normalizeSymbol(symbol: string): string {
    if (!symbol) return 'XAUUSD';
    let s = symbol.trim().toUpperCase();
    if (s.includes(':')) {
      s = s.split(':')[1];
    }
    s = s.replace(/[\/\_\-\.]/g, '');
    if (s === 'BTCUSD') s = 'BTCUSDT';
    if (s === 'ETHUSD') s = 'ETHUSDT';
    return s || 'XAUUSD';
  }

  /**
   * Safely resolves the stable numeric/string user ID of the authenticated user.
   * Never exposes or uses email addresses, passwords, tokens, or other secrets.
   */
  public getAuthenticatedUserId(): string {
    try {
      const raw = this.localService.getData(this.localService.employeeDetail);
      if (raw) {
        const user = JSON.parse(raw);
        if (user && user.StaffLoginId != null && user.StaffLoginId !== '') {
          return String(user.StaffLoginId).trim();
        }
        if (user && user.StaffId != null && user.StaffId !== '') {
          return String(user.StaffId).trim();
        }
        if (user && user.UserId != null && user.UserId !== '') {
          return String(user.UserId).trim();
        }
      }
    } catch {}
    return 'anonymous';
  }

  /**
   * Generates the multi-user isolated storage key:
   * mytradelab_drawings_v1:{stableUserId}:{canonicalSymbol}
   */
  public getStorageKey(symbol: string, userId?: string): string {
    const uid = userId || this.getAuthenticatedUserId();
    const clean = DrawingStorageService.normalizeSymbol(symbol);
    return `${DrawingStorageService.PRIMARY_KEY_PREFIX}${uid}:${clean}`;
  }

  /**
   * Saves drawings array for the given symbol to local-first storage.
   * Strictly isolated per authenticated user and canonical symbol.
   */
  public saveDrawings(symbol: string, drawings: DrawingItem[], userId?: string): boolean {
    try {
      const clean = DrawingStorageService.normalizeSymbol(symbol);
      const key = this.getStorageKey(clean, userId);
      const validDrawings = Array.isArray(drawings)
        ? drawings.filter(item => item && item.id && item.type && Array.isArray(item.anchors))
        : [];
      const payload = JSON.stringify(validDrawings);
      localStorage.setItem(key, payload);

      // Asynchronously sync to SQL Server
      if (this.appService) {
        this.appService.saveChartDrawingsBatch(clean, validDrawings).subscribe({
          error: (err: any) => console.warn('Cloud drawing sync warning:', err?.message || err)
        });
      }
      return true;
    } catch (e) {
      console.error('Failed to persist chart drawings to local storage:', e);
      return false;
    }
  }

  /**
   * Asynchronously fetches drawings from SQL Server and synchronizes with local storage.
   */
  public syncFromServer(symbol: string, callback?: (drawings: DrawingItem[]) => void): void {
    if (!this.appService) return;
    const clean = DrawingStorageService.normalizeSymbol(symbol);
    this.appService.getChartDrawings(clean).subscribe({
      next: (res: any) => {
        if (res && res.IsSuccess && Array.isArray(res.Data) && res.Data.length > 0) {
          const serverItems: DrawingItem[] = res.Data.map((d: any) => ({
            id: d.id,
            type: d.type,
            anchors: d.anchors || [],
            style: d.style || {},
            text: d.text || '',
            isLocked: d.isLocked || false
          }));

          const key = this.getStorageKey(clean);
          localStorage.setItem(key, JSON.stringify(serverItems));
          if (callback) {
            callback(serverItems);
          }
        }
      },
      error: () => {}
    });
  }

  /**
   * Loads drawings array for the given symbol from local-first storage.
   * Checks primary multi-user isolated key first; if empty, searches legacy keys and migrates forward.
   */
  public loadDrawings(symbol: string, userId?: string): DrawingItem[] {
    try {
      const uid = userId || this.getAuthenticatedUserId();
      const clean = DrawingStorageService.normalizeSymbol(symbol);
      const primaryKey = this.getStorageKey(clean, uid);
      
      // 1. Try reading from primary canonical storage key
      const data = localStorage.getItem(primaryKey);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(item => item && item.id && item.type && Array.isArray(item.anchors));
        }
      }

      // 2. Safe Legacy Migration: Search ONLY legacy keys belonging to this user
      const migrated = this.searchAndMigrateLegacyDrawings(clean, symbol, uid);
      if (migrated && migrated.length > 0) {
        this.saveDrawings(clean, migrated, uid);
        return migrated;
      }

      return [];
    } catch (e) {
      console.warn('Corrupt drawing payload detected for:', symbol);
      return [];
    }
  }

  /**
   * Searches for legacy drawings across older storage key formats and migrates them forward.
   * STRICT SAFETY:
   * - Never migrates drawings belonging to another user ID.
   * - Never deletes legacy data during read/migration.
   */
  private searchAndMigrateLegacyDrawings(cleanSymbol: string, rawSymbol: string, currentUserId: string): DrawingItem[] {
    try {
      // Check legacy format with explicit userId: 'mytravelab_chart_drawings_{currentUserId}_{cleanSymbol}'
      if (currentUserId !== 'anonymous') {
        const userSpecificKey = `${DrawingStorageService.LEGACY_PREFIX}${currentUserId}_${cleanSymbol}`;
        const rawData = localStorage.getItem(userSpecificKey);
        if (rawData) {
          const parsed = JSON.parse(rawData);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const valid = parsed.filter(item => item && item.id && item.type && Array.isArray(item.anchors));
            if (valid.length > 0) return valid;
          }
        }

        // Check if raw symbol had an exchange prefix under this same userId
        const rawUpper = (rawSymbol || '').toUpperCase();
        if (rawUpper && rawUpper !== cleanSymbol) {
          const rawKey = `${DrawingStorageService.LEGACY_PREFIX}${currentUserId}_${rawUpper}`;
          const rawVal = localStorage.getItem(rawKey);
          if (rawVal) {
            const parsed = JSON.parse(rawVal);
            if (Array.isArray(parsed) && parsed.length > 0) {
              const valid = parsed.filter(item => item && item.id && item.type && Array.isArray(item.anchors));
              if (valid.length > 0) return valid;
            }
          }
        }
      }

      // Fallback: check un-scoped v1 key from the immediate prior version 'mytradelab_drawings_v1:{cleanSymbol}'
      // This preserves any drawings created during single-namespace testing
      const unScopedV1Key = `${DrawingStorageService.PRIMARY_KEY_PREFIX}${cleanSymbol}`;
      const unScopedData = localStorage.getItem(unScopedV1Key);
      if (unScopedData) {
        const parsed = JSON.parse(unScopedData);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(item => item && item.id && item.type && Array.isArray(item.anchors));
          if (valid.length > 0) {
            return valid;
          }
        }
      }
    } catch {}
    return [];
  }

  /**
   * Clears drawings for a symbol from local storage for the specified or current user.
   */
  public clearDrawings(symbol: string, userId?: string): void {
    const uid = userId || this.getAuthenticatedUserId();
    const clean = DrawingStorageService.normalizeSymbol(symbol);
    const primaryKey = this.getStorageKey(clean, uid);
    localStorage.removeItem(primaryKey);

    // Only clean up legacy key for THIS specific user
    if (uid !== 'anonymous') {
      const userSpecificKey = `${DrawingStorageService.LEGACY_PREFIX}${uid}_${clean}`;
      localStorage.removeItem(userSpecificKey);
    }

    if (this.appService) {
      this.appService.clearChartDrawings(clean).subscribe({
        error: () => {}
      });
    }
  }
}
