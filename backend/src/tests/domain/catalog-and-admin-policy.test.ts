import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  needsCategoryMigration,
  normalizeProductCategory,
} from '../../domain/product/product-category.js';
import { formatProductoId, parseProductoIdNumber } from '../../domain/product/producto-id.js';
import {
  PROTECTED_ADMIN_EMAIL,
  getProtectedAdminEmail,
  isProtectedAdminEmail,
} from '../../domain/user/admin-policy.js';

describe('Domain · catalog ids/categories and protected admin', () => {
  // --- Catalog ---
  it('normalizes legacy product categories into camisetas / pantalones', () => {
    assert.equal(normalizeProductCategory('camisetas-cortas'), 'camisetas');
    assert.equal(normalizeProductCategory('pantalones-largos'), 'pantalones');
    assert.equal(needsCategoryMigration('camisetas-cortas'), true);
  });

  it('formats and parses TR product codes', () => {
    assert.equal(formatProductoId(7), 'TR-000007');
    assert.equal(parseProductoIdNumber('TR-000007'), 7);
    assert.equal(parseProductoIdNumber('bad'), null);
  });

  // --- Auth policy ---
  it('treats the seed admin email as protected (env override wins)', () => {
    assert.equal(isProtectedAdminEmail(PROTECTED_ADMIN_EMAIL), true);
    assert.equal(isProtectedAdminEmail('user@test.com'), false);
    assert.equal(getProtectedAdminEmail('custom@admin.com'), 'custom@admin.com');
  });
});
