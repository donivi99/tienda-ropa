import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { createAuthMiddleware } from '../../adapters/http/middleware/auth.js';
import { createAdminMiddleware } from '../../adapters/http/middleware/admin.js';
import {
  validate,
  validateProduct,
  validateOrder,
} from '../../adapters/http/middleware/validate.js';
import {
  validatePayPalCreateOrder,
  validatePayPalWebhookHeaders,
} from '../../adapters/http/middleware/validatePayment.js';
import { createFakeAuthClaimsGateway } from '../../application/use-cases/_fakes/fake-auth-claims-gateway.js';
import { createInMemoryUserRepository } from '../../application/use-cases/_fakes/in-memory-user-repository.js';
import type { AuthRequest } from '../../adapters/http/types.js';

function mockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  } as Response & { statusCode: number; body: unknown };
  return res;
}

describe('Adapters · HTTP validation and auth gates', () => {
  // --- Request validation (input boundary) ---
  it('rejects invalid products and incomplete orders at the HTTP boundary', () => {
    assert.equal(
      validateProduct({
        price: 10,
        category: 'x',
        genero: 'mujer',
        tipo: 'corto',
        images: ['https://a.com/x.jpg'],
        sizes: ['M'],
        colors: ['negro'],
        stock: { M: 1 },
      }),
      'Nombre requerido',
    );
    assert.equal(validateOrder({ deliveryMethod: 'domicilio' }), 'Al menos un producto requerido');
  });

  it('validate() middleware returns 400 instead of calling next on schema errors', () => {
    const middleware = validate(() => 'campo inválido');
    const res = mockRes();
    let nextCalled = false;
    middleware({ body: {} } as Request, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 400);
  });

  it('requires PayPal orderId body and webhook transmission headers', () => {
    const res = mockRes();
    validatePayPalCreateOrder({ body: {} } as Request, res, () => undefined);
    assert.equal(res.statusCode, 400);

    const ok = mockRes();
    let next = false;
    validatePayPalWebhookHeaders(
      {
        headers: {
          'paypal-transmission-id': 'tx',
          'paypal-transmission-time': 't',
          'paypal-cert-url': 'https://api.sandbox.paypal.com/c',
          'paypal-auth-algo': 'SHA256withRSA',
          'paypal-transmission-sig': 'sig',
        },
      } as unknown as Request,
      ok,
      () => {
        next = true;
      },
    );
    assert.equal(next, true);
  });

  // --- Auth / admin ---
  it('rejects missing bearer tokens and non-admin users', async () => {
    const authGw = createFakeAuthClaimsGateway({
      tokens: new Map([['tok', { uid: 'u1', email: 'u@test.com', role: 'user' }]]),
    });
    const authMw = createAuthMiddleware(authGw);
    const res = mockRes();
    let next = false;
    await authMw({ headers: {} } as AuthRequest, res, () => {
      next = true;
    });
    assert.equal(next, false);
    assert.equal(res.statusCode, 401);

    const adminMw = createAdminMiddleware({
      users: createInMemoryUserRepository(),
      auth: authGw,
    });
    const denied = mockRes();
    await adminMw(
      { user: { uid: 'u1', email: 'u@test.com', role: 'user' } } as AuthRequest,
      denied,
      () => undefined,
    );
    assert.equal(denied.statusCode, 403);
  });
});
