import type {
  OrderInput,
  OrderItem,
  OrderStatus,
  RefundPendingReason,
  ShippingAddress,
} from '../../domain/order/order.js';
import type { PaymentProvider } from '../../domain/payment/payment-order.js';

export interface OrderRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  items: OrderItem[];
  itemsAtCreation?: OrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus | string;
  shippingAddress: ShippingAddress;
  deliveryMethod?: string;
  paymentMethod?: PaymentProvider | string | null;
  stripePaymentIntentId?: string | null;
  paypalOrderId?: string | null;
  paypalCaptureId?: string | null;
  stripeRefundId?: string | null;
  paypalRefundId?: string | null;
  paidAt?: string | null;
  createdAt: string;
  updatedAt: string;
  refundPendingAt?: string | null;
  refundPendingReason?: RefundPendingReason | null;
  refundLastError?: string | null;
  refundedAt?: string | null;
}

export interface CreateOrderResult {
  id: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  status: 'pendiente_pago';
}

export interface FulfillPaidOrderResult {
  id: string;
  status: 'pagado';
  alreadyFulfilled: boolean;
}

export interface CancelOrderResult {
  id: string;
  status: 'cancelado';
  previousStatus: string;
}

export interface OrderListPage {
  orders: Array<OrderRecord & Record<string, unknown>>;
  nextCursor: string | null;
  hasMore: boolean;
}

export interface DashboardStats {
  totalUsers: number;
  totalProducts: number;
  totalOrders: number;
  totalRevenue: number;
  recentOrders: Array<Record<string, unknown> & { id: string }>;
}

export interface OrderRepository {
  create(
    userId: string,
    userEmail: string,
    userName: string,
    data: OrderInput,
    items: OrderItem[],
    totals: { subtotal: number; shippingFee: number; total: number },
  ): Promise<CreateOrderResult>;

  findById(orderId: string): Promise<OrderRecord | null>;
  findByIdForUser(orderId: string, userId: string): Promise<OrderRecord | null>;
  findByUserId(userId: string): Promise<Array<OrderRecord & Record<string, unknown>>>;

  updateOrderFields(orderId: string, fields: Record<string, unknown>): Promise<void>;

  fulfillPaidOrder(
    orderId: string,
    paymentReferenceId: string,
    paymentMethod: PaymentProvider,
  ): Promise<FulfillPaidOrderResult>;

  setStripePaymentIntentId(
    orderId: string,
    userId: string,
    paymentIntentId: string,
  ): Promise<{ id: string; stripePaymentIntentId: string } | null>;

  setPayPalOrderId(
    orderId: string,
    userId: string,
    paypalOrderId: string,
  ): Promise<{ id: string; paypalOrderId: string } | null>;

  markPaymentFailed(
    orderId: string,
    paymentIntentId?: string,
  ): Promise<{ id: string; status: 'pago_fallido' } | null>;

  markRefundedStripe(
    orderId: string,
    refundId: string,
    paymentIntentId: string,
  ): Promise<{ id: string; status: 'reembolsado' } | null>;

  markRefundPendingStripe(
    orderId: string,
    paymentIntentId: string,
    reason: RefundPendingReason,
    lastError?: string,
  ): Promise<{ id: string; status: 'reembolsado' | 'reembolso_pendiente' } | null>;

  markRefundedPayPal(
    orderId: string,
    refundId: string,
    captureId: string,
  ): Promise<{ id: string; status: 'reembolsado' } | null>;

  markRefundPendingPayPal(
    orderId: string,
    captureId: string,
    reason: RefundPendingReason,
    lastError?: string,
  ): Promise<{ id: string; status: 'reembolsado' | 'reembolso_pendiente' } | null>;

  cancelByUser(orderId: string, userId: string): Promise<CancelOrderResult | null>;
  cancelAsAdmin(orderId: string): Promise<CancelOrderResult | null>;
  updateStatus(orderId: string, status: string): Promise<{ id: string; status: string } | null>;

  listAll(options?: { limit?: number; cursor?: string }): Promise<OrderListPage>;
  listPendingRefunds(): Promise<Array<OrderRecord & Record<string, unknown>>>;
  /** Full collection scan for admin user-order stats maps. */
  listAllRaw(): Promise<Array<OrderRecord & Record<string, unknown>>>;
  computeDashboardStats(paidStatuses: OrderStatus[]): Promise<DashboardStats>;
}