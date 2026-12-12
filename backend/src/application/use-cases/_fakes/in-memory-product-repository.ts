import { StockInsufficientError } from '../../../domain/order/errors.js';
import type { StockSyncProduct } from '../../../domain/order/order-items.js';
import { normalizeProductCategory } from '../../../domain/product/product-category.js';
import type { ProductInput, ProductRecord } from '../../../domain/product/product.js';
import type { ProductFilters, ProductRepository } from '../../ports/product-repository.js';

export function createInMemoryProductRepository(
  seed: ProductRecord[] = [],
): ProductRepository & { _all: () => ProductRecord[] } {
  const products = new Map<string, ProductRecord>(seed.map((p) => [p.id, { ...p }]));

  return {
    _all: () => [...products.values()],

    async findAll(filters?: ProductFilters) {
      let list = [...products.values()];
      if (filters?.genero) list = list.filter((p) => p.genero === filters.genero);
      if (filters?.tipo) list = list.filter((p) => p.tipo === filters.tipo);
      if (filters?.category) list = list.filter((p) => p.category === filters.category);
      if (filters?.activeOnly) list = list.filter((p) => p.isActive !== false);
      return list.sort((a, b) => a.price - b.price);
    },

    async findById(id) {
      return products.get(id) ?? null;
    },

    async findStockViewById(id) {
      const p = products.get(id);
      return p ? (p as StockSyncProduct) : null;
    },

    async findByCreator(uid) {
      return [...products.values()].filter((p) => p.createdBy === uid);
    },

    async create(data) {
      const id = `prod_${products.size + 1}`;
      const record: ProductRecord = {
        id,
        ...data,
        category: normalizeProductCategory(data.category) as string,
      };
      products.set(id, record);
      return record;
    },

    async update(id, data) {
      const existing = products.get(id);
      if (!existing) return null;
      const { productoId: _ignored, ...safe } = data as Record<string, unknown> & {
        productoId?: string;
      };
      const next = {
        ...existing,
        ...safe,
        ...(safe.category !== undefined
          ? { category: normalizeProductCategory(safe.category as string) as string }
          : {}),
        updatedAt: new Date().toISOString(),
      } as ProductRecord;
      products.set(id, next);
      return next;
    },

    async delete(id) {
      return products.delete(id);
    },

    async toggleActive(id) {
      const existing = products.get(id);
      if (!existing) return null;
      const isActive = !(existing.isActive ?? true);
      products.set(id, { ...existing, isActive });
      return { id, isActive };
    },

    async decrementStockForItems(items) {
      for (const item of items) {
        const product = products.get(item.productId);
        if (!product) {
          throw new StockInsufficientError(`Producto ${item.productId} no encontrado`);
        }
        const stock = { ...(product.stock ?? {}) };
        const available = stock[item.selectedSize] ?? 0;
        if (available < item.quantity) {
          throw new StockInsufficientError(
            `Stock insuficiente para ${item.name ?? 'producto'} (talla ${item.selectedSize})`,
          );
        }
        stock[item.selectedSize] = available - item.quantity;
        products.set(item.productId, { ...product, stock });
      }
    },

    async restoreStockForItems(items) {
      for (const item of items) {
        const product = products.get(item.productId);
        if (!product) continue;
        const stock = { ...(product.stock ?? {}) };
        stock[item.selectedSize] = (stock[item.selectedSize] ?? 0) + item.quantity;
        products.set(item.productId, { ...product, stock });
      }
    },
  };
}

export function sampleProduct(overrides: Partial<ProductRecord> = {}): ProductRecord {
  return {
    id: 'prod-1',
    name: 'Camiseta',
    description: 'Test',
    price: 20,
    category: 'camisetas',
    genero: 'hombre',
    tipo: 'corto',
    images: ['https://example.com/a.jpg'],
    sizes: ['M', 'L'],
    colors: ['Negro'],
    stock: { M: 10, L: 5 },
    isActive: true,
    productoId: 'TR-000001',
    createdBy: 'admin',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}
