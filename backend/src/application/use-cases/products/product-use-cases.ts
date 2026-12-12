import type { ProductInput } from '../../../domain/product/product.js';
import type { ProductIdGenerator } from '../../ports/product-id-generator.js';
import type { ProductRepository } from '../../ports/product-repository.js';

export type ProductUseCasesDeps = {
  products: ProductRepository;
  productIds: ProductIdGenerator;
};

export function createProductUseCases(deps: ProductUseCasesDeps) {
  return {
    getAllProducts(filters?: {
      genero?: string;
      tipo?: string;
      category?: string;
      activeOnly?: boolean;
    }) {
      return deps.products.findAll(filters);
    },

    getAllProductsAdmin() {
      return deps.products.findAll();
    },

    getProductById(id: string) {
      return deps.products.findById(id);
    },

    async createProduct(data: ProductInput, createdBy: string) {
      const productoId = await deps.productIds.nextProductoId();
      const now = new Date().toISOString();
      return deps.products.create({
        ...data,
        productoId,
        isActive: true,
        createdBy,
        createdAt: now,
        updatedAt: now,
      });
    },

    updateProduct(id: string, data: Partial<ProductInput>) {
      return deps.products.update(id, data as Record<string, unknown>);
    },

    deleteProduct(id: string) {
      return deps.products.delete(id);
    },

    toggleProductActive(id: string) {
      return deps.products.toggleActive(id);
    },

    getProductsByUser(uid: string) {
      return deps.products.findByCreator(uid);
    },
  };
}

export type ProductUseCases = ReturnType<typeof createProductUseCases>;
