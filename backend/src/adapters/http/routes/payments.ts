import { Router, type RequestHandler, type Request, type Response } from 'express';
import type { StripePaymentUseCases } from '../../../application/use-cases/payments/stripe-payment-use-cases.js';
import type { PayPalPaymentUseCases } from '../../../application/use-cases/payments/paypal-payment-use-cases.js';
import { PaymentValidationError } from '../../../domain/payment/payment-order.js';
import {
  validatePayPalCapture,
  validatePayPalCreateOrder,
  validatePayPalReconcile,
  validateStripeOrderId,
} from '../middleware/validatePayment.js';
import type { AuthRequest } from '../types.js';

export function createPaymentsRouter(deps: {
  stripe: StripePaymentUseCases;
  paypal: PayPalPaymentUseCases;
  authMiddleware: RequestHandler;
}) {
  const router = Router();
  const { stripe, paypal, authMiddleware } = deps;

  router.post(
    '/stripe/create-intent',
    authMiddleware,
    validateStripeOrderId,
    async (req: AuthRequest, res) => {
      try {
        if (!stripe.isStripeConfigured()) {
          res.status(503).json({ error: 'Pagos con tarjeta no configurados' });
          return;
        }

        const orderId = (req.body as { orderId: string }).orderId;
        const result = await stripe.createStripePaymentIntent(orderId, req.user!.uid);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al iniciar el pago';
        res.status(400).json({ error: message });
      }
    },
  );

  router.post(
    '/stripe/confirm',
    authMiddleware,
    validateStripeOrderId,
    async (req: AuthRequest, res) => {
      try {
        if (!stripe.isStripeConfigured()) {
          res.status(503).json({ error: 'Pagos con tarjeta no configurados' });
          return;
        }

        const orderId = (req.body as { orderId: string }).orderId;
        const result = await stripe.confirmStripePayment(orderId, req.user!.uid);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al confirmar el pago';
        res.status(400).json({ error: message });
      }
    },
  );

  router.post(
    '/paypal/create-order',
    authMiddleware,
    validatePayPalCreateOrder,
    async (req: AuthRequest, res) => {
      try {
        if (!paypal.isPayPalConfigured()) {
          res.status(503).json({ error: 'Pagos con PayPal no configurados' });
          return;
        }

        const orderId = (req.body as { orderId: string }).orderId;
        const result = await paypal.createPayPalOrder(orderId, req.user!.uid);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al iniciar el pago con PayPal';
        res.status(400).json({ error: message });
      }
    },
  );

  router.post(
    '/paypal/capture',
    authMiddleware,
    validatePayPalCapture,
    async (req: AuthRequest, res) => {
      try {
        if (!paypal.isPayPalConfigured()) {
          res.status(503).json({ error: 'Pagos con PayPal no configurados' });
          return;
        }

        const body = req.body as { orderId: string; paypalOrderId: string };
        const result = await paypal.capturePayPalOrder(
          body.orderId,
          req.user!.uid,
          body.paypalOrderId,
        );
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al capturar el pago con PayPal';
        res.status(400).json({ error: message });
      }
    },
  );

  router.post(
    '/paypal/reconcile',
    authMiddleware,
    validatePayPalReconcile,
    async (req: AuthRequest, res) => {
      try {
        if (!paypal.isPayPalConfigured()) {
          res.status(503).json({ error: 'Pagos con PayPal no configurados' });
          return;
        }

        const orderId = (req.body as { orderId: string }).orderId;
        const result = await paypal.reconcilePayPalOrder(orderId, req.user!.uid);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al reconciliar el pago con PayPal';
        res.status(400).json({ error: message });
      }
    },
  );

  return router;
}

export function createStripeWebhookHandler(stripe: StripePaymentUseCases) {
  return async function stripeWebhookHandler(req: Request, res: Response): Promise<void> {
    try {
      const signature = req.headers['stripe-signature'];
      const rawBody = req.body as Buffer;
      const result = await stripe.handleStripeWebhook(
        rawBody,
        typeof signature === 'string' ? signature : undefined,
      );
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Webhook error';
      console.error('[payments] Stripe webhook:', message);
      res.status(400).json({ error: message });
    }
  };
}

export function createPayPalWebhookHandler(paypal: PayPalPaymentUseCases) {
  return async function paypalWebhookHandler(req: Request, res: Response): Promise<void> {
    try {
      const rawBody = req.body as Buffer;
      const result = await paypal.handlePayPalWebhook(rawBody, req.headers);
      res.json(result);
    } catch (err) {
      if (err instanceof PaymentValidationError) {
        console.warn('[payments] PayPal webhook rechazado:', err.message);
        res.status(400).json({ error: err.message });
        return;
      }
      const message = err instanceof Error ? err.message : 'Webhook error';
      console.error('[payments] PayPal webhook:', message);
      res.status(400).json({ error: message });
    }
  };
}
