import type { ProductInput, ProductRecord } from '../../../domain/product/product.js';
import type { StockSyncProduct } from '../../../domain/order/order-items.js';
import { StockInsufficientError } from '../../../domain/order/errors.js';
import { normalizeProductCategory } from '../../../domain/product/product-category.js';
import type { ProductFilters, ProductRepository } from '../../ports/product-repository.js';

export class InMemoryProductRepository implements ProductRepository {
  private products = new Map<string, ProductRecord>();
  private seq = 0;

  seed(product: ProductRecord): void {
    this.products.set(product.id, { ...product });
  }

  private nextId(): string {
    this.seq += 1;
    return `prod-${this.seq}`;
  }

  async findAll(filters?: ProductFilters): Promise<ProductRecord[]> {
    let list = [...this.products.values()];
    if (filters?.genero) {
      list = list.filter((p) => p.genero === filters.genero);
    }
    if (filters?.tipo) {
      list = list.filter((p) => p.tipo === filters.tipo);
    }
    if (filters?.category) {
      list = list.filter((p) => p.category === filters.category);
    }
    list.sort((a, b) => a.price - b.price);
    if (filters?.activeOnly) {
      list = list.filter((p) => p.isActive !== false);
    }
    return list.map((p) => ({ ...p }));
  }

  async findById(id: string): Promise<ProductRecord | null> {
    const p = this.products.get(id);
    return p ? { ...p } : null;
  }

  async findStockViewById(id: string): Promise<StockSyncProduct | null> {
    const p = this.products.get(id);
    if (!p) return null;
    return {
      name: p.name,
      price: p.price,
      discountPercent: p.discountPercent,
      images: p.images,
      sizes: p.sizes,
      colors: p.colors,
      stock: { ...p.stock },
      isActive: p.isActive,
    };
  }

  async findByCreator(uid: string): Promise<ProductRecord[]> {
    return [...this.products.values()]
      .filter((p) => p.createdBy === uid)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .map((p) => ({ ...p }));
  }

  async create(
    data: ProductInput & {
      productoId: string;
      isActive: boolean;
      createdBy: string;
      createdAt: string;
      updatedAt: string;
    },
  ): Promise<ProductRecord> {
    const id = this.nextId();
    const record: ProductRecord = {
      id,
      ...data,
      category: normalizeProductCategory(data.category) as string,
    };
    this.products.set(id, record);
    return { ...record };
  }

  async update(id: string, data: Record<string, unknown>): Promise<ProductRecord | null> {
    const existing = this.products.get(id);
    if (!existing) return null;

    const { productoId: _ignored, ...rest } = data;
    const updatePayload: Record<string, unknown> = {
      ...rest,
      ...(rest.category !== undefined
        ? { category: normalizeProductCategory(rest.category as string) }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    const updated = { ...existing, ...updatePayload } as ProductRecord;
    this.products.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<boolean> {
    return this.products.delete(id);
  }

  async toggleActive(id: string): Promise<{ id: string; isActive: boolean } | null> {
    const existing = this.products.get(id);
    if (!existing) return null;
    const isActive = existing.isActive === false ? true : false;
    existing.isActive = isActive;
    existing.updatedAt = new Date().toISOString();
    return { id, isActive };
  }

  async decrementStockForItems(
    items: Array<{ productId: string; selectedSize: string; quantity: number; name?: string }>,
  ): Promise<void> {
    for (const item of items) {
      const product = this.products.get(item.productId);
      if (!product) {
        throw new Error(`Producto ${item.name ?? item.productId} no encontrado`);
      }
      const available = product.stock[item.selectedSize] ?? 0;
      if (available < item.quantity) {
        throw new StockInsufficientError(
          `Stock insuficiente para ${item.name ?? 'producto'} (talla ${item.selectedSize})`,
        );
      }
    }

    for (const item of items) {
      const product = this.products.get(item.productId)!;
      const available = product.stock[item.selectedSize] ?? 0;
      product.stock[item.selectedSize] = available - item.quantity;
    }
  }

  async restoreStockForItems(
    items: Array<{ productId: string; selectedSize: string; quantity: number }>,
  ): Promise<void> {
    for (const item of items) {
      const product = this.products.get(item.productId);
      if (!product) continue;
      const available = product.stock[item.selectedSize] ?? 0;
      product.stock[item.selectedSize] = available + item.quantity;
    }
  }

  getStock(productId: string, size: string): number {
    return this.products.get(productId)?.stock[size] ?? 0;
  }
}