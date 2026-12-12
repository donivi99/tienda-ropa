import { Router, type RequestHandler } from 'express';
import type { ProductUseCases } from '../../../application/use-cases/products/product-use-cases.js';
import type { ProductInput } from '../../../domain/product/product.js';
import { validate, validateProduct, validateProductUpdate } from '../middleware/validate.js';
import type { AuthRequest } from '../types.js';

export function createProductsRouter(deps: {
  products: ProductUseCases;
  authMiddleware: RequestHandler;
  adminMiddleware: RequestHandler;
}) {
  const router = Router();
  const { products, authMiddleware, adminMiddleware } = deps;

  router.get('/', async (req, res) => {
    try {
      const { genero, tipo, category } = req.query;
      const list = await products.getAllProducts({
        genero: genero as string,
        tipo: tipo as string,
        category: category as string,
        activeOnly: true,
      });
      res.json(list);
    } catch (err) {
      console.error('Error al obtener productos:', err);
      res.status(500).json({ error: 'Error al obtener productos' });
    }
  });

  router.get('/my-products', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const list = await products.getProductsByUser(req.user!.uid);
      res.json(list);
    } catch (err) {
      console.error('Error al obtener productos del usuario:', err);
      res.status(500).json({ error: 'Error al obtener productos' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const product = await products.getProductById(req.params.id as string);
      if (!product) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }
      res.json(product);
    } catch (err) {
      console.error('Error al obtener producto:', err);
      res.status(500).json({ error: 'Error al obtener producto' });
    }
  });

  router.post('/', authMiddleware, adminMiddleware, validate(validateProduct), async (req: AuthRequest, res) => {
    try {
      const product = await products.createProduct(req.body as ProductInput, req.user!.uid);
      res.status(201).json(product);
    } catch (err) {
      console.error('Error al crear producto:', err);
      res.status(500).json({ error: 'Error al crear producto' });
    }
  });

  router.put('/:id', authMiddleware, adminMiddleware, validate(validateProductUpdate), async (req: AuthRequest, res) => {
    try {
      const { productoId: _ignored, ...body } = req.body as Record<string, unknown> & {
        productoId?: string;
      };
      const product = await products.updateProduct(req.params.id as string, body);
      if (!product) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }
      res.json(product);
    } catch (err) {
      console.error('Error al actualizar producto:', err);
      res.status(500).json({ error: 'Error al actualizar producto' });
    }
  });

  router.delete('/:id', authMiddleware, adminMiddleware, async (req: AuthRequest, res) => {
    try {
      const deleted = await products.deleteProduct(req.params.id as string);
      if (!deleted) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }
      res.json({ message: 'Producto eliminado' });
    } catch (err) {
      console.error('Error al eliminar producto:', err);
      res.status(500).json({ error: 'Error al eliminar producto' });
    }
  });

  router.put('/:id/active', authMiddleware, adminMiddleware, async (req: AuthRequest, res) => {
    try {
      const result = await products.toggleProductActive(req.params.id as string);
      if (!result) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }
      res.json(result);
    } catch (err) {
      console.error('Error al cambiar estado:', err);
      res.status(500).json({ error: 'Error al cambiar estado' });
    }
  });

  return router;
}
