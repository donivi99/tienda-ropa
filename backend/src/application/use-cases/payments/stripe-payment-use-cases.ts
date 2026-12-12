import type { StripePaymentGateway } from '../../ports/stripe-payment-gateway.js';
import type { OrderUseCases } from '../orders/order-use-cases.js';
import { eurosToStripeCents } from '../../../domain/pricing.js';
import {
  PaymentValidationError,
  type OrderPaymentRecord,
} from '../../../domain/payment/payment-order.js';
import {
  assertPaymentIntentMatchesOrder,
  getStripePaymentReleaseAction,
  validatePaymentIntentIdentity,
} from '../../../domain/payment/stripe-payment-rules.js';
import { isStockInsufficientError } from '../../../domain/order/errors.js';
import type { RefundPendingReason } from '../../../domain/order/order.js';

const REFUND_PENDING_USER_MESSAGE =
  'Estamos procesando el reembolso. Si no lo recibes en 48 h, contacta con soporte.';

export interface PayPalPaymentSidecar {
  isConfigured(): boolean;
  releasePayPalPaymentForOrder(orderId: string): Promise<void>;
  retryPayPalRefundForOrder(orderId: string): Promise<'refunded' | 'pending' | 'skipped'>;
}

export interface StripePaymentUseCasesDeps {
  orders: OrderUseCases;
  stripeGateway: StripePaymentGateway;
  paypal?: PayPalPaymentSidecar;
}

function asOrderPaymentRecord(order: OrderPaymentRecord): OrderPaymentRecord {
  return order;
}

