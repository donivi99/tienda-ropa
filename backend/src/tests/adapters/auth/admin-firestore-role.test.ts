import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Response } from 'express';
import { createAdminMiddleware } from '../../../adapters/http/middleware/admin.js';
import { createFakeAuthClaimsGateway } from '../../../application/use-cases/_fakes/fake-auth-claims-gateway.js';
import { createInMemoryUserRepository } from '../../../application/use-cases/_fakes/in-memory-user-repository.js';
import type { AuthRequest } from '../../../adapters/http/types.js';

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

describe('adapters admin middleware firestore role sync', () => {
  it('promotes JWT role when Firestore profile is admin', async () => {
    const users = createInMemoryUserRepository([
      {
        uid: 'u1',
        email: 'a@test.com',
        nombre: 'Admin',
        role: 'admin',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    const auth = createFakeAuthClaimsGateway();
    const middleware = createAdminMiddleware({ users, auth });
    const req = { user: { uid: 'u1', email: 'a@test.com', role: 'user' } } as AuthRequest;
    const res = mockRes();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user?.role, 'admin');
    assert.equal(auth.claims.get('u1'), 'admin');
  });

  it('rejects unauthenticated requests', async () => {
    const middleware = createAdminMiddleware({
      users: createInMemoryUserRepository(),
      auth: createFakeAuthClaimsGateway(),
    });
    const res = mockRes();
    let nextCalled = false;
    await middleware({} as AuthRequest, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
  });
});
