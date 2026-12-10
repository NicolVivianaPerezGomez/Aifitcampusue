import { Injectable } from '@angular/core';
import type {
  OfflineCacheEntry,
  PendingOperation,
} from '../models/pending-operation.model';

const DB_NAME = 'aifitcampus-offline';
const DB_VERSION = 1;
const STORE_CACHE = 'cache';
const STORE_PENDING = 'pending';

/**
 * Persistencia local IndexedDB para consulta offline (nivel 2)
 * y cola de operaciones pendientes (nivel 3).
 * No guarda tokens ni credenciales.
 */
@Injectable({ providedIn: 'root' })
export class OfflineStorageService {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_PENDING)) {
          db.createObjectStore(STORE_PENDING, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
    });
    return this.dbPromise;
  }

  async guardarCache<T>(key: string, data: T): Promise<void> {
    const db = await this.openDb();
    const entry: OfflineCacheEntry<T> = {
      key,
      data,
      updatedAt: new Date().toISOString(),
    };
    await this.txPut(db, STORE_CACHE, entry);
  }

  async leerCache<T>(key: string): Promise<OfflineCacheEntry<T> | null> {
    const db = await this.openDb();
    return this.txGet<OfflineCacheEntry<T>>(db, STORE_CACHE, key);
  }

  async encolar(op: PendingOperation): Promise<void> {
    const db = await this.openDb();
    await this.txPut(db, STORE_PENDING, op);
  }

  async listarPendientes(): Promise<PendingOperation[]> {
    const db = await this.openDb();
    return this.txGetAll<PendingOperation>(db, STORE_PENDING);
  }

  async eliminarPendiente(id: string): Promise<void> {
    const db = await this.openDb();
    await this.txDelete(db, STORE_PENDING, id);
  }

  async actualizarPendiente(op: PendingOperation): Promise<void> {
    const db = await this.openDb();
    await this.txPut(db, STORE_PENDING, op);
  }

  private txPut(db: IDBDatabase, store: string, value: unknown): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('txPut'));
    });
  }

  private txGet<T>(db: IDBDatabase, store: string, key: string): Promise<T | null> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error ?? new Error('txGet'));
    });
  }

  private txGetAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('txGetAll'));
    });
  }

  private txDelete(db: IDBDatabase, store: string, key: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('txDelete'));
    });
  }
}
