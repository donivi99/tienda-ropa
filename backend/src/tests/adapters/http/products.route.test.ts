import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createProductsRouter } from '../../../adapters/http/routes/products.js';
import { createProductUseCases } from '../../../application/use-cases/products/product-use-cases.js';
import { createFakeProductIdGenerator } from '../../../application/use-cases/_fakes/fake-product-id-generator.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../../application/use-cases/_fakes/in-memory-product-repository.js';
import type { RequestHandler } from 'express';

const noopAuth: RequestHandler = (_req, _res, next) => next();

async function withServer(app: express.Express, run: (base: string) => Promise<void>) {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

describe('adapters http products router', () => {
  it('GET / returns active products only', async () => {
    const products = createInMemoryProductRepository([
      sampleProduct({ id: 'a', isActive: true, name: 'Active' }),
      sampleProduct({ id: 'b', isActive: false, name: 'Hidden' }),
    ]);
    const uc = createProductUseCases({
      products,
      productIds: createFakeProductIdGenerator(),
    });
    const app = express();
    app.use(
      '/',
      createProductsRouter({
        products: uc,
        authMiddleware: noopAuth,
        adminMiddleware: noopAuth,
      }),
    );

    await withServer(app, async (base) => {
      const res = await fetch(`${base}/`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Array<{ id: string }>;
      assert.equal(body.length, 1);
      assert.equal(body[0].id, 'a');
    });
  });
});
