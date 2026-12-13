import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import { getAppRoot } from './app-root.js';

const appRoot = getAppRoot();
const isVercel = Boolean(process.env.VERCEL);

if (
  process.env.NODE_ENV === 'production' &&
  appRoot.isStripeConfigured() &&
  !process.env.STRIPE_WEBHOOK_SECRET?.trim()
) {
  // On Vercel, allow boot without webhook secret so the API can serve auth/catalog;
  // Stripe webhook signature verification will still fail until STRIPE_WEBHOOK_SECRET is set.
  if (isVercel) {
    console.warn('STRIPE_WEBHOOK_SECRET missing: Stripe webhooks will not verify until configured');
  } else {
    throw new Error('STRIPE_WEBHOOK_SECRET es obligatorio en producción cuando Stripe está configurado');
  }
}

if (
  process.env.NODE_ENV === 'production' &&
  appRoot.isPayPalConfigured() &&
  !process.env.PAYPAL_WEBHOOK_ID?.trim()
) {
  if (isVercel) {
    console.warn('PAYPAL_WEBHOOK_ID missing: PayPal webhooks will not verify until configured');
  } else {
    throw new Error('PAYPAL_WEBHOOK_ID es obligatorio en producción cuando PayPal está configurado');
  }
}

const app = express();
const PORT = process.env.PORT || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const stripeConnectSrc = [
  'https://api.stripe.com',
  'https://*.stripe.com',
];

const paypalConnectSrc = [
  'https://www.paypal.com',
  'https://www.sandbox.paypal.com',
  'https://api-m.paypal.com',
  'https://api-m.sandbox.paypal.com',
];

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        'https://js.stripe.com',
        'https://www.paypal.com',
        'https://www.sandbox.paypal.com',
      ],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'https:', 'data:'],
      frameSrc: [
        "'self'",
        'https://js.stripe.com',
        'https://hooks.stripe.com',
        'https://www.paypal.com',
        'https://www.sandbox.paypal.com',
      ],
      connectSrc: [
        "'self'",
        'https://*.googleapis.com',
        'https://*.firebaseio.com',
        'https://*.cloudfunctions.net',
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
        'https://api.cloudinary.com',
        'https://res.cloudinary.com',
        'https://images.unsplash.com',
        ...stripeConnectSrc,
        ...paypalConnectSrc,
      ],
    },
  },
}));
app.use(cors({
  origin: [
    'http://localhost:3001',
    'http://localhost:3000',
    'https://tienda-ropa-jet.vercel.app',
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.post(
  '/api/payments/stripe/webhook',
  express.raw({ type: 'application/json' }),
  appRoot.webhooks.stripe,
);

app.post(
  '/api/payments/paypal/webhook',
  express.raw({ type: 'application/json' }),
  appRoot.webhooks.validatePayPalWebhookHeaders,
  appRoot.webhooks.paypal,
);

// JSON for normal routes. Webhooks above use express.raw so Stripe/PayPal get a Buffer.
// On Vercel, api/index.ts disables the platform body parser so this raw body is preserved.
app.use(express.json({
  verify: (req, _res, buf) => {
    // Keep a copy for any middleware that needs the unmodified payload.
    (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
  },
}));
// Rate limit is per serverless instance (not global). Acceptable for soft abuse control.
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', appRoot.routers.auth);
app.use('/api/products', appRoot.routers.products);
app.use('/api/orders', appRoot.routers.orders);
app.use('/api/payments', appRoot.routers.payments);
app.use('/api/admin', appRoot.routers.admin);
app.use('/api/contact', appRoot.routers.contact);

// Monolithic production (Railway/local) can serve the Vite build; Vercel hosts frontend separately.
if (process.env.NODE_ENV === 'production' && !isVercel) {
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  app.use(express.static(frontendDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

if (!isVercel) {
  app.listen(PORT, () => {
    console.log(`Backend running on http://localhost:${PORT}`);
  });
}

export default app;
