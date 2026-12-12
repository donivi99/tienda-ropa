import { getAdminDb } from './firebase.js';
import type { ProductInput, ProductRecord } from '../../domain/product/product.js';
import type { StockSyncProduct } from '../../domain/order/order-items.js';
import type { ProductFilters, ProductRepository } from '../../application/ports/product-repository.js';
import { StockInsufficientError } from '../../domain/order/errors.js';
import { normalizeProductCategory } from '../../domain/product/product-category.js';

/** Maps a Firestore product snapshot into the domain ProductRecord shape. */
export function mapDocToProduct(doc: { id: string; data: () => FirebaseFirestore.DocumentData | undefined }): ProductRecord {
  return { id: doc.id, ...doc.data() } as ProductRecord;
}

export function createFirestoreProductRepository(): ProductRepository {
  return {
    async findAll(filters?: ProductFilters): Promise<ProductRecord[]> {
      const db = getAdminDb();
      let query: FirebaseFirestore.Query = db.collection('products');

      if (filters?.genero) query = query.where('genero', '==', filters.genero);
      if (filters?.tipo) query = query.where('tipo', '==', filters.tipo);
      if (filters?.category) query = query.where('category', '==', filters.category);

      const snapshot = await query.orderBy('price', 'asc').get();
      const products = snapshot.docs.map(mapDocToProduct);

      if (filters?.activeOnly) {
        return products.filter((p) => p.isActive !== false);
      }

      return products;
    },

    async findById(id: string): Promise<ProductRecord | null> {
      const db = getAdminDb();
      const doc = await db.collection('products').doc(id).get();
      if (!doc.exists) return null;
      return mapDocToProduct(doc);
    },

    async findStockViewById(id: string): Promise<StockSyncProduct | null> {
      const db = getAdminDb();
      const doc = await db.collection('products').doc(id).get();
      if (!doc.exists) return null;
      return doc.data() as StockSyncProduct;
    },

    async findByCreator(uid: string): Promise<ProductRecord[]> {
      const db = getAdminDb();
      const snapshot = await db
        .collection('products')
        .where('createdBy', '==', uid)
        .orderBy('createdAt', 'desc')
        .get();

      return snapshot.docs.map(mapDocToProduct);
    },

    async create(
      data: ProductInput & {
        productoId: string;
        isActive: boolean;
        createdBy: string;
        createdAt: string;
        updatedAt: string;
      },
    ): Promise<ProductRecord> {
      const db = getAdminDb();
      const payload = {
        ...data,
        category: normalizeProductCategory(data.category) as string,
      };
      const docRef = await db.collection('products').add(payload);
      return { id: docRef.id, ...payload };
    },

    async update(id: string, data: Record<string, unknown>): Promise<ProductRecord | null> {
      const db = getAdminDb();
      const docRef = db.collection('products').doc(id);
      const doc = await docRef.get();

      if (!doc.exists) return null;

      const updatePayload = {
        ...data,
        ...(data.category !== undefined
          ? { category: normalizeProductCategory(data.category as string) as string }
          : {}),
        updatedAt: new Date().toISOString(),
      };

      await docRef.update(updatePayload);

      return { id, ...doc.data(), ...updatePayload } as ProductRecord;
    },

    async delete(id: string): Promise<boolean> {
      const db = getAdminDb();
      const docRef = db.collection('products').doc(id);
      const doc = await docRef.get();
      if (!doc.exists) return false;
      await docRef.delete();
      return true;
    },

    async toggleActive(id: string): Promise<{ id: string; isActive: boolean } | null> {
      const db = getAdminDb();
      const docRef = db.collection('products').doc(id);
      const doc = await docRef.get();
      if (!doc.exists) return null;

      const current = doc.data()?.isActive ?? true;
      await docRef.update({
        isActive: !current,
        updatedAt: new Date().toISOString(),
      });

      return { id, isActive: !current };
    },

    async decrementStockForItems(
      items: Array<{ productId: string; selectedSize: string; quantity: number; name?: string }>,
    ): Promise<void> {
      const db = getAdminDb();

      await db.runTransaction(async (transaction) => {
        const checks = await Promise.all(
          items.map(async (item) => {
            const productRef = db.collection('products').doc(item.productId);
            const snap = await transaction.get(productRef);
            return { item, productRef, snap };
          }),
        );

        for (const { item, snap } of checks) {
          if (!snap.exists) {
            throw new Error(`Producto ${item.name ?? item.productId} no encontrado`);
          }
          const productData = snap.data() as { stock?: Record<string, number> } | undefined;
          const available = productData?.stock?.[item.selectedSize] ?? 0;
          if (available < item.quantity) {
            throw new StockInsufficientError(
              `Stock insuficiente para ${item.name ?? 'producto'} (talla ${item.selectedSize})`,
            );
          }
        }

        for (const { item, productRef, snap } of checks) {
          const productData = snap.data() as { stock?: Record<string, number> } | undefined;
          const available = productData?.stock?.[item.selectedSize] ?? 0;
          transaction.update(productRef, {
            [`stock.${item.selectedSize}`]: available - item.quantity,
          });
        }
      });
    },

    async restoreStockForItems(
      items: Array<{ productId: string; selectedSize: string; quantity: number }>,
    ): Promise<void> {
      const db = getAdminDb();

      await db.runTransaction(async (transaction) => {
        for (const item of items) {
          const productRef = db.collection('products').doc(item.productId);
          const snap = await transaction.get(productRef);
          if (snap.exists) {
            const productData = snap.data() as { stock?: Record<string, number> } | undefined;
            const available = productData?.stock?.[item.selectedSize] ?? 0;
            transaction.update(productRef, {
              [`stock.${item.selectedSize}`]: available + item.quantity,
            });
          }
        }
      });
    },
  };
}