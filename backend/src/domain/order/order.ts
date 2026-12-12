export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
  image: string;
}

export interface ShippingAddress {
  nombre: string;
  telefono: string;
  calle: string;
  numero: string;
  piso?: string;
  puerta?: string;
  portal?: string;
  escalera?: string;
  ciudad: string;
  provincia: string;
  codigoPostal: string;
  referencias?: string;
}

export interface OrderItemInput {
  productId: string;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
}

export interface OrderInput {
  items: OrderItemInput[];
  shippingAddress: ShippingAddress;
  deliveryMethod: 'domicilio';
}

export type OrderStatus =
  | 'pendiente_pago'
  | 'pagado'
  | 'enviado'
  | 'entregado'
  | 'cancelado'
  | 'pago_fallido'
  | 'reembolsado'
  | 'reembolso_pendiente';

export type RefundPendingReason = 'stock_insufficient' | 'order_canceled';

export interface StockAdjustment {
  productId: string;
  name: string;
  selectedSize: string;
  requestedQuantity: number;
  availableQuantity: number;
  appliedQuantity: number;
}

export interface OrderQuantitySummary {
  requestedTotal: number;
  appliedTotal: number;
}

export const SHIPPING_FEE = 4.99;

export function computeOrderTotals(items: OrderItem[]): {
  subtotal: number;
  shippingFee: number;
  total: number;
} {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingFee = items.length > 0 ? SHIPPING_FEE : 0;
  const total = Math.round((subtotal + shippingFee) * 100) / 100;
  return { subtotal, shippingFee, total };
}
