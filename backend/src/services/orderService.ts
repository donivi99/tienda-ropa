import { getAppRoot } from '../app-root.js';

const orders = () => getAppRoot().useCases.orders;

export const createOrder = (...args: Parameters<ReturnType<typeof orders>['createOrder']>) =>
  orders().createOrder(...args);
export const preparePendingOrderPayment = (
  ...args: Parameters<ReturnType<typeof orders>['preparePendingOrderPayment']>
) => orders().preparePendingOrderPayment(...args);
export const fulfillPaidOrder = (...args: Parameters<ReturnType<typeof orders>['fulfillPaidOrder']>) =>
  orders().fulfillPaidOrder(...args);
export const setOrderPaymentIntentId = (
  ...args: Parameters<ReturnType<typeof orders>['setOrderPaymentIntentId']>
) => orders().setOrderPaymentIntentId(...args);
export const markOrderPaymentFailed = (
  ...args: Parameters<ReturnType<typeof orders>['markOrderPaymentFailed']>
) => orders().markOrderPaymentFailed(...args);
export const markOrderRefunded = (...args: Parameters<ReturnType<typeof orders>['markOrderRefunded']>) =>
  orders().markOrderRefunded(...args);
export const markOrderRefundPending = (
  ...args: Parameters<ReturnType<typeof orders>['markOrderRefundPending']>
) => orders().markOrderRefundPending(...args);
export const getOrdersByUser = (...args: Parameters<ReturnType<typeof orders>['getOrdersByUser']>) =>
  orders().getOrdersByUser(...args);
export const getOrderById = (...args: Parameters<ReturnType<typeof orders>['getOrderById']>) =>
  orders().getOrderById(...args);
export const cancelOrder = (...args: Parameters<ReturnType<typeof orders>['cancelOrder']>) =>
  orders().cancelOrder(...args);
export const cancelOrderAsAdmin = (
  ...args: Parameters<ReturnType<typeof orders>['cancelOrderAsAdmin']>
) => orders().cancelOrderAsAdmin(...args);
export const updateOrderStatusAsAdmin = (
  ...args: Parameters<ReturnType<typeof orders>['updateOrderStatusAsAdmin']>
) => orders().updateOrderStatusAsAdmin(...args);
export const getAllOrders = (...args: Parameters<ReturnType<typeof orders>['getAllOrders']>) =>
  orders().getAllOrders(...args);
export const getPendingRefundOrders = (
  ...args: Parameters<ReturnType<typeof orders>['getPendingRefundOrders']>
) => orders().getPendingRefundOrders(...args);
export const updateOrderStatus = (
  ...args: Parameters<ReturnType<typeof orders>['updateOrderStatus']>
) => orders().updateOrderStatus(...args);
export const getDashboardStats = (...args: Parameters<ReturnType<typeof orders>['getDashboardStats']>) =>
  orders().getDashboardStats(...args);
export const getAdminAllowedStatuses = (
  ...args: Parameters<ReturnType<typeof orders>['getAdminAllowedStatuses']>
) => orders().getAdminAllowedStatuses(...args);
export const isAdminCancelWithStockRestore = (
  ...args: Parameters<ReturnType<typeof orders>['isAdminCancelWithStockRestore']>
) => orders().isAdminCancelWithStockRestore(...args);
