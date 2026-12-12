import { getDefaultMemoryCacheStore } from '../adapters/cache/memory-cache.js';

const cache = getDefaultMemoryCacheStore();

export function getCached<T>(key: string): T | null {
  return cache.get<T>(key);
}

export function setCached<T>(key: string, value: T, ttlMs: number): void {
  cache.set(key, value, ttlMs);
}

export function invalidateCache(key: string): void {
  cache.invalidate(key);
}

export function invalidateCachePrefix(prefix: string): void {
  cache.invalidatePrefix(prefix);
}
