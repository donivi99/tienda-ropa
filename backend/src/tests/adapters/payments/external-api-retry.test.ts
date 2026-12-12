import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isRetryableHttpStatus,
  withExternalApiRetry,
} from '../../../adapters/payments/external-api-retry.js';

describe('adapters external-api-retry', () => {
  it('marks 408, 429 and 5xx as retryable', () => {
    assert.equal(isRetryableHttpStatus(408), true);
    assert.equal(isRetryableHttpStatus(429), true);
    assert.equal(isRetryableHttpStatus(503), true);
    assert.equal(isRetryableHttpStatus(400), false);
  });

  it('retries until success within maxAttempts', async () => {
    let attempts = 0;
    const result = await withExternalApiRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error('transient');
        return 'ok';
      },
      { maxAttempts: 3, baseDelayMs: 1 },
    );
    assert.equal(result, 'ok');
    assert.equal(attempts, 3);
  });

  it('stops when shouldRetry returns false', async () => {
    let attempts = 0;
    await assert.rejects(
      () =>
        withExternalApiRetry(
          async () => {
            attempts += 1;
            throw new Error('fatal');
          },
          { maxAttempts: 5, baseDelayMs: 1, shouldRetry: () => false },
        ),
      /fatal/,
    );
    assert.equal(attempts, 1);
  });
});
