import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { needsCategoryMigration, normalizeProductCategory } from '../../../domain/product/product-category.js';

describe('domain product-category', () => {
  it('maps legacy categories to camisetas/pantalones', () => {
    assert.equal(normalizeProductCategory('camisetas-cortas'), 'camisetas');
    assert.equal(normalizeProductCategory('pantalones-largos'), 'pantalones');
    assert.equal(needsCategoryMigration('camisetas-largas'), true);
  });

  it('normalizes prefix categories', () => {
    assert.equal(normalizeProductCategory('camisetas-xyz'), 'camisetas');
    assert.equal(normalizeProductCategory('pantalones-xyz'), 'pantalones');
  });

  it('leaves unknown categories unchanged', () => {
    assert.equal(normalizeProductCategory('accesorios'), 'accesorios');
    assert.equal(needsCategoryMigration('camisetas'), false);
  });
});
