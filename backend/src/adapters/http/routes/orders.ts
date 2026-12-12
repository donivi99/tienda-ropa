import { Router, type RequestHandler } from 'express';
import type { OrderUseCases } from '../../../application/use-cases/orders/order-use-cases.js';
import type { OrderInput } from '../../../domain/order/order.js';
import { isOrderPaymentReleasable } from '../../../domain/payment/payment-order.js';
import { validate, validateOrder } from '../middleware/validate.js';
import type { AuthRequest } from '../types.js';

export function createOrdersRouter(deps: {
  orders: OrderUseCases;
  syncOrderPayment: (orderId: string, userId: string) => Promise<unknown>;
  releasePaymentForOrder: (orderId: string) => Promise<void>;
  authMiddleware: RequestHandler;
}) {
  const router = Router();
  const { orders, syncOrderPayment, releasePaymentForOrder, authMiddleware } = deps;

  router.post('/', authMiddleware, validate(validateOrder), async (req: AuthRequest, res) => {
    try {
      if (!req.user?.email) {
        res.status(400).json({ error: 'El usuario no tiene email asociado' });
        return;
      }

      const order = await orders.createOrder(
        req.user!.uid,
        req.user.email,
        req.body.userName || 'Usuario',
        req.body as OrderInput,
      );
      res.status(201).json(order);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al crear pedido';
      res.status(500).json({ error: message });
    }
  });

  router.get('/', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const list = await orders.getOrdersByUser(req.user!.uid);
      res.json(list);
    } catch {
      res.status(500).json({ error: 'Error al obtener pedidos' });
    }
  });

  router.post('/:id/prepare-payment', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const orderId = req.params.id as string;
      const result = await syncOrderPayment(orderId, req.user!.uid);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al preparar el pago';
      res.status(400).json({ error: message });
    }
  });

  router.get('/:id', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const order = await orders.getOrderById(req.params.id as string, req.user!.uid);
      if (!order) {
        res.status(404).json({ error: 'Pedido no encontrado' });
        return;
      }
      res.json(order);
    } catch {
      res.status(500).json({ error: 'Error al obtener pedido' });
    }
  });

  router.put('/:id/cancel', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const orderId = req.params.id as string;
      const result = await orders.cancelOrder(orderId, req.user!.uid);
      if (!result) {
        res.status(404).json({ error: 'Pedido no encontrado o no se puede cancelar' });
        return;
      }
      if (isOrderPaymentReleasable(result.previousStatus)) {
        await releasePaymentForOrder(orderId);
      }
      res.json({ id: result.id, status: result.status });
    } catch {
      res.status(500).json({ error: 'Error al cancelar pedido' });
    }
  });

  return router;
}
