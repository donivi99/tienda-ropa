import type {
  CancelOrderResult,
  CreateOrderResult,
  DashboardStats,
  FulfillPaidOrderResult,
  OrderListPage,
  OrderRecord,
  OrderRepository,
} from '../../ports/order-repository.js';
import type { OrderInput, OrderItem, OrderStatus, RefundPendingReason } from '../../../domain/order/order.js';
import type { PaymentProvider } from '../../../domain/payment/payment-order.js';
import { StockInsufficientError } from '../../../domain/order/errors.js';
import type { InMemoryProductRepository } from './in-memory-product-repository.js';

function sortOrdersByCreatedAtDesc<T extends { createdAt?: string }>(orders: T[]): T[] {
  return [...orders].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export class InMemoryOrderRepository implements OrderRepository {
  private orders = new Map<string, OrderRecord>();
  private seq = 0;

  constructor(private readonly products: InMemoryProductRepository) {}

  seed(order: OrderRecord): void {
    this.orders.set(order.id, { ...order });
  }

  private nextId(): string {
    this.seq += 1;
    return `ord-${this.seq}`;
  }

  async create(
    userId: string,
    userEmail: string,
    userName: string,
    data: OrderInput,
    items: OrderItem[],
    totals: { subtotal: number; shippingFee: number; total: number },
  ): Promise<CreateOrderResult> {
    const id = this.nextId();
    const now = new Date().toISOString();
    const record: OrderRecord = {
      id,
      userId,
      userEmail,
      userName,
      items,
      itemsAtCreation: items.map((item) => ({ ...item })),
      subtotal: totals.subtotal,
      shippingFee: totals.shippingFee,
      total: totals.total,
      status: 'pendiente_pago',
      shippingAddress: data.shippingAddress,
      deliveryMethod: data.deliveryMethod,
      paymentMethod: null,
      stripePaymentIntentId: null,
      paypalOrderId: null,
      paypalCaptureId: null,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(id, record);
    return {
      id,
      subtotal: totals.subtotal,
      shippingFee: totals.shippingFee,
      total: totals.total,
      status: 'pendiente_pago',
    };
  }

  async findById(orderId: string): Promise<OrderRecord | null> {
    const o = this.orders.get(orderId);
    return o ? { ...o, items: o.items.map((i) => ({ ...i })) } : null;
  }

  async findByIdForUser(orderId: string, userId: string): Promise<OrderRecord | null> {
    const order = await this.findById(orderId);
    if (!order || order.userId !== userId) return null;
    return order;
  }

  async findByUserId(userId: string): Promise<Array<OrderRecord & Record<string, unknown>>> {
    const list = [...this.orders.values()].filter((o) => o.userId === userId);
    return sortOrdersByCreatedAtDesc(list.map((o) => ({ ...o })));
  }

  async updateOrderFields(orderId: string, fields: Record<string, unknown>): Promise<void> {
    const existing = this.orders.get(orderId);
    if (!existing) return;
    Object.assign(existing, fields);
    if (fields.items && Array.isArray(fields.items)) {
      existing.items = (fields.items as OrderItem[]).map((i) => ({ ...i }));
    }
    if (fields.itemsAtCreation && Array.isArray(fields.itemsAtCreation)) {
      existing.itemsAtCreation = (fields.itemsAtCreation as OrderItem[]).map((i) => ({ ...i }));
    }
  }

  async fulfillPaidOrder(
    orderId: string,
    paymentReferenceId: string,
    paymentMethod: PaymentProvider,
  ): Promise<FulfillPaidOrderResult> {
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error('Pedido no encontrado');
    }

    if (order.status === 'pagado') {
      if (paymentMethod === 'stripe' && order.stripePaymentIntentId === paymentReferenceId) {
        return { id: orderId, status: 'pagado', alreadyFulfilled: true };
      }
      if (paymentMethod === 'paypal' && order.paypalCaptureId === paymentReferenceId) {
        return { id: orderId, status: 'pagado', alreadyFulfilled: true };
      }
    }

    if (order.status !== 'pendiente_pago') {
      throw new Error('El pedido no está pendiente de pago');
    }

    const items = order.items ?? [];
    for (const item of items) {
      const stockView = await this.products.findStockViewById(item.productId);
      if (!stockView) {
        throw new Error(`Producto ${item.name ?? item.productId} no encontrado`);
      }
      const available = stockView.stock?.[item.selectedSize] ?? 0;
      if (available < item.quantity) {
        throw new StockInsufficientError(
          `Stock insuficiente para ${item.name ?? 'producto'} (talla ${item.selectedSize})`,
        );
      }
    }

    await this.products.decrementStockForItems(items);

    const paidAt = new Date().toISOString();
    order.status = 'pagado';
    order.paymentMethod = paymentMethod;
    order.paidAt = paidAt;
    order.updatedAt = paidAt;
    if (paymentMethod === 'stripe') {
      order.stripePaymentIntentId = paymentReferenceId;
    } else {
      order.paypalCaptureId = paymentReferenceId;
    }

    return { id: orderId, status: 'pagado', alreadyFulfilled: false };
  }

  async setStripePaymentIntentId(
    orderId: string,
    userId: string,
    paymentIntentId: string,
  ): Promise<{ id: string; stripePaymentIntentId: string } | null> {
    const order = this.orders.get(orderId);
    if (!order || order.userId !== userId || order.status !== 'pendiente_pago') {
      return null;
    }
    order.stripePaymentIntentId = paymentIntentId;
    order.paymentMethod = 'stripe';
    order.updatedAt = new Date().toISOString();
    return { id: orderId, stripePaymentIntentId: paymentIntentId };
  }

  async setPayPalOrderId(
    orderId: string,
    userId: string,
    paypalOrderId: string,
  ): Promise<{ id: string; paypalOrderId: string } | null> {
    const order = this.orders.get(orderId);
    if (!order || order.userId !== userId || order.status !== 'pendiente_pago') {
      return null;
    }
    order.paypalOrderId = paypalOrderId;
    order.paymentMethod = 'paypal';
    order.updatedAt = new Date().toISOString();
    return { id: orderId, paypalOrderId };
  }

  async markPaymentFailed(
    orderId: string,
    paymentIntentId?: string,
  ): Promise<{ id: string; status: 'pago_fallido' } | null> {
    const order = this.orders.get(orderId);
    if (!order || order.status !== 'pendiente_pago') return null;
    if (
      paymentIntentId &&
      order.stripePaymentIntentId &&
      order.stripePaymentIntentId !== paymentIntentId
    ) {
      return null;
    }
    order.status = 'pago_fallido';
    order.updatedAt = new Date().toISOString();
    return { id: orderId, status: 'pago_fallido' };
  }

  async markRefundedStripe(
    orderId: string,
    refundId: string,
    paymentIntentId: string,
  ): Promise<{ id: string; status: 'reembolsado' } | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    if (order.status === 'reembolsado') {
      return { id: orderId, status: 'reembolsado' };
    }
    const allowed = ['pendiente_pago', 'cancelado', 'reembolso_pendiente'];
    if (!allowed.includes(order.status)) return null;
    order.status = 'reembolsado';
    order.stripeRefundId = refundId;
    order.stripePaymentIntentId = paymentIntentId;
    order.refundedAt = new Date().toISOString();
    order.refundPendingAt = null;
    order.refundPendingReason = null;
    order.refundLastError = null;
    order.updatedAt = order.refundedAt;
    return { id: orderId, status: 'reembolsado' };
  }

  async markRefundPendingStripe(
    orderId: string,
    paymentIntentId: string,
    reason: RefundPendingReason,
    lastError?: string,
  ): Promise<{ id: string; status: 'reembolsado' | 'reembolso_pendiente' } | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    if (order.status === 'reembolsado' || order.stripeRefundId) {
      return { id: orderId, status: 'reembolsado' };
    }
    const pendingStatuses = ['pendiente_pago', 'cancelado', 'reembolso_pendiente'];
    if (!pendingStatuses.includes(order.status)) return null;
    const refundPendingAt = new Date().toISOString();
    order.status = 'reembolso_pendiente';
    order.stripePaymentIntentId = paymentIntentId;
    order.refundPendingAt = refundPendingAt;
    order.refundPendingReason = reason;
    order.refundLastError = lastError?.slice(0, 500) ?? null;
    order.updatedAt = refundPendingAt;
    return { id: orderId, status: 'reembolso_pendiente' };
  }

  async markRefundedPayPal(
    orderId: string,
    refundId: string,
    captureId: string,
  ): Promise<{ id: string; status: 'reembolsado' } | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    if (order.status === 'reembolsado') {
      return { id: orderId, status: 'reembolsado' };
    }
    const allowed = ['pendiente_pago', 'cancelado', 'reembolso_pendiente'];
    if (!allowed.includes(order.status)) return null;
    order.status = 'reembolsado';
    order.paypalRefundId = refundId;
    order.paypalCaptureId = captureId;
    order.refundedAt = new Date().toISOString();
    order.updatedAt = order.refundedAt;
    return { id: orderId, status: 'reembolsado' };
  }

  async markRefundPendingPayPal(
    orderId: string,
    captureId: string,
    reason: RefundPendingReason,
    lastError?: string,
  ): Promise<{ id: string; status: 'reembolsado' | 'reembolso_pendiente' } | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    if (order.status === 'reembolsado' || order.paypalRefundId) {
      return { id: orderId, status: 'reembolsado' };
    }
    const refundPendingAt = new Date().toISOString();
    order.status = 'reembolso_pendiente';
    order.paypalCaptureId = captureId;
    order.paymentMethod = 'paypal';
    order.refundPendingAt = refundPendingAt;
    order.refundPendingReason = reason;
    order.refundLastError = lastError?.slice(0, 500) ?? null;
    order.updatedAt = refundPendingAt;
    return { id: orderId, status: 'reembolso_pendiente' };
  }

  async cancelByUser(orderId: string, userId: string): Promise<CancelOrderResult | null> {
    const order = this.orders.get(orderId);
    if (!order || order.userId !== userId) return null;

    const simpleCancelStatuses = [
      'pendiente_pago',
      'pago_fallido',
      'reembolsado',
      'reembolso_pendiente',
    ];

    if (simpleCancelStatuses.includes(order.status)) {
      const previousStatus = order.status;
      order.status = 'cancelado';
      order.updatedAt = new Date().toISOString();
      return { id: orderId, status: 'cancelado', previousStatus };
    }

    if (order.status !== 'pagado') return null;

    await this.products.restoreStockForItems(order.items);
    order.status = 'cancelado';
    order.updatedAt = new Date().toISOString();
    return { id: orderId, status: 'cancelado', previousStatus: 'pagado' };
  }

  async cancelAsAdmin(orderId: string): Promise<CancelOrderResult | null> {
    const order = this.orders.get(orderId);
    if (!order?.status) return null;

    const simpleCancelStatuses = [
      'pendiente_pago',
      'pago_fallido',
      'reembolsado',
      'reembolso_pendiente',
    ];

    if (simpleCancelStatuses.includes(order.status)) {
      const previousStatus = order.status;
      order.status = 'cancelado';
      order.updatedAt = new Date().toISOString();
      return { id: orderId, status: 'cancelado', previousStatus };
    }

    if (order.status === 'pagado' || order.status === 'enviado') {
      await this.products.restoreStockForItems(order.items);
      const previousStatus = order.status;
      order.status = 'cancelado';
      order.updatedAt = new Date().toISOString();
      return { id: orderId, status: 'cancelado', previousStatus };
    }

    return null;
  }

  async updateStatus(orderId: string, status: string): Promise<{ id: string; status: string } | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    order.status = status;
    order.updatedAt = new Date().toISOString();
    return { id: orderId, status };
  }

  async listAll(options?: { limit?: number; cursor?: string }): Promise<OrderListPage> {
    const limit = Math.min(Math.max(options?.limit ?? 100, 1), 200);
    const all = sortOrdersByCreatedAtDesc([...this.orders.values()]);
    let start = 0;
    if (options?.cursor) {
      const idx = all.findIndex((o) => o.id === options.cursor);
      start = idx >= 0 ? idx + 1 : 0;
    }
    const page = all.slice(start, start + limit);
    const nextCursor =
      page.length === limit && start + limit < all.length ? page[page.length - 1]?.id ?? null : null;
    return {
      orders: page.map((o) => ({ ...o })),
      nextCursor,
      hasMore: Boolean(nextCursor),
    };
  }

  async listPendingRefunds(): Promise<Array<OrderRecord & Record<string, unknown>>> {
    return [...this.orders.values()]
      .filter((o) => o.status === 'reembolso_pendiente')
      .map((o) => ({ ...o }));
  }

  async listAllRaw(): Promise<Array<OrderRecord & Record<string, unknown>>> {
    return [...this.orders.values()].map((o) => ({ ...o }));
  }

  async computeDashboardStats(paidStatuses: OrderStatus[]): Promise<DashboardStats> {
    const orders = [...this.orders.values()];
    const totalRevenue = orders.reduce((sum, o) => {
      if (!paidStatuses.includes(o.status as OrderStatus)) return sum;
      return sum + (o.total || 0);
    }, 0);
    const recentOrders = sortOrdersByCreatedAtDesc(orders).slice(0, 6) as DashboardStats['recentOrders'];
    return {
      totalUsers: 0,
      totalProducts: 0,
      totalOrders: orders.length,
      totalRevenue,
      recentOrders,
    };
  }
}