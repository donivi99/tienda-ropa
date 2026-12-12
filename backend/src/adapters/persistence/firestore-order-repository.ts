import { getAdminDb } from './firebase.js';
import type {
  CancelOrderResult,
  CreateOrderResult,
  DashboardStats,
  FulfillPaidOrderResult,
  OrderListPage,
  OrderRecord,
  OrderRepository,
} from '../../application/ports/order-repository.js';
import type { OrderInput, OrderItem, OrderStatus, RefundPendingReason } from '../../domain/order/order.js';
import type { PaymentProvider } from '../../domain/payment/payment-order.js';
import { StockInsufficientError } from '../../domain/order/errors.js';

function docToOrder(id: string, data: FirebaseFirestore.DocumentData): OrderRecord {
  return { id, ...data } as OrderRecord;
}

function sortOrdersByCreatedAtDesc<T extends { createdAt?: string }>(orders: T[]): T[] {
  return [...orders].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });
}

export function createFirestoreOrderRepository(): OrderRepository {
  return {
    async create(userId, userEmail, userName, data, items, totals) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc();

      await orderRef.set({
        userId,
        userEmail,
        userName,
        items,
        itemsAtCreation: items.map((item) => ({ ...item })),
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        total: totals.total,
        status: 'pendiente_pago' satisfies OrderStatus,
        shippingAddress: data.shippingAddress,
        deliveryMethod: 'domicilio',
        paymentMethod: null,
        stripePaymentIntentId: null,
        paypalOrderId: null,
        paypalCaptureId: null,
        paidAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const result: CreateOrderResult = {
        id: orderRef.id,
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        total: totals.total,
        status: 'pendiente_pago',
      };
      return result;
    },

    async findById(orderId) {
      const db = getAdminDb();
      const doc = await db.collection('orders').doc(orderId).get();
      if (!doc.exists) return null;
      const data = doc.data();
      if (!data) return null;
      return docToOrder(doc.id, data);
    },

    async findByIdForUser(orderId, userId) {
      const order = await this.findById(orderId);
      if (!order || order.userId !== userId) return null;
      return order;
    },

    async findByUserId(userId) {
      const db = getAdminDb();
      const snapshot = await db.collection('orders').where('userId', '==', userId).get();
      const orders = snapshot.docs.map((doc) => ({
        ...docToOrder(doc.id, doc.data()),
      }));
      return sortOrdersByCreatedAtDesc(orders);
    },

    async updateOrderFields(orderId, fields) {
      const db = getAdminDb();
      await db.collection('orders').doc(orderId).update(fields);
    },

    async fulfillPaidOrder(orderId, paymentReferenceId, paymentMethod) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);

      const result = await db.runTransaction(async (transaction) => {
        const orderSnap = await transaction.get(orderRef);
        if (!orderSnap.exists) {
          throw new Error('Pedido no encontrado');
        }

        const order = orderSnap.data() as {
          status?: string;
          stripePaymentIntentId?: string | null;
          paypalCaptureId?: string | null;
          items?: Array<{
            productId: string;
            selectedSize: string;
            quantity: number;
            name?: string;
          }>;
        };

        if (order.status === 'pagado') {
          if (paymentMethod === 'stripe' && order.stripePaymentIntentId === paymentReferenceId) {
            return { id: orderId, status: 'pagado' as const, alreadyFulfilled: true };
          }
          if (paymentMethod === 'paypal' && order.paypalCaptureId === paymentReferenceId) {
            return { id: orderId, status: 'pagado' as const, alreadyFulfilled: true };
          }
        }

        if (order.status !== 'pendiente_pago') {
          throw new Error('El pedido no está pendiente de pago');
        }

        const items = order.items ?? [];

        const checks = await Promise.all(
          items.map(async (item) => {
            const productRef = db.collection('products').doc(item.productId);
            const snap = await transaction.get(productRef);
            return { item, productRef, snap };
          }),
        );

        for (const { item, snap } of checks) {
          if (!snap.exists) {
            throw new Error(`Producto ${item.name ?? item.productId} no encontrado`);
          }
          const productData = snap.data() as { stock?: Record<string, number> } | undefined;
          const available = productData?.stock?.[item.selectedSize] ?? 0;
          if (available < item.quantity) {
            throw new StockInsufficientError(
              `Stock insuficiente para ${item.name ?? 'producto'} (talla ${item.selectedSize})`,
            );
          }
        }

        for (const { item, productRef, snap } of checks) {
          const productData = snap.data() as { stock?: Record<string, number> } | undefined;
          const available = productData?.stock?.[item.selectedSize] ?? 0;
          transaction.update(productRef, {
            [`stock.${item.selectedSize}`]: available - item.quantity,
          });
        }

        const paidAt = new Date().toISOString();
        const paidUpdate: Record<string, unknown> = {
          status: 'pagado',
          paymentMethod,
          paidAt,
          updatedAt: paidAt,
        };

        if (paymentMethod === 'stripe') {
          paidUpdate.stripePaymentIntentId = paymentReferenceId;
        } else {
          paidUpdate.paypalCaptureId = paymentReferenceId;
        }

        transaction.update(orderRef, paidUpdate);

        return { id: orderId, status: 'pagado' as const, alreadyFulfilled: false };
      });

      return result as FulfillPaidOrderResult;
    },

    async setStripePaymentIntentId(orderId, userId, paymentIntentId) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);
      const snap = await orderRef.get();

      if (!snap.exists) return null;

      const data = snap.data();
      if (!data || data.userId !== userId || data.status !== 'pendiente_pago') {
        return null;
      }

      await orderRef.update({
        stripePaymentIntentId: paymentIntentId,
        paymentMethod: 'stripe',
        updatedAt: new Date().toISOString(),
      });

      return { id: orderId, stripePaymentIntentId: paymentIntentId };
    },

    async setPayPalOrderId(orderId, userId, paypalOrderId) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);
      const snap = await orderRef.get();

      if (!snap.exists) return null;

      const data = snap.data();
      if (!data || data.userId !== userId || data.status !== 'pendiente_pago') {
        return null;
      }

      await orderRef.update({
        paypalOrderId,
        paymentMethod: 'paypal',
        updatedAt: new Date().toISOString(),
      });

      return { id: orderId, paypalOrderId };
    },

    async markPaymentFailed(orderId, paymentIntentId) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);
      const snap = await orderRef.get();

      if (!snap.exists) return null;

      const data = snap.data();
      if (!data || data.status !== 'pendiente_pago') return null;

      if (
        paymentIntentId &&
        data.stripePaymentIntentId &&
        data.stripePaymentIntentId !== paymentIntentId
      ) {
        return null;
      }

      await orderRef.update({
        status: 'pago_fallido',
        updatedAt: new Date().toISOString(),
      });

      return { id: orderId, status: 'pago_fallido' };
    },

    async markRefundedStripe(orderId, refundId, paymentIntentId) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);
      const snap = await orderRef.get();

      if (!snap.exists) return null;

      const data = snap.data();
      if (!data) return null;

      if (data.status === 'reembolsado') {
        return { id: orderId, status: 'reembolsado' };
      }

      if (
        data.status !== 'pendiente_pago' &&
        data.status !== 'cancelado' &&
        data.status !== 'reembolso_pendiente'
      ) {
        return null;
      }

      const refundedAt = new Date().toISOString();
      await orderRef.update({
        status: 'reembolsado',
        stripeRefundId: refundId,
        stripePaymentIntentId: paymentIntentId,
        refundedAt,
        refundPendingAt: null,
        refundPendingReason: null,
        refundLastError: null,
        updatedAt: refundedAt,
      });

      return { id: orderId, status: 'reembolsado' };
    },

    async markRefundPendingStripe(orderId, paymentIntentId, reason, lastError) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);
      const snap = await orderRef.get();

      if (!snap.exists) return null;

      const data = snap.data();
      if (!data) return null;

      if (data.status === 'reembolsado' || data.stripeRefundId) {
        return { id: orderId, status: 'reembolsado' };
      }

      const pendingStatuses = ['pendiente_pago', 'cancelado', 'reembolso_pendiente'];
      if (!pendingStatuses.includes(data.status as string)) {
        return null;
      }

      const refundPendingAt = new Date().toISOString();
      await orderRef.update({
        status: 'reembolso_pendiente',
        stripePaymentIntentId: paymentIntentId,
        refundPendingAt,
        refundPendingReason: reason,
        refundLastError: lastError?.slice(0, 500) ?? null,
        updatedAt: refundPendingAt,
      });

      return { id: orderId, status: 'reembolso_pendiente' };
    },

    async markRefundedPayPal(orderId, refundId, captureId) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);
      const snap = await orderRef.get();

      if (!snap.exists) return null;

      const data = snap.data();
      if (!data) return null;

      if (data.status === 'reembolsado') {
        return { id: orderId, status: 'reembolsado' };
      }

      if (
        data.status !== 'pendiente_pago' &&
        data.status !== 'cancelado' &&
        data.status !== 'reembolso_pendiente'
      ) {
        return null;
      }

      const refundedAt = new Date().toISOString();
      await orderRef.update({
        status: 'reembolsado',
        paypalRefundId: refundId,
        paypalCaptureId: captureId,
        refundedAt,
        refundPendingAt: null,
        refundPendingReason: null,
        refundLastError: null,
        updatedAt: refundedAt,
      });

      return { id: orderId, status: 'reembolsado' };
    },

    async markRefundPendingPayPal(orderId, captureId, reason, lastError) {
      const db = getAdminDb();
      const orderRef = db.collection('orders').doc(orderId);
      const snap = await orderRef.get();

      if (!snap.exists) return null;

      const data = snap.data();
      if (!data) return null;

      if (data.status === 'reembolsado' || data.paypalRefundId) {
        return { id: orderId, status: 'reembolsado' };
      }

      const refundPendingAt = new Date().toISOString();
      await orderRef.update({
        status: 'reembolso_pendiente',
        paypalCaptureId: captureId,
        paymentMethod: 'paypal',
        refundPendingAt,
        refundPendingReason: reason,
        refundLastError: lastError?.slice(0, 500) ?? null,
        updatedAt: refundPendingAt,
      });

      return { id: orderId, status: 'reembolso_pendiente' };
    },

    async cancelByUser(orderId, userId) {
      const db = getAdminDb();
      const docRef = db.collection('orders').doc(orderId);

      const result = await db.runTransaction(async (transaction) => {
        const doc = await transaction.get(docRef);
        if (!doc.exists) return null;

        const data = doc.data() as {
          userId?: string;
          status?: string;
          items?: Array<{ productId: string; selectedSize: string; quantity: number }>;
        } | undefined;

        if (!data || data.userId !== userId) return null;

        if (
          data.status === 'pendiente_pago' ||
          data.status === 'pago_fallido' ||
          data.status === 'reembolsado' ||
          data.status === 'reembolso_pendiente'
        ) {
          const previousStatus = data.status;
          transaction.update(docRef, {
            status: 'cancelado',
            updatedAt: new Date().toISOString(),
          });
          return {
            id: orderId,
            status: 'cancelado' as const,
            previousStatus,
          } satisfies CancelOrderResult;
        }

        if (data.status !== 'pagado') return null;

        const items = data.items ?? [];
        for (const item of items) {
          const productRef = db.collection('products').doc(item.productId);
          const snap = await transaction.get(productRef);
          if (snap.exists) {
            const productData = snap.data() as { stock?: Record<string, number> } | undefined;
            const available = productData?.stock?.[item.selectedSize] ?? 0;
            transaction.update(productRef, {
              [`stock.${item.selectedSize}`]: available + item.quantity,
            });
          }
        }

        transaction.update(docRef, {
          status: 'cancelado',
          updatedAt: new Date().toISOString(),
        });

        return {
          id: orderId,
          status: 'cancelado' as const,
          previousStatus: 'pagado',
        } satisfies CancelOrderResult;
      });

      return result;
    },

    async cancelAsAdmin(orderId) {
      const db = getAdminDb();
      const docRef = db.collection('orders').doc(orderId);

      const result = await db.runTransaction(async (transaction) => {
        const doc = await transaction.get(docRef);
        if (!doc.exists) return null;

        const data = doc.data() as {
          status?: string;
          items?: Array<{ productId: string; selectedSize: string; quantity: number }>;
        } | undefined;

        if (!data?.status) return null;

        const simpleCancelStatuses = [
          'pendiente_pago',
          'pago_fallido',
          'reembolsado',
          'reembolso_pendiente',
        ];

        if (simpleCancelStatuses.includes(data.status)) {
          const previousStatus = data.status;
          transaction.update(docRef, {
            status: 'cancelado',
            updatedAt: new Date().toISOString(),
          });
          return {
            id: orderId,
            status: 'cancelado' as const,
            previousStatus,
          } satisfies CancelOrderResult;
        }

        if (data.status === 'pagado' || data.status === 'enviado') {
          const items = data.items ?? [];
          for (const item of items) {
            const productRef = db.collection('products').doc(item.productId);
            const snap = await transaction.get(productRef);
            if (snap.exists) {
              const productData = snap.data() as { stock?: Record<string, number> } | undefined;
              const available = productData?.stock?.[item.selectedSize] ?? 0;
              transaction.update(productRef, {
                [`stock.${item.selectedSize}`]: available + item.quantity,
              });
            }
          }

          transaction.update(docRef, {
            status: 'cancelado',
            updatedAt: new Date().toISOString(),
          });

          return {
            id: orderId,
            status: 'cancelado' as const,
            previousStatus: data.status,
          } satisfies CancelOrderResult;
        }

        return null;
      });

      return result;
    },

    async updateStatus(orderId, status) {
      const db = getAdminDb();
      const docRef = db.collection('orders').doc(orderId);
      const doc = await docRef.get();

      if (!doc.exists) return null;

      await docRef.update({
        status,
        updatedAt: new Date().toISOString(),
      });

      return { id: orderId, status };
    },

    async listAll(options) {
      const db = getAdminDb();
      const limit = Math.min(Math.max(options?.limit ?? 100, 1), 200);

      let query: FirebaseFirestore.Query = db
        .collection('orders')
        .orderBy('createdAt', 'desc')
        .limit(limit);

      if (options?.cursor) {
        const cursorDoc = await db.collection('orders').doc(options.cursor).get();
        if (cursorDoc.exists) {
          query = query.startAfter(cursorDoc);
        }
      }

      const snapshot = await query.get();
      const orders = snapshot.docs.map((doc) => ({ ...docToOrder(doc.id, doc.data()) }));
      const lastDoc = snapshot.docs[snapshot.docs.length - 1];

      const page: OrderListPage = {
        orders,
        nextCursor: snapshot.docs.length === limit && lastDoc ? lastDoc.id : null,
        hasMore: snapshot.docs.length === limit,
      };
      return page;
    },

    async listPendingRefunds() {
      const db = getAdminDb();
      const snapshot = await db.collection('orders').where('status', '==', 'reembolso_pendiente').get();
      return snapshot.docs.map((doc) => ({ ...docToOrder(doc.id, doc.data()) }));
    },

    async listAllRaw() {
      const db = getAdminDb();
      const snapshot = await db.collection('orders').get();
      return snapshot.docs.map((doc) => ({ ...docToOrder(doc.id, doc.data()) }));
    },

    async computeDashboardStats(paidStatuses) {
      const db = getAdminDb();

      const [usersSnap, productsSnap, ordersSnap] = await Promise.all([
        db.collection('users').get(),
        db.collection('products').get(),
        db.collection('orders').get(),
      ]);

      const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const totalRevenue = orders.reduce((sum, o) => {
        const status = (o as Record<string, unknown>).status as string | undefined;
        if (!status || !paidStatuses.includes(status as OrderStatus)) return sum;
        return sum + (((o as Record<string, unknown>).total as number) || 0);
      }, 0);

      const recentOrders = [...orders]
        .sort((a, b) => {
          const ta = new Date((a as Record<string, unknown>).createdAt as string || 0).getTime();
          const tb = new Date((b as Record<string, unknown>).createdAt as string || 0).getTime();
          return tb - ta;
        })
        .slice(0, 6);

      const stats: DashboardStats = {
        totalUsers: usersSnap.size,
        totalProducts: productsSnap.size,
        totalOrders: ordersSnap.size,
        totalRevenue,
        recentOrders,
      };
      return stats;
    },
  };
}