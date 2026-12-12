import { getAppRoot } from '../app-root.js';

const stripe = () => getAppRoot().useCases.stripe;

export const isStripeConfigured = () => stripe().isStripeConfigured();
export const releaseStripePaymentForOrder = (
  ...args: Parameters<ReturnType<typeof stripe>['releaseStripePaymentForOrder']>
) => stripe().releaseStripePaymentForOrder(...args);
export const createStripePaymentIntent = (
  ...args: Parameters<ReturnType<typeof stripe>['createStripePaymentIntent']>
) => stripe().createStripePaymentIntent(...args);
export const syncOrderPayment = (
  ...args: Parameters<ReturnType<typeof stripe>['syncOrderPayment']>
) => stripe().syncOrderPayment(...args);
export const prepareOrderPayment = (
  ...args: Parameters<ReturnType<typeof stripe>['prepareOrderPayment']>
) => stripe().prepareOrderPayment(...args);
export const confirmStripePayment = (
  ...args: Parameters<ReturnType<typeof stripe>['confirmStripePayment']>
) => stripe().confirmStripePayment(...args);
export const handleStripeWebhook = (
  ...args: Parameters<ReturnType<typeof stripe>['handleStripeWebhook']>
) => stripe().handleStripeWebhook(...args);
export const retryPendingRefunds = (
  ...args: Parameters<ReturnType<typeof stripe>['retryPendingRefunds']>
) => stripe().retryPendingRefunds(...args);
export const releasePaymentForOrder = (
  ...args: Parameters<ReturnType<typeof stripe>['releasePaymentForOrder']>
) => stripe().releasePaymentForOrder(...args);
