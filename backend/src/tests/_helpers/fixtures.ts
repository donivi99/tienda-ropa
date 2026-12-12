/**
 * Shared fixtures for readable layer tests.
 * Keep setup here so each test file can focus on the business rule.
 */
export const shippingAddress = {
  nombre: 'Ana',
  telefono: '600000000',
  calle: 'Calle Mayor',
  numero: '1',
  ciudad: 'Madrid',
  provincia: 'Madrid',
  codigoPostal: '28001',
};

export function pendingOrderInput(productId = 'prod-1') {
  return {
    items: [
      {
        productId,
        selectedSize: 'M',
        selectedColor: 'Negro',
        quantity: 1,
      },
    ],
    shippingAddress,
    deliveryMethod: 'domicilio' as const,
  };
}