export function createStripePaymentUseCases(deps: StripePaymentUseCasesDeps) {
  const { orders, stripeGateway, paypal } = deps;

  function isStripeConfigured(): boolean {
    return stripeGateway.isConfigured();
  }

  async function createIdempotentRefund(paymentIntentId: string): Promise<string> {
    const existingId = await stripeGateway.listRefundsForPaymentIntent(paymentIntentId);
    if (existingId) {
      return existingId;
    }
    return stripeGateway.createRefund(paymentIntentId);
  }

  async function issueRefundOrMarkPending(
    orderId: string,
    paymentIntentId: string,
    reason: RefundPendingReason,
  ): Promise<'refunded' | 'pending'> {
    try {
      const refundId = await createIdempotentRefund(paymentIntentId);
      const marked = await orders.markOrderRefunded(orderId, refundId, paymentIntentId);
      if (!marked) {
        const errMsg = 'No se pudo actualizar el pedido tras el reembolso en Stripe';
        await orders.markOrderRefundPending(orderId, paymentIntentId, reason, errMsg);
        console.error('[payments] REFUND_PENDING', { orderId, paymentIntentId, reason, errMsg });
        return 'pending';
      }
      return 'refunded';
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      await orders.markOrderRefundPending(orderId, paymentIntentId, reason, errMsg);
      console.error('[payments] REFUND_PENDING', { orderId, paymentIntentId, reason, err: errMsg });
      return 'pending';
    }
  }

  async function refundPaymentForCanceledOrder(
    orderId: string,
    order: OrderPaymentRecord,
    paymentIntentId: string,
  ) {
    if (order.status === 'reembolsado' || order.stripeRefundId) {
      return { id: orderId, status: 'reembolsado' as const };
    }

    const paymentIntent = await stripeGateway.retrievePaymentIntent(paymentIntentId);
    validatePaymentIntentIdentity(order, paymentIntent);
    const outcome = await issueRefundOrMarkPending(orderId, paymentIntent.id, 'order_canceled');
    if (outcome === 'pending') {
      return { id: orderId, status: 'reembolso_pendiente' as const };
    }
    console.error('[payments] Pedido cancelado %s reembolsado (cobro concurrente)', orderId);
    return { id: orderId, status: 'reembolsado' as const };
  }

  async function releaseStripePaymentForOrder(
    orderId: string,
    options?: { paymentIntentId?: string },
  ): Promise<void> {
    if (!isStripeConfigured()) {
      return;
    }

    const raw = await orders.getOrderById(orderId);
    if (!raw) {
      return;
    }

    const order = asOrderPaymentRecord(raw);
    const paymentIntentId = options?.paymentIntentId ?? order.stripePaymentIntentId;
    if (!paymentIntentId) {
      return;
    }

    try {
      const paymentIntent = await stripeGateway.retrievePaymentIntent(paymentIntentId);
      const action = getStripePaymentReleaseAction(paymentIntent.status);

      if (action === 'cancel') {
        try {
          await stripeGateway.cancelPaymentIntent(paymentIntentId);
        } catch (err) {
          console.error(
            '[payments] No se pudo cancelar PI %s del pedido %s:',
            paymentIntentId,
            orderId,
            err,
          );
        }
        return;
      }

      if (action === 'refund') {
        const outcome = await issueRefundOrMarkPending(orderId, paymentIntentId, 'order_canceled');
        if (outcome === 'refunded') {
          console.error(
            '[payments] Pedido %s reembolsado tras cancelación con cobro concurrente',
            orderId,
          );
        }
      }
    } catch (err) {
      console.error('[payments] Error al liberar PI del pedido %s:', orderId, err);
    }
  }

  async function cancelReusablePaymentIntentIfNeeded(paymentIntentId: string): Promise<void> {
    try {
      const existing = await stripeGateway.retrievePaymentIntent(paymentIntentId);
      const action = getStripePaymentReleaseAction(existing.status);
      if (action === 'cancel') {
        await stripeGateway.cancelPaymentIntent(paymentIntentId);
      }
    } catch (err) {
      console.error('[payments] No se pudo cancelar PI obsoleto %s:', paymentIntentId, err);
    }
  }

  async function createStripePaymentIntent(orderId: string, userId: string) {
    const prepared = await orders.preparePendingOrderPayment(orderId, userId);

    if (prepared.previousPaymentIntentId) {
      await cancelReusablePaymentIntentIfNeeded(prepared.previousPaymentIntentId);
    }

    const order = asOrderPaymentRecord(prepared.order);

    const status = order.status;
    if (status !== 'pendiente_pago') {
      throw new Error('El pedido no está pendiente de pago');
    }

    const total = typeof order.total === 'number' ? order.total : 0;
    if (total <= 0) {
      throw new Error('Total de pedido inválido');
    }

    const amount = eurosToStripeCents(total);

    const existingIntentId = order.stripePaymentIntentId;
    if (existingIntentId) {
      try {
        const existing = await stripeGateway.retrievePaymentIntent(existingIntentId);
        if (
          existing.status === 'requires_payment_method' ||
          existing.status === 'requires_confirmation' ||
          existing.status === 'requires_action'
        ) {
          if (existing.metadata.orderId === orderId && existing.amount === amount) {
            return {
              clientSecret: existing.clientSecret,
              paymentIntentId: existing.id,
            };
          }

          await cancelReusablePaymentIntentIfNeeded(existingIntentId);
        }
      } catch {
        // Crear nuevo intent si el anterior no es reutilizable
      }
    }

    const paymentIntent = await stripeGateway.createPaymentIntent({
      amount,
      currency: 'eur',
      metadata: { orderId, userId },
    });

    const linked = await orders.setOrderPaymentIntentId(orderId, userId, paymentIntent.id);
    if (!linked) {
      try {
        await stripeGateway.cancelPaymentIntent(paymentIntent.id);
      } catch (err) {
        console.error(
          '[payments] PI huérfano %s tras fallo al vincular pedido %s:',
          paymentIntent.id,
          orderId,
          err,
        );
      }
      throw new Error('El pedido ya no está disponible para pago. Vuelve a intentarlo.');
    }

    return {
      clientSecret: paymentIntent.clientSecret,
      paymentIntentId: paymentIntent.id,
      order: prepared.order,
      adjustments: prepared.adjustments,
      quantitySummary: prepared.quantitySummary,
    };
  }

  async function syncOrderPayment(orderId: string, userId: string) {
    const prepared = await orders.preparePendingOrderPayment(orderId, userId);

    if (prepared.previousPaymentIntentId) {
      await cancelReusablePaymentIntentIfNeeded(prepared.previousPaymentIntentId);
    }

    return {
      order: prepared.order,
      adjustments: prepared.adjustments,
      quantitySummary: prepared.quantitySummary,
    };
  }

  async function prepareOrderPayment(orderId: string, userId: string) {
    if (!isStripeConfigured()) {
      throw new Error('Pagos con tarjeta no configurados');
    }

    const synced = await syncOrderPayment(orderId, userId);
    const payment = await createStripePaymentIntent(orderId, userId);

    return {
      ...synced,
      clientSecret: payment.clientSecret,
      paymentIntentId: payment.paymentIntentId,
    };
  }

  async function fulfillPaidOrderOrRefund(orderId: string, paymentIntentId: string) {
    const raw = await orders.getOrderById(orderId);
    if (!raw) {
      throw new Error('Pedido no encontrado');
    }
    const order = asOrderPaymentRecord(raw);

    if (order.status === 'reembolsado' || order.stripeRefundId) {
      return { id: orderId, status: 'reembolsado' as const };
    }

    if (order.status === 'reembolso_pendiente') {
      return { id: orderId, status: 'reembolso_pendiente' as const };
    }

    try {
      return await orders.fulfillPaidOrder(orderId, paymentIntentId, 'stripe');
    } catch (err) {
      if (!isStockInsufficientError(err)) {
        throw err;
      }

      const outcome = await issueRefundOrMarkPending(orderId, paymentIntentId, 'stock_insufficient');
      if (outcome === 'pending') {
        throw new Error(
          `El producto se agotó durante el pago. ${REFUND_PENDING_USER_MESSAGE}`,
        );
      }

      console.error('[payments] Pedido %s reembolsado por stock insuficiente', orderId);
      throw new Error('El producto se agotó durante el pago; se ha procesado el reembolso.');
    }
  }

  async function confirmStripePayment(orderId: string, userId: string) {
    const raw = await orders.getOrderById(orderId, userId);
    if (!raw) {
      throw new Error('Pedido no encontrado');
    }
    const order = asOrderPaymentRecord(raw);

    if (order.status === 'pagado') {
      return { id: orderId, status: 'pagado' as const };
    }

    if (order.status === 'reembolsado') {
      return { id: orderId, status: 'reembolsado' as const };
    }

    if (order.status === 'reembolso_pendiente') {
      return { id: orderId, status: 'reembolso_pendiente' as const };
    }

    const paymentIntentId = order.stripePaymentIntentId;
    if (!paymentIntentId) {
      if (order.status === 'cancelado') {
        throw new Error('El pedido fue cancelado');
      }
      throw new Error('No hay pago iniciado para este pedido');
    }

    const paymentIntent = await stripeGateway.retrievePaymentIntent(paymentIntentId);

    if (order.status === 'cancelado') {
      if (paymentIntent.status === 'succeeded') {
        return refundPaymentForCanceledOrder(orderId, order, paymentIntentId);
      }
      throw new Error('El pedido fue cancelado');
    }

    const match = assertPaymentIntentMatchesOrder(order, paymentIntent, { requireSucceeded: false });

    if (match === 'already_fulfilled') {
      return order.status === 'reembolsado'
        ? { id: orderId, status: 'reembolsado' as const }
        : { id: orderId, status: 'pagado' as const };
    }

    if (paymentIntent.status === 'succeeded') {
      assertPaymentIntentMatchesOrder(order, paymentIntent, { requireSucceeded: true });
      return fulfillPaidOrderOrRefund(orderId, paymentIntentId);
    }

    if (paymentIntent.status === 'canceled' || paymentIntent.status === 'requires_payment_method') {
      await orders.markOrderPaymentFailed(orderId, paymentIntentId);
      throw new Error('El pago no se completó');
    }

    throw new Error('Pago aún en proceso');
  }

  async function processPaymentIntentSucceeded(paymentIntent: {
    id: string;
    amount: number;
    status: string;
    metadata: { orderId?: string; userId?: string };
  }) {
    const orderId = paymentIntent.metadata.orderId;
    if (!orderId) {
      console.warn('[payments] Webhook payment_intent.succeeded sin orderId en metadata');
      return;
    }

    const raw = await orders.getOrderById(orderId);
    if (!raw) {
      console.warn('[payments] Webhook: pedido %s no encontrado', orderId);
      return;
    }

    const order = asOrderPaymentRecord(raw);

    if (order.status === 'reembolso_pendiente') {
      const piId =
        order.stripePaymentIntentId ??
        (typeof paymentIntent.id === 'string' ? paymentIntent.id : undefined);
      if (piId) {
        const reason =
          (raw as { refundPendingReason?: RefundPendingReason }).refundPendingReason ??
          'order_canceled';
        await issueRefundOrMarkPending(orderId, piId, reason);
      }
      return;
    }

    if (order.status === 'cancelado') {
      if (paymentIntent.status === 'succeeded') {
        await refundPaymentForCanceledOrder(orderId, order, paymentIntent.id);
      }
      return;
    }

    const match = assertPaymentIntentMatchesOrder(order, paymentIntent);

    if (match === 'already_fulfilled') {
      return;
    }

    await fulfillPaidOrderOrRefund(orderId, paymentIntent.id);
  }

  async function processPaymentIntentFailed(paymentIntent: {
    id: string;
    metadata: { orderId?: string };
  }) {
    const orderId = paymentIntent.metadata.orderId;
    if (!orderId) return;

    const raw = await orders.getOrderById(orderId);
    if (!raw) return;

    const order = asOrderPaymentRecord(raw);
    if (order.stripePaymentIntentId && paymentIntent.id !== order.stripePaymentIntentId) {
      console.warn('[payments] Webhook payment_failed: PI no coincide con pedido %s', orderId);
      return;
    }

    await orders.markOrderPaymentFailed(orderId, paymentIntent.id);
  }

  async function handleStripeWebhook(rawBody: Buffer, signature: string | undefined) {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      throw new Error('STRIPE_WEBHOOK_SECRET no configurada');
    }

    if (!signature) {
      throw new Error('Firma de webhook ausente');
    }

    const event = await stripeGateway.constructWebhookEvent(rawBody, signature, webhookSecret);

    try {
      switch (event.type) {
        case 'payment_intent.succeeded':
          await processPaymentIntentSucceeded(event.paymentIntent);
          break;
        case 'payment_intent.payment_failed':
          await processPaymentIntentFailed(event.paymentIntent);
          break;
        default:
          break;
      }
    } catch (err) {
      if (err instanceof PaymentValidationError) {
        console.warn('[payments] Webhook rechazado:', err.message);
        return { received: true };
      }
      throw err;
    }

    return { received: true };
  }

  async function retryPendingRefunds(): Promise<{
    processed: number;
    resolved: number;
    failed: number;
  }> {
    if (!isStripeConfigured() && !paypal?.isConfigured()) {
      return { processed: 0, resolved: 0, failed: 0 };
    }

    const pending = await orders.getPendingRefundOrders();
    let resolved = 0;
    let failed = 0;

    for (const row of pending) {
      const order = asOrderPaymentRecord(row as OrderPaymentRecord);
      const isPayPalOrder =
        order.paymentMethod === 'paypal' || order.paypalCaptureId || order.paypalOrderId;

      if (isPayPalOrder) {
        if (!paypal) {
          failed += 1;
          continue;
        }
        const outcome = await paypal.retryPayPalRefundForOrder(order.id);
        if (outcome === 'refunded') {
          resolved += 1;
        } else {
          failed += 1;
        }
        continue;
      }

      const paymentIntentId = order.stripePaymentIntentId;
      if (!paymentIntentId) {
        failed += 1;
        continue;
      }

      const reason =
        (row as { refundPendingReason?: RefundPendingReason }).refundPendingReason ??
        'order_canceled';
      const outcome = await issueRefundOrMarkPending(order.id, paymentIntentId, reason);
      if (outcome === 'refunded') {
        resolved += 1;
      } else {
        failed += 1;
      }
    }

    return { processed: pending.length, resolved, failed };
  }

  async function releasePaymentForOrder(orderId: string): Promise<void> {
    const raw = await orders.getOrderById(orderId);
    if (!raw) return;

    const order = asOrderPaymentRecord(raw);
    const isPayPalOrder =
      order.paymentMethod === 'paypal' || order.paypalOrderId || order.paypalCaptureId;

    if (isPayPalOrder) {
      await paypal?.releasePayPalPaymentForOrder(orderId);
      return;
    }

    if (order.stripePaymentIntentId) {
      await releaseStripePaymentForOrder(orderId);
    }
  }

  return {
    isStripeConfigured,
    releaseStripePaymentForOrder,
    createStripePaymentIntent,
    syncOrderPayment,
    prepareOrderPayment,
    confirmStripePayment,
    handleStripeWebhook,
    retryPendingRefunds,
    releasePaymentForOrder,
  };
}

export type StripePaymentUseCases = ReturnType<typeof createStripePaymentUseCases>;