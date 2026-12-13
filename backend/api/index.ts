import app from '../dist/index.js';

/**
 * Vercel serverless entry for the Express API.
 * bodyParser: false keeps Stripe/PayPal webhook payloads as raw bytes for signature checks.
 */
export const config = {
  api: {
    bodyParser: false,
  },
};

export default app;
