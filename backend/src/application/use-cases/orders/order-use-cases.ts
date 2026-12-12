import type { CacheStore } from '../../ports/cache-store.js';
import type { OrderRepository, OrderRecord } from '../../ports/order-repository.js';
import type { ProductRepository } from '../../ports/product-repository.js';
import {
  computeOrderTotals,
  type OrderInput,
  type OrderItem,
  type OrderItemInput,
  type OrderStatus,
  type RefundPendingReason,
  type StockAdjustment,
} from '../../../domain/order/order.js';
import {
  resolveOrderItemFromProduct,
  syncSingleOrderItemWithStock,
} from '../../../domain/order/order-items.js';
import {
  getAdminAllowedStatuses,
  isAdminCancelWithStockRestore,
  isAdminOrderTransitionAllowed,
} from '../../../domain/order/order-transitions.js';

const DASHBOARD_CACHE_TTL_MS = 90_000;
const PAID_STATUSES: OrderStatus[] = ['pagado', 'enviado', 'entregado'];

export interface OrderUseCasesDeps {
  orderRepository: OrderRepository;
  productRepository: ProductRepository;
  cacheStore: CacheStore;
}

function orderItemsChanged(previous: OrderItem[], next: OrderItem[]): boolean {
  if (previous.length !== next.length) return true;

  return previous.some((item, index) => {
    const updated = next[index];
    return (
      item.productId !== updated.productId ||
      item.selectedSize !== updated.selectedSize ||
      item.selectedColor !== updated.selectedColor ||
      item.quantity !== updated.quantity ||
      item.price !== updated.price
    );
  });
}

async function resolveOrderItems(
  productRepository: ProductRepository,
  items: OrderItemInput[],
): Promise<OrderItem[]> {
  const resolved: OrderItem[] = [];

  for (const item of items) {
    const product = await productRepository.findStockViewById(item.productId);
    resolved.push(resolveOrderItemFromProduct(item, product));
  }

  return resolved;
}

