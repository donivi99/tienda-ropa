import app from '../backend/dist/index.js';

/**
 * Vercel serverless entry (monorepo).
 * bodyParser: false preserves raw Stripe/PayPal webhook bodies for signature verification.
 * In-memory cache and express-rate-limit are per-instance only on Vercel.
 */
export const config = {
  api: {
    bodyParser: false,
  },
};

export default app;
