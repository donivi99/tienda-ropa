import { getEffectivePrice } from '../pricing.js';
import type { OrderItem, OrderItemInput, StockAdjustment } from './order.js';

export type { OrderItemInput, StockAdjustment };

export interface StockSyncProduct {
  name?: string;
  price?: number;
  discountPercent?: number;
  images?: string[];
  sizes?: string[];
  colors?: string[];
  stock?: Record<string, number>;
  isActive?: boolean;
}

export function computeAppliedQuantity(requestedQuantity: number, availableQuantity: number): number {
  if (requestedQuantity < 1) return 0;
  return Math.max(0, Math.min(requestedQuantity, Math.max(0, availableQuantity)));
}

export function assertValidOrderItemQuantity(quantity: number): void {
  if (typeof quantity !== 'number' || quantity < 1 || quantity > 99) {
    throw new Error('Ítem de pedido inválido');
  }
}

export function syncSingleOrderItemWithStock(
  item: OrderItem,
  product: StockSyncProduct | null | undefined,
): { item: OrderItem | null; adjustment: StockAdjustment | null } {
  if (!product) {
    throw new Error(`Producto ${item.name ?? item.productId} no encontrado`);
  }

  if (product.isActive === false) {
    throw new Error(`Producto ${product.name ?? item.name ?? 'producto'} no disponible`);
  }

  if (typeof product.price !== 'number' || product.price <= 0) {
    throw new Error(`Precio de producto inválido para ${product.name ?? item.name ?? 'producto'}`);
  }

  if (!product.sizes?.includes(item.selectedSize)) {
    throw new Error(`Talla no válida para ${product.name ?? item.name ?? 'producto'}`);
  }

  const colorMatch = product.colors?.some(
    (color) => color.toLowerCase() === item.selectedColor.toLowerCase(),
  );
  if (!colorMatch) {
    throw new Error(`Color no válido para ${product.name ?? item.name ?? 'producto'}`);
  }

  const available = product.stock?.[item.selectedSize] ?? 0;
  const appliedQuantity = computeAppliedQuantity(item.quantity, available);
  const name = product.name ?? item.name ?? 'Producto';

  if (appliedQuantity === 0) {
    return {
      item: null,
      adjustment: {
        productId: item.productId,
        name,
        selectedSize: item.selectedSize,
        requestedQuantity: item.quantity,
        availableQuantity: available,
        appliedQuantity: 0,
      },
    };
  }

  const resolvedItem: OrderItem = {
    productId: item.productId,
    name,
    price: getEffectivePrice(product.price, product.discountPercent),
    selectedSize: item.selectedSize,
    selectedColor: item.selectedColor,
    quantity: appliedQuantity,
    image: product.images?.[0] ?? item.image ?? '',
  };

  const adjustment =
    appliedQuantity !== item.quantity
      ? {
          productId: item.productId,
          name,
          selectedSize: item.selectedSize,
          requestedQuantity: item.quantity,
          availableQuantity: available,
          appliedQuantity,
        }
      : null;

  return { item: resolvedItem, adjustment };
}

/** Strict resolve for create-order: requires full stock. */
export function resolveOrderItemFromProduct(
  item: OrderItemInput,
  product: StockSyncProduct | null | undefined,
): OrderItem {
  if (!item.productId || typeof item.quantity !== 'number' || item.quantity < 1 || item.quantity > 99) {
    throw new Error('Ítem de pedido inválido');
  }

  if (!product) {
    throw new Error('Producto no encontrado');
  }

  if (product.isActive === false) {
    throw new Error('Producto no disponible');
  }

  if (typeof product.price !== 'number' || product.price <= 0) {
    throw new Error('Precio de producto inválido');
  }

  if (!product.sizes?.includes(item.selectedSize)) {
    throw new Error(`Talla no válida para ${product.name ?? 'producto'}`);
  }

  const colorMatch = product.colors?.some(
    (c) => c.toLowerCase() === item.selectedColor.toLowerCase(),
  );
  if (!colorMatch) {
    throw new Error(`Color no válido para ${product.name ?? 'producto'}`);
  }

  const available = product.stock?.[item.selectedSize] ?? 0;
  if (available < item.quantity) {
    throw new Error(
      `Stock insuficiente para ${product.name ?? 'producto'} (talla ${item.selectedSize})`,
    );
  }

  return {
    productId: item.productId,
    name: product.name ?? 'Producto',
    price: getEffectivePrice(product.price, product.discountPercent),
    selectedSize: item.selectedSize,
    selectedColor: item.selectedColor,
    quantity: item.quantity,
    image: product.images?.[0] ?? '',
  };
}