async function syncOrderItemsWithStock(
  productRepository: ProductRepository,
  items: OrderItem[],
): Promise<{ items: OrderItem[]; adjustments: StockAdjustment[] }> {
  const resolved: OrderItem[] = [];
  const adjustments: StockAdjustment[] = [];

  for (const item of items) {
    if (!item.productId || typeof item.quantity !== 'number' || item.quantity < 1 || item.quantity > 99) {
      throw new Error('Ítem de pedido inválido');
    }

    const product = await productRepository.findStockViewById(item.productId);
    const { item: syncedItem, adjustment } = syncSingleOrderItemWithStock(
      item,
      product,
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

export function createOrderUseCases(deps: OrderUseCasesDeps) {
  const { orderRepository, productRepository, cacheStore } = deps;

  function invalidateAdminCache() {
    cacheStore.invalidatePrefix('admin:');
  }

  async function createOrder(
    userId: string,
    userEmail: string,
    userName: string,
    data: OrderInput,
  ) {
    const items = await resolveOrderItems(productRepository, data.items);
    const totals = computeOrderTotals(items);
    const result = await orderRepository.create(userId, userEmail, userName, data, items, totals);
    invalidateAdminCache();
    return result;
  }

  async function preparePendingOrderPayment(orderId: string, userId: string) {
    const data = await orderRepository.findById(orderId);

    if (!data || data.userId !== userId) {
      throw new Error('Pedido no encontrado');
    }

    if (data.status !== 'pendiente_pago') {
      throw new Error('El pedido no está pendiente de pago');
    }

    const currentItems = data.items ?? [];
    const storedBaseline = data.itemsAtCreation ?? [];
    let baselineItems = storedBaseline.length > 0 ? storedBaseline : currentItems;

    if (storedBaseline.length === 0 && currentItems.length > 0) {
      await orderRepository.updateOrderFields(orderId, {
        itemsAtCreation: currentItems.map((item) => ({ ...item })),
        updatedAt: new Date().toISOString(),
      });
      baselineItems = currentItems;
    }

    if (baselineItems.length === 0) {
      throw new Error('El pedido no tiene productos');
    }

    const { items, adjustments } = await syncOrderItemsWithStock(productRepository, baselineItems);
    const requestedTotal = baselineItems.reduce((sum, item) => sum + item.quantity, 0);
    const appliedTotal = items.reduce((sum, item) => sum + item.quantity, 0);

    if (items.length === 0) {
      throw new Error(
        'Ya no hay stock disponible para completar este pedido. Puedes cancelarlo desde Mis pedidos.',
      );
    }

    const { subtotal, shippingFee, total } = computeOrderTotals(items);

    const previousTotal = typeof data.total === 'number' ? data.total : 0;
    const previousPaymentIntentId =
      typeof data.stripePaymentIntentId === 'string' ? data.stripePaymentIntentId : null;
    const previousPayPalOrderId =
      typeof data.paypalOrderId === 'string' ? data.paypalOrderId : null;
    const itemsChanged = orderItemsChanged(currentItems, items);
    const totalChanged = previousTotal !== total;
    const updatedAt = new Date().toISOString();

    if (itemsChanged || totalChanged) {
      const updatePayload: Record<string, unknown> = {
        items,
        subtotal,
        shippingFee,
        total,
        updatedAt,
      };

      if (totalChanged && previousPaymentIntentId) {
        updatePayload.stripePaymentIntentId = null;
      }

      if (totalChanged && previousPayPalOrderId) {
        updatePayload.paypalOrderId = null;
        if (data.paymentMethod === 'paypal') {
          updatePayload.paymentMethod = null;
        }
      }

      await orderRepository.updateOrderFields(orderId, updatePayload);
      invalidateAdminCache();
    }

    const order: OrderRecord = {
      ...data,
      items,
      subtotal,
      shippingFee,
      total,
      status: 'pendiente_pago',
      paymentMethod:
        totalChanged && data.paymentMethod === 'paypal' ? null : (data.paymentMethod ?? null),
      stripePaymentIntentId: totalChanged ? null : (previousPaymentIntentId ?? null),
      paypalOrderId: totalChanged ? null : (previousPayPalOrderId ?? null),
      updatedAt,
    };

    return {
      order,
      adjustments,
      quantitySummary: {
        requestedTotal,
        appliedTotal,
      },
      totalChanged,
      previousPaymentIntentId: totalChanged ? previousPaymentIntentId : null,
      previousPayPalOrderId: totalChanged ? previousPayPalOrderId : null,
    };
  }

  async function fulfillPaidOrder(
    orderId: string,
    paymentReferenceId: string,
    paymentMethod: 'stripe' | 'paypal' = 'stripe',
  ) {
    const result = await orderRepository.fulfillPaidOrder(orderId, paymentReferenceId, paymentMethod);
    if (!result.alreadyFulfilled) {
      invalidateAdminCache();
    }
    return result;
  }

  async function setOrderPaymentIntentId(orderId: string, userId: string, paymentIntentId: string) {
    return orderRepository.setStripePaymentIntentId(orderId, userId, paymentIntentId);
  }

  async function markOrderPaymentFailed(orderId: string, paymentIntentId?: string) {
    return orderRepository.markPaymentFailed(orderId, paymentIntentId);
  }

  async function markOrderRefunded(
    orderId: string,
    refundId: string,
    paymentIntentId: string,
  ) {
    const marked = await orderRepository.markRefundedStripe(orderId, refundId, paymentIntentId);
    if (marked) {
      invalidateAdminCache();
    }
    return marked;
  }

  async function markOrderRefundPending(
    orderId: string,
    paymentIntentId: string,
    reason: RefundPendingReason,
    lastError?: string,
  ) {
    const marked = await orderRepository.markRefundPendingStripe(
      orderId,
      paymentIntentId,
      reason,
      lastError,
    );
    if (marked) {
      invalidateAdminCache();
    }
    return marked;
  }

  async function markOrderRefundedPayPal(orderId: string, refundId: string, captureId: string) {
    const marked = await orderRepository.markRefundedPayPal(orderId, refundId, captureId);
    if (marked) {
      invalidateAdminCache();
    }
    return marked;
  }

  async function markOrderRefundPendingPayPal(
    orderId: string,
    captureId: string,
    reason: RefundPendingReason,
    lastError?: string,
  ) {
    const marked = await orderRepository.markRefundPendingPayPal(
      orderId,
      captureId,
      reason,
      lastError,
    );
    if (marked) {
      invalidateAdminCache();
    }
    return marked;
  }

  async function setOrderPayPalOrderId(orderId: string, userId: string, paypalOrderId: string) {
    return orderRepository.setPayPalOrderId(orderId, userId, paypalOrderId);
  }

  async function getOrdersByUser(userId: string) {
    return orderRepository.findByUserId(userId);
  }

  async function getOrderById(orderId: string, userId?: string) {
    if (userId) {
      const order = await orderRepository.findByIdForUser(orderId, userId);
      if (!order) return null;
      return order;
    }
    return orderRepository.findById(orderId);
  }

  async function cancelOrder(orderId: string, userId: string) {
    const result = await orderRepository.cancelByUser(orderId, userId);
    if (result) {
      invalidateAdminCache();
    }
    return result;
  }

  async function cancelOrderAsAdmin(orderId: string) {
    const result = await orderRepository.cancelAsAdmin(orderId);
    if (result) {
      invalidateAdminCache();
    }
    return result;
  }

  async function updateOrderStatusAsAdmin(orderId: string, newStatus: OrderStatus) {
    const existing = await orderRepository.findById(orderId);
    if (!existing) return null;

    const currentStatus = existing.status;
    if (!isAdminOrderTransitionAllowed(currentStatus, newStatus)) {
      throw new Error(`Transición no permitida: ${currentStatus ?? 'desconocido'} → ${newStatus}`);
    }

    if (newStatus === 'cancelado') {
      return cancelOrderAsAdmin(orderId);
    }

    return updateOrderStatus(orderId, newStatus);
  }

  async function getAllOrders(options?: { limit?: number; cursor?: string }) {
    return orderRepository.listAll(options);
  }

  async function getPendingRefundOrders() {
    return orderRepository.listPendingRefunds();
  }

  async function updateOrderStatus(orderId: string, status: string) {
    const result = await orderRepository.updateStatus(orderId, status);
    if (result) {
      invalidateAdminCache();
    }
    return result;
  }

  async function getDashboardStats() {
    const cached = cacheStore.get<Awaited<ReturnType<typeof computeDashboardStats>>>(
      'admin:dashboard',
    );
    if (cached) return cached;

    const stats = await computeDashboardStats();
    cacheStore.set('admin:dashboard', stats, DASHBOARD_CACHE_TTL_MS);
    return stats;
  }

  async function computeDashboardStats() {
    return orderRepository.computeDashboardStats(PAID_STATUSES);
  }

  return {
    createOrder,
    preparePendingOrderPayment,
    fulfillPaidOrder,
    setOrderPaymentIntentId,
    markOrderPaymentFailed,
    markOrderRefunded,
    markOrderRefundPending,
    markOrderRefundedPayPal,
    markOrderRefundPendingPayPal,
    setOrderPayPalOrderId,
    getOrdersByUser,
    getOrderById,
    cancelOrder,
    cancelOrderAsAdmin,
    updateOrderStatusAsAdmin,
    getAllOrders,
    getPendingRefundOrders,
    updateOrderStatus,
    getDashboardStats,
    getAdminAllowedStatuses,
    isAdminCancelWithStockRestore,
  };
}

export type OrderUseCases = ReturnType<typeof createOrderUseCases>;