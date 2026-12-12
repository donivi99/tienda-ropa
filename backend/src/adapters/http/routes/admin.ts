import { Router, type RequestHandler } from 'express';
import type { AuthUseCases } from '../../../application/use-cases/auth/auth-use-cases.js';
import type { OrderUseCases } from '../../../application/use-cases/orders/order-use-cases.js';
import type { ProductUseCases } from '../../../application/use-cases/products/product-use-cases.js';
import type { OrderStatus } from '../../../domain/order/order.js';
import { isOrderPaymentReleasable } from '../../../domain/payment/payment-order.js';

export function createAdminRouter(deps: {
  auth: AuthUseCases;
  orders: OrderUseCases;
  products: ProductUseCases;
  releasePaymentForOrder: (orderId: string) => Promise<void>;
  authMiddleware: RequestHandler;
  adminMiddleware: RequestHandler;
}) {
  const router = Router();
  const {
    auth,
    orders,
    products,
    releasePaymentForOrder,
    authMiddleware,
    adminMiddleware,
  } = deps;

  router.get('/dashboard', authMiddleware, adminMiddleware, async (_req, res) => {
    try {
      const stats = await orders.getDashboardStats();
      res.json(stats);
    } catch (err) {
      console.error('Error al obtener estadísticas:', err);
      res.status(500).json({ error: 'Error al obtener estadísticas' });
    }
  });

  router.get('/users', authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : undefined;
      const cursor = req.query.cursor as string | undefined;
      const result = await auth.getAdminUsersWithStats(
        limit || cursor ? { limit, cursor } : undefined,
      );
      res.json({ ...result, adminEmail: auth.getProtectedAdminEmail() });
    } catch (err) {
      console.error('Error al obtener usuarios:', err);
      res.status(500).json({ error: 'Error al obtener usuarios' });
    }
  });

  router.get('/users/:uid', authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const user = await auth.getAdminUserDetail(req.params.uid as string);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado' });
        return;
      }
      res.json(user);
    } catch (err) {
      console.error('Error al obtener usuario:', err);
      res.status(500).json({ error: 'Error al obtener usuario' });
    }
  });

  router.get('/products', authMiddleware, adminMiddleware, async (_req, res) => {
    try {
      const list = await products.getAllProductsAdmin();
      res.json(list);
    } catch (err) {
      console.error('Error al obtener productos admin:', err);
      res.status(500).json({ error: 'Error al obtener productos' });
    }
  });

  router.get('/orders', authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : undefined;
      const cursor = req.query.cursor as string | undefined;
      const result = await orders.getAllOrders({ limit, cursor });
      res.json(result);
    } catch (err) {
      console.error('Error al obtener pedidos:', err);
      res.status(500).json({ error: 'Error al obtener pedidos' });
    }
  });

  router.get('/orders/:id', authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const order = await orders.getOrderById(req.params.id as string);
      if (!order) {
        res.status(404).json({ error: 'Pedido no encontrado' });
        return;
      }
      res.json(order);
    } catch (err) {
      console.error('Error al obtener pedido:', err);
      res.status(500).json({ error: 'Error al obtener pedido' });
    }
  });

  router.put('/orders/:id', authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { status } = req.body;
      const validStatuses = ['pagado', 'enviado', 'entregado', 'cancelado'];
      if (!validStatuses.includes(status)) {
        res.status(400).json({ error: 'Estado inválido' });
        return;
      }

      const orderId = req.params.id as string;
      const existing = await orders.getOrderById(orderId);
      if (!existing) {
        res.status(404).json({ error: 'Pedido no encontrado' });
        return;
      }

      const previousStatus = existing.status;
      let result;
      try {
        result = await orders.updateOrderStatusAsAdmin(orderId, status as OrderStatus);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Transición no permitida';
        res.status(400).json({ error: message });
        return;
      }
      if (!result) {
        res.status(404).json({ error: 'Pedido no encontrado' });
        return;
      }

      if (status === 'cancelado' && isOrderPaymentReleasable(previousStatus)) {
        await releasePaymentForOrder(orderId);
      }

      res.json(result);
    } catch (err) {
      console.error('Error al actualizar pedido:', err);
      res.status(500).json({ error: 'Error al actualizar pedido' });
    }
  });

  router.put('/products/:id/active', authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const result = await products.toggleProductActive(req.params.id as string);
      if (!result) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }
      res.json(result);
    } catch (err) {
      console.error('Error al cambiar estado del producto:', err);
      res.status(500).json({ error: 'Error al cambiar estado del producto' });
    }
  });

  return router;
}
