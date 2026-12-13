import type { CacheStore } from '../../application/ports/cache-store.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/** In-process cache only. On Vercel each serverless instance has its own Map (no shared cache). */
export function createMemoryCacheStore(): CacheStore {
  const store = new Map<string, CacheEntry<unknown>>();

  return {
    get<T>(key: string): T | null {
      const entry = store.get(key);
      if (!entry) return null;
      if (Date.now() > entry.expiresAt) {
        store.delete(key);
        return null;
      }
      return entry.value as T;
    },

    set<T>(key: string, value: T, ttlMs: number): void {
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
    },

    invalidate(key: string): void {
      store.delete(key);
    },

    invalidatePrefix(prefix: string): void {
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) store.delete(key);
      }
    },
  };
}

/** Singleton store for default wiring (same process-wide map as legacy utils/cache). */
let defaultStore: CacheStore | null = null;

export function getDefaultMemoryCacheStore(): CacheStore {
  if (!defaultStore) {
    defaultStore = createMemoryCacheStore();
  }
  return defaultStore;
}
