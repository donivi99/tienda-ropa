import { StockInsufficientError } from '../../../domain/order/errors.js';
import type { OrderStatus } from '../../../domain/order/order.js';
import type {
  OrderRecord,
  OrderRepository,
} from '../../ports/order-repository.js';

export function createInMemoryOrderRepository(
  seed: OrderRecord[] = [],
): OrderRepository & { _all: () => OrderRecord[] } {
  const orders = new Map<string, OrderRecord>(seed.map((o) => [o.id, { ...o }]));
  let seq = seed.length;

  function get(id: string) {
    return orders.get(id) ?? null;
  }

  return {
    _all: () => [...orders.values()],

    async create(userId, userEmail, userName, data, items, totals) {
      seq += 1;
      const id = `order_${seq}`;
      const now = new Date().toISOString();
      const record: OrderRecord = {
        id,
        userId,
        userEmail,
        userName,
        items,
        itemsAtCreation: items.map((i) => ({ ...i })),
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        total: totals.total,
        status: 'pendiente_pago',
        shippingAddress: data.shippingAddress,
        deliveryMethod: 'domicilio',
        paymentMethod: null,
        stripePaymentIntentId: null,
        paypalOrderId: null,
        paypalCaptureId: null,
        paidAt: null,
        createdAt: now,
        updatedAt: now,
      };
      orders.set(id, record);
      return {
        id,
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        total: totals.total,
        status: 'pendiente_pago',
      };
    },

    async findById(orderId) {
      return get(orderId);
    },

    async findByIdForUser(orderId, userId) {
      const order = get(orderId);
      if (!order || order.userId !== userId) return null;
      return order;
    },

    async findByUserId(userId) {
      return [...orders.values()].filter((o) => o.userId === userId);
    },

    async updateOrderFields(orderId, fields) {
      const existing = get(orderId);
      if (!existing) return;
      orders.set(orderId, { ...existing, ...fields } as OrderRecord);
    },

    async fulfillPaidOrder(orderId, paymentReferenceId, paymentMethod) {
      const order = get(orderId);
      if (!order) throw new Error('Pedido no encontrado');

      if (order.status === 'pagado') {
        if (
          (paymentMethod === 'stripe' && order.stripePaymentIntentId === paymentReferenceId) ||
          (paymentMethod === 'paypal' && order.paypalCaptureId === paymentReferenceId)
        ) {
          return { id: orderId, status: 'pagado', alreadyFulfilled: true };
        }
      }

      if (order.status !== 'pendiente_pago') {
        throw new Error('El pedido no está pendiente de pago');
      }

      for (const item of order.items) {
        // Stock check is simulated: quantity must be positive
        if (item.quantity < 1) {
          throw new StockInsufficientError('Stock insuficiente');
        }
      }

      const paidAt = new Date().toISOString();
      const update: OrderRecord = {
        ...order,
        status: 'pagado',
        paymentMethod,
        paidAt,
        updatedAt: paidAt,
        ...(paymentMethod === 'stripe'
          ? { stripePaymentIntentId: paymentReferenceId }
          : { paypalCaptureId: paymentReferenceId }),
      };
      orders.set(orderId, update);
      return { id: orderId, status: 'pagado', alreadyFulfilled: false };
    },

    async setStripePaymentIntentId(orderId, userId, paymentIntentId) {
      const order = get(orderId);
      if (!order || order.userId !== userId || order.status !== 'pendiente_pago') return null;
      orders.set(orderId, {
        ...order,
        stripePaymentIntentId: paymentIntentId,
        paymentMethod: 'stripe',
        updatedAt: new Date().toISOString(),
      });
      return { id: orderId, stripePaymentIntentId: paymentIntentId };
    },

    async setPayPalOrderId(orderId, userId, paypalOrderId) {
      const order = get(orderId);
      if (!order || order.userId !== userId || order.status !== 'pendiente_pago') return null;
      orders.set(orderId, {
        ...order,
        paypalOrderId,
        paymentMethod: 'paypal',
        updatedAt: new Date().toISOString(),
      });
      return { id: orderId, paypalOrderId };
    },

    async markPaymentFailed(orderId, paymentIntentId) {
      const order = get(orderId);
      if (!order || order.status !== 'pendiente_pago') return null;
      if (
        paymentIntentId &&
        order.stripePaymentIntentId &&
        order.stripePaymentIntentId !== paymentIntentId
      ) {
        return null;
      }
      orders.set(orderId, { ...order, status: 'pago_fallido', updatedAt: new Date().toISOString() });
      return { id: orderId, status: 'pago_fallido' };
    },

    async markRefundedStripe(orderId, refundId, paymentIntentId) {
      const order = get(orderId);
      if (!order) return null;
      if (order.status === 'reembolsado') return { id: orderId, status: 'reembolsado' };
      orders.set(orderId, {
        ...order,
        status: 'reembolsado',
        stripeRefundId: refundId,
        stripePaymentIntentId: paymentIntentId,
        updatedAt: new Date().toISOString(),
      });
      return { id: orderId, status: 'reembolsado' };
    },

    async markRefundPendingStripe(orderId, paymentIntentId, reason, lastError) {
      const order = get(orderId);
      if (!order) return null;
      if (order.status === 'reembolsado') return { id: orderId, status: 'reembolsado' };
      orders.set(orderId, {
        ...order,
        status: 'reembolso_pendiente',
        stripePaymentIntentId: paymentIntentId,
        refundPendingReason: reason,
        refundLastError: lastError ?? null,
        updatedAt: new Date().toISOString(),
      });
      return { id: orderId, status: 'reembolso_pendiente' };
    },

    async markRefundedPayPal(orderId, refundId, captureId) {
      const order = get(orderId);
      if (!order) return null;
      if (order.status === 'reembolsado') return { id: orderId, status: 'reembolsado' };
      orders.set(orderId, {
        ...order,
        status: 'reembolsado',
        paypalRefundId: refundId,
        paypalCaptureId: captureId,
        updatedAt: new Date().toISOString(),
      });
      return { id: orderId, status: 'reembolsado' };
    },

    async markRefundPendingPayPal(orderId, captureId, reason, lastError) {
      const order = get(orderId);
      if (!order) return null;
      if (order.status === 'reembolsado') return { id: orderId, status: 'reembolsado' };
      orders.set(orderId, {
        ...order,
        status: 'reembolso_pendiente',
        paypalCaptureId: captureId,
        paymentMethod: 'paypal',
        refundPendingReason: reason,
        refundLastError: lastError ?? null,
        updatedAt: new Date().toISOString(),
      });
      return { id: orderId, status: 'reembolso_pendiente' };
    },

    async cancelByUser(orderId, userId) {
      const order = get(orderId);
      if (!order || order.userId !== userId) return null;
      const cancellable = [
        'pendiente_pago',
        'pago_fallido',
        'reembolsado',
        'reembolso_pendiente',
        'pagado',
      ];
      if (!cancellable.includes(order.status as string)) return null;
      const previousStatus = order.status as string;
      orders.set(orderId, { ...order, status: 'cancelado', updatedAt: new Date().toISOString() });
      return { id: orderId, status: 'cancelado', previousStatus };
    },

    async cancelAsAdmin(orderId) {
      const order = get(orderId);
      if (!order?.status) return null;
      const previousStatus = order.status as string;
      orders.set(orderId, { ...order, status: 'cancelado', updatedAt: new Date().toISOString() });
      return { id: orderId, status: 'cancelado', previousStatus };
    },

    async updateStatus(orderId, status) {
      const order = get(orderId);
      if (!order) return null;
      orders.set(orderId, { ...order, status, updatedAt: new Date().toISOString() });
      return { id: orderId, status };
    },

    async listAll(options) {
      const all = [...orders.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const limit = options?.limit ?? 100;
      const start = options?.cursor
        ? all.findIndex((o) => o.id === options.cursor) + 1
        : 0;
      const page = all.slice(Math.max(0, start), Math.max(0, start) + limit);
      return {
        orders: page,
        nextCursor: page.length === limit ? page[page.length - 1]?.id ?? null : null,
        hasMore: page.length === limit,
      };
    },

    async listPendingRefunds() {
      return [...orders.values()].filter((o) => o.status === 'reembolso_pendiente');
    },

    async listAllRaw() {
      return [...orders.values()];
    },

    async computeDashboardStats(paidStatuses: OrderStatus[]) {
      const all = [...orders.values()];
      const totalRevenue = all.reduce((sum, o) => {
        if (!paidStatuses.includes(o.status as OrderStatus)) return sum;
        return sum + (o.total || 0);
      }, 0);
      return {
        totalUsers: 0,
        totalProducts: 0,
        totalOrders: all.length,
        totalRevenue,
        recentOrders: all.slice(0, 6),
      };
    },
  };
}
