import { Injectable } from '@angular/core';
import { CandleBar, TimeframeId } from './chart-data.service';

/**
 * Local-First IndexedDB persistence engine for high-volume historical candle archives.
 * Bypasses localStorage quota limits (~5MB) to store gigabyte-scale multi-year tick/bar data
 * with zero SQL Server schema changes or network round-trips.
 */

export interface StoredCandleRecord {
  id: string; // compound key: `${symbol}_${timeframe}_${time}`
  symbol: string;
  timeframe: string;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface CandleArchiveMetadata {
  symbol: string;
  timeframe: string;
  barCount: number;
  firstBarTime: number;
  lastBarTime: number;
  importedAt: number;
  source: string;
}

@Injectable({
  providedIn: 'root'
})
export class IndexedDbService {
  private static readonly DB_NAME = 'MyTradeLab_MarketData';
  private static readonly DB_VERSION = 1;
  private static readonly STORE_CANDLES = 'candles';
  private static readonly STORE_META = 'metadata';

  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor() {}

  /**
   * Opens or initializes the IndexedDB database with safety timeout and blocked handling.
   */
  private getDb(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not available in this environment.'));
        return;
      }

      const timeoutId = setTimeout(() => {
        reject(new Error('IndexedDB connection timed out after 5000ms.'));
      }, 5000);

      const request = indexedDB.open(IndexedDbService.DB_NAME, IndexedDbService.DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Candles store with compound index
        if (!db.objectStoreNames.contains(IndexedDbService.STORE_CANDLES)) {
          const candleStore = db.createObjectStore(IndexedDbService.STORE_CANDLES, { keyPath: 'id' });
          candleStore.createIndex('symbol_tf', ['symbol', 'timeframe'], { unique: false });
          candleStore.createIndex('symbol_tf_time', ['symbol', 'timeframe', 'time'], { unique: true });
        }

        // Archive metadata store
        if (!db.objectStoreNames.contains(IndexedDbService.STORE_META)) {
          db.createObjectStore(IndexedDbService.STORE_META, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        clearTimeout(timeoutId);
        resolve(request.result);
      };

      request.onerror = () => {
        clearTimeout(timeoutId);
        reject(request.error || new Error('Failed to open IndexedDB database.'));
      };

      request.onblocked = () => {
        clearTimeout(timeoutId);
        reject(new Error('IndexedDB database upgrade blocked by an active tab.'));
      };
    });

    return this.dbPromise;
  }

  /**
   * Stores an array of validated CandleBars for a given symbol and timeframe.
   * Duplicate timestamps within the same symbol/timeframe are automatically replaced.
   */
  public async saveCandles(symbol: string, timeframe: TimeframeId, candles: CandleBar[], source: string = 'MT5_CSV'): Promise<number> {
    if (!candles || candles.length === 0) return 0;
    const db = await this.getDb();

    return new Promise((resolve, reject) => {
      const tx = db.transaction([IndexedDbService.STORE_CANDLES, IndexedDbService.STORE_META], 'readwrite');
      const candleStore = tx.objectStore(IndexedDbService.STORE_CANDLES);
      const metaStore = tx.objectStore(IndexedDbService.STORE_META);

      let savedCount = 0;
      let minTime = Infinity;
      let maxTime = -Infinity;

      for (const c of candles) {
        const record: StoredCandleRecord = {
          id: `${symbol}_${timeframe}_${c.time}`,
          symbol,
          timeframe,
          time: c.time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          volume: c.volume
        };

        candleStore.put(record);
        savedCount++;

        if (c.time < minTime) minTime = c.time;
        if (c.time > maxTime) maxTime = c.time;
      }

      // Record archive metadata
      const meta: CandleArchiveMetadata = {
        symbol,
        timeframe,
        barCount: savedCount,
        firstBarTime: minTime,
        lastBarTime: maxTime,
        importedAt: Date.now(),
        source
      };
      metaStore.put({ id: `${symbol}_${timeframe}`, ...meta });

      tx.oncomplete = () => resolve(savedCount);
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Retrieves historical candles for symbol and timeframe, sorted chronologically ascending.
   * Filters out malformed records to guarantee Lightweight Charts compliance.
   */
  public async getCandles(symbol: string, timeframe: TimeframeId): Promise<CandleBar[]> {
    const db = await this.getDb();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(IndexedDbService.STORE_CANDLES, 'readonly');
      const store = tx.objectStore(IndexedDbService.STORE_CANDLES);
      const index = store.index('symbol_tf');
      const range = IDBKeyRange.only([symbol, timeframe]);
      const request = index.getAll(range);

      request.onsuccess = () => {
        const records: StoredCandleRecord[] = request.result || [];
        // Filter out malformed records
        const validRecords = records.filter(r => 
          r && typeof r.time === 'number' && isFinite(r.time) && r.time > 0 &&
          isFinite(r.open) && isFinite(r.high) && isFinite(r.low) && isFinite(r.close) &&
          r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0 &&
          r.high >= r.low && r.high >= r.open && r.high >= r.close &&
          r.low <= r.open && r.low <= r.close
        );

        // Sort strictly ascending
        validRecords.sort((a, b) => a.time - b.time);

        // Deduplicate identical timestamps (retain latest)
        const deduped: CandleBar[] = [];
        for (const r of validRecords) {
          const bar: CandleBar = {
            time: r.time,
            open: r.open,
            high: r.high,
            low: r.low,
            close: r.close,
            volume: r.volume !== undefined && isFinite(r.volume) && r.volume >= 0 ? r.volume : undefined
          };
          if (deduped.length > 0 && deduped[deduped.length - 1].time === bar.time) {
            deduped[deduped.length - 1] = bar;
          } else {
            deduped.push(bar);
          }
        }

        resolve(deduped);
      };

      request.onerror = () => reject(request.error || new Error('Failed to read candles from IndexedDB.'));
      tx.onerror = () => reject(tx.error || new Error('Transaction error reading candles.'));
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted reading candles.'));
    });
  }

  /**
   * Retrieves archive metadata for a symbol and timeframe (e.g. freshness, bar count).
   */
  public async getMetadata(symbol: string, timeframe: TimeframeId): Promise<CandleArchiveMetadata | null> {
    const db = await this.getDb();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(IndexedDbService.STORE_META, 'readonly');
      const store = tx.objectStore(IndexedDbService.STORE_META);
      const request = store.get(`${symbol}_${timeframe}`);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clears historical candles for a specific symbol and timeframe.
   */
  public async clearCandles(symbol: string, timeframe: TimeframeId): Promise<void> {
    const db = await this.getDb();

    return new Promise((resolve, reject) => {
      const tx = db.transaction([IndexedDbService.STORE_CANDLES, IndexedDbService.STORE_META], 'readwrite');
      const candleStore = tx.objectStore(IndexedDbService.STORE_CANDLES);
      const metaStore = tx.objectStore(IndexedDbService.STORE_META);
      const index = candleStore.index('symbol_tf');
      const range = IDBKeyRange.only([symbol, timeframe]);

      const cursorRequest = index.openCursor(range);
      cursorRequest.onsuccess = (event: any) => {
        const cursor = event.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };

      metaStore.delete(`${symbol}_${timeframe}`);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
