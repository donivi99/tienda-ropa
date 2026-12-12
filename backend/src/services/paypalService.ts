import { getAppRoot } from '../app-root.js';

const paypal = () => getAppRoot().useCases.paypal;

export const isPayPalConfigured = () => paypal().isPayPalConfigured();
export const createPayPalOrder = (
  ...args: Parameters<ReturnType<typeof paypal>['createPayPalOrder']>
) => paypal().createPayPalOrder(...args);
export const capturePayPalOrder = (
  ...args: Parameters<ReturnType<typeof paypal>['capturePayPalOrder']>
) => paypal().capturePayPalOrder(...args);
export const reconcilePayPalOrder = (
  ...args: Parameters<ReturnType<typeof paypal>['reconcilePayPalOrder']>
) => paypal().reconcilePayPalOrder(...args);
export const releasePayPalPaymentForOrder = (
  ...args: Parameters<ReturnType<typeof paypal>['releasePayPalPaymentForOrder']>
) => paypal().releasePayPalPaymentForOrder(...args);
export const retryPayPalRefundForOrder = (
  ...args: Parameters<ReturnType<typeof paypal>['retryPayPalRefundForOrder']>
) => paypal().retryPayPalRefundForOrder(...args);
export const handlePayPalWebhook = (
  ...args: Parameters<ReturnType<typeof paypal>['handlePayPalWebhook']>
) => paypal().handlePayPalWebhook(...args);

/** @deprecated Prefer OrderUseCases.setOrderPayPalOrderId via composition. */
export async function setOrderPayPalOrderId(
  orderId: string,
  userId: string,
  paypalOrderId: string,
) {
  return getAppRoot().useCases.orders.setOrderPayPalOrderId(orderId, userId, paypalOrderId);
}
