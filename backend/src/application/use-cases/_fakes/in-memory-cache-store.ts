import type { CacheStore } from '../../ports/cache-store.js';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

export class InMemoryCacheStore implements CacheStore {
  private store = new Map<string, CacheEntry>();
  readonly invalidatedKeys = new Set<string>();
  readonly invalidatedPrefixes: string[] = [];

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  invalidate(key: string): void {
    this.invalidatedKeys.add(key);
    this.store.delete(key);
  }

  invalidatePrefix(prefix: string): void {
    this.invalidatedPrefixes.push(prefix);
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clearInvalidationLog(): void {
    this.invalidatedKeys.clear();
    this.invalidatedPrefixes.length = 0;
  }
}