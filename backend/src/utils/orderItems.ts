export {
  computeAppliedQuantity,
  syncSingleOrderItemWithStock,
  resolveOrderItemFromProduct,
  assertValidOrderItemQuantity,
  type StockSyncProduct,
} from '../domain/order/order-items.js';
export type { OrderItemInput, StockAdjustment, OrderItem } from '../domain/order/order.js';

import { getAdminDb } from '../adapters/persistence/firebase.js';
import {
  resolveOrderItemFromProduct,
  syncSingleOrderItemWithStock,
  type StockSyncProduct,
} from '../domain/order/order-items.js';
import type { OrderItem, OrderItemInput, StockAdjustment } from '../domain/order/order.js';

/** @deprecated Prefer ProductRepository + domain helpers via use cases. */
export async function syncOrderItemsWithStock(items: OrderItem[]): Promise<{
  items: OrderItem[];
  adjustments: StockAdjustment[];
}> {
  const db = getAdminDb();
  const resolved: OrderItem[] = [];
  const adjustments: StockAdjustment[] = [];

  for (const item of items) {
    if (!item.productId || typeof item.quantity !== 'number' || item.quantity < 1 || item.quantity > 99) {
      throw new Error('Ítem de pedido inválido');
    }

    const snap = await db.collection('products').doc(item.productId).get();
    const { item: syncedItem, adjustment } = syncSingleOrderItemWithStock(
      item,
      snap.exists ? (snap.data() as StockSyncProduct) : null,
    );

    if (adjustment) {
      adjustments.push(adjustment);
    }

    if (syncedItem) {
      resolved.push(syncedItem);
    }
  }

  return { items: resolved, adjustments };
}

/** @deprecated Prefer ProductRepository + domain helpers via use cases. */
export async function resolveOrderItems(items: OrderItemInput[]): Promise<OrderItem[]> {
  const db = getAdminDb();
  const resolved: OrderItem[] = [];

  for (const item of items) {
    const snap = await db.collection('products').doc(item.productId).get();
    resolved.push(
      resolveOrderItemFromProduct(
        item,
        snap.exists ? (snap.data() as StockSyncProduct) : null,
      ),
    );
  }

  return resolved;
}
