import type { ProductInput, ProductRecord } from '../../../domain/product/product.js';
import type { OrderInput } from '../../../domain/order/order.js';
import type { ShippingAddress } from '../../../domain/order/order.js';

export const sampleShippingAddress: ShippingAddress = {
  nombre: 'Test User',
  telefono: '600000000',
  calle: 'Calle Test',
  numero: '1',
  ciudad: 'Madrid',
  provincia: 'Madrid',
  codigoPostal: '28001',
};

export function sampleProductInput(overrides?: Partial<ProductInput>): ProductInput {
  return {
    name: 'Camiseta Test',
    description: 'Desc',
    price: 25,
    category: 'camisetas',
    genero: 'mujer',
    tipo: 'corto',
    images: ['https://example.com/img.jpg'],
    sizes: ['M', 'L'],
    colors: ['Negro'],
    stock: { M: 5, L: 3 },
    ...overrides,
  };
}

export function seedProductRecord(
  id: string,
  overrides?: Partial<ProductRecord>,
): ProductRecord {
  return {
    id,
    ...sampleProductInput(),
    productoId: 'PRD-0001',
    isActive: true,
    createdBy: 'creator-1',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function sampleOrderInput(productId: string, quantity = 1): OrderInput {
  return {
    items: [
      {
        productId,
        selectedSize: 'M',
        selectedColor: 'Negro',
        quantity,
      },
    ],
    shippingAddress: sampleShippingAddress,
    deliveryMethod: 'domicilio',
  };
}