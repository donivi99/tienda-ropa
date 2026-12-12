import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatProductoId, parseProductoIdNumber } from '../../../domain/product/producto-id.js';

describe('domain producto-id', () => {
  it('formats padded TR codes', () => {
    assert.equal(formatProductoId(1), 'TR-000001');
    assert.equal(formatProductoId(42), 'TR-000042');
  });

  it('parses valid codes and rejects others', () => {
    assert.equal(parseProductoIdNumber('TR-000010'), 10);
    assert.equal(parseProductoIdNumber('XX-1'), null);
  });
});
