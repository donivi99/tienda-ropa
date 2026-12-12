import type { ProductInput, ProductRecord } from '../../domain/product/product.js';
import type { StockSyncProduct } from '../../domain/order/order-items.js';

export interface ProductFilters {
  genero?: string;
  tipo?: string;
  category?: string;
  activeOnly?: boolean;
}

export interface ProductRepository {
  findAll(filters?: ProductFilters): Promise<ProductRecord[]>;
  findById(id: string): Promise<ProductRecord | null>;
  findStockViewById(id: string): Promise<StockSyncProduct | null>;
  findByCreator(uid: string): Promise<ProductRecord[]>;
  create(data: ProductInput & {
    productoId: string;
    isActive: boolean;
    createdBy: string;
    createdAt: string;
    updatedAt: string;
  }): Promise<ProductRecord>;
  update(id: string, data: Record<string, unknown>): Promise<ProductRecord | null>;
  delete(id: string): Promise<boolean>;
  toggleActive(id: string): Promise<{ id: string; isActive: boolean } | null>;
  /** Decrement stock for order items inside a transaction; throws StockInsufficientError. */
  decrementStockForItems(
    items: Array<{ productId: string; selectedSize: string; quantity: number; name?: string }>,
  ): Promise<void>;
  /** Restore stock for order items (e.g. cancel after paid). */
  restoreStockForItems(
    items: Array<{ productId: string; selectedSize: string; quantity: number }>,
  ): Promise<void>;
}
