import { getDefaultMemoryCacheStore } from './adapters/cache/memory-cache.js';
import { createFirebaseAuthGateway } from './adapters/auth/firebase-auth-gateway.js';
import { createFirestoreCreatorMessageRepository } from './adapters/persistence/firestore-creator-message-repository.js';
import { createFirestoreOrderRepository } from './adapters/persistence/firestore-order-repository.js';
import { createFirestoreProductIdGenerator } from './adapters/persistence/firestore-product-id-generator.js';
import { createFirestoreProductRepository } from './adapters/persistence/firestore-product-repository.js';
import { createFirestoreUserRepository } from './adapters/persistence/firestore-user-repository.js';
import { createPayPalPaymentGateway } from './adapters/payments/paypal-gateway.js';
import { createStripePaymentGateway } from './adapters/payments/stripe-gateway.js';
import { createAdminMiddleware } from './adapters/http/middleware/admin.js';
import { createAuthMiddleware } from './adapters/http/middleware/auth.js';
import { validatePayPalWebhookHeaders } from './adapters/http/middleware/validatePayment.js';
import { createAdminRouter } from './adapters/http/routes/admin.js';
import { createAuthRouter } from './adapters/http/routes/auth.js';
import { createContactRouter } from './adapters/http/routes/contact.js';
import { createOrdersRouter } from './adapters/http/routes/orders.js';
import {
  createPayPalWebhookHandler,
  createPaymentsRouter,
  createStripeWebhookHandler,
} from './adapters/http/routes/payments.js';
import { createProductsRouter } from './adapters/http/routes/products.js';
import { createAuthUseCases } from './application/use-cases/auth/auth-use-cases.js';
import { createCreateCreatorMessage } from './application/use-cases/contact/create-creator-message.js';
import { createOrderUseCases } from './application/use-cases/orders/order-use-cases.js';
import { createPayPalPaymentUseCases } from './application/use-cases/payments/paypal-payment-use-cases.js';
import { createStripePaymentUseCases } from './application/use-cases/payments/stripe-payment-use-cases.js';
import { createProductUseCases } from './application/use-cases/products/product-use-cases.js';

export function createCompositionRoot() {
  const cache = getDefaultMemoryCacheStore();
  const productsRepo = createFirestoreProductRepository();
  const productIds = createFirestoreProductIdGenerator();
  const ordersRepo = createFirestoreOrderRepository();
  const usersRepo = createFirestoreUserRepository();
  const messagesRepo = createFirestoreCreatorMessageRepository();
  const authGateway = createFirebaseAuthGateway();
  const stripeGateway = createStripePaymentGateway();
  const paypalGateway = createPayPalPaymentGateway();

  const products = createProductUseCases({ products: productsRepo, productIds });
  const orders = createOrderUseCases({
    orderRepository: ordersRepo,
    productRepository: productsRepo,
    cacheStore: cache,
  });
  const auth = createAuthUseCases({
    users: usersRepo,
    orders: ordersRepo,
    auth: authGateway,
    cache,
  });
  const createCreatorMessage = createCreateCreatorMessage(messagesRepo);

  const paypal = createPayPalPaymentUseCases({
    orders,
    paypalGateway,
  });
  const stripe = createStripePaymentUseCases({
    orders,
    stripeGateway,
    paypal: {
      isConfigured: () => paypal.isPayPalConfigured(),
      releasePayPalPaymentForOrder: (orderId) => paypal.releasePayPalPaymentForOrder(orderId),
      retryPayPalRefundForOrder: (orderId) => paypal.retryPayPalRefundForOrder(orderId),
    },
  });

  const authMiddleware = createAuthMiddleware(authGateway);
  const adminMiddleware = createAdminMiddleware({
    users: usersRepo,
    auth: authGateway,
  });

  const routers = {
    auth: createAuthRouter({ auth, authMiddleware, adminMiddleware }),
    products: createProductsRouter({ products, authMiddleware, adminMiddleware }),
    orders: createOrdersRouter({
      orders,
      syncOrderPayment: stripe.syncOrderPayment,
      releasePaymentForOrder: stripe.releasePaymentForOrder,
      authMiddleware,
    }),
    payments: createPaymentsRouter({ stripe, paypal, authMiddleware }),
    admin: createAdminRouter({
      auth,
      orders,
      products,
      releasePaymentForOrder: stripe.releasePaymentForOrder,
      authMiddleware,
      adminMiddleware,
    }),
    contact: createContactRouter({ createCreatorMessage, authMiddleware }),
  };

  return {
    routers,
    useCases: { products, orders, auth, stripe, paypal, createCreatorMessage },
    webhooks: {
      stripe: createStripeWebhookHandler(stripe),
      paypal: createPayPalWebhookHandler(paypal),
      validatePayPalWebhookHeaders,
    },
    isStripeConfigured: () => stripe.isStripeConfigured(),
    isPayPalConfigured: () => paypal.isPayPalConfigured(),
  };
}

export type CompositionRoot = ReturnType<typeof createCompositionRoot>;
