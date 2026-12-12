import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryCacheStore } from '../../../adapters/cache/memory-cache.js';

describe('adapters memory-cache', () => {
  it('stores and retrieves values before TTL', () => {
    const cache = createMemoryCacheStore();
    cache.set('k', { ok: true }, 60_000);
    assert.deepEqual(cache.get('k'), { ok: true });
  });

  it('invalidates by key and prefix', () => {
    const cache = createMemoryCacheStore();
    cache.set('admin:a', 1, 60_000);
    cache.set('admin:b', 2, 60_000);
    cache.set('other', 3, 60_000);
    cache.invalidatePrefix('admin:');
    assert.equal(cache.get('admin:a'), null);
    assert.equal(cache.get('other'), 3);
    cache.invalidate('other');
    assert.equal(cache.get('other'), null);
  });
});
