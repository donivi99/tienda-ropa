import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Response } from 'express';
import { createAuthMiddleware } from '../../../adapters/http/middleware/auth.js';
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
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

describe('adapters auth middleware', () => {
  it('rejects missing bearer token', async () => {
    const mw = createAuthMiddleware(createFakeAuthClaimsGateway());
    const req = { headers: {} } as AuthRequest;
    const res = mockRes();
    let nextCalled = false;
    await mw(req, res, () => {
      nextCalled = true;
    });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it('attaches user from verified token', async () => {
    const tokens = new Map([
      ['good', { uid: 'u1', email: 'u1@test.com', role: 'user' as string | undefined }],
    ]);
    const mw = createAuthMiddleware(createFakeAuthClaimsGateway({ tokens }));
    const req = { headers: { authorization: 'Bearer good' } } as AuthRequest;
    const res = mockRes();
    let nextCalled = false;
    await mw(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.user?.uid, 'u1');
  });

  it('admin middleware allows JWT admin role', async () => {
    const mw = createAdminMiddleware({
      users: createInMemoryUserRepository(),
      auth: createFakeAuthClaimsGateway(),
    });
    const req = { user: { uid: 'a1', email: 'a@test.com', role: 'admin' } } as AuthRequest;
    const res = mockRes();
    let nextCalled = false;
    await mw(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
  });

  it('admin middleware denies non-admin users', async () => {
    const mw = createAdminMiddleware({
      users: createInMemoryUserRepository([
        { uid: 'u1', email: 'u@test.com', nombre: 'U', role: 'user' },
      ]),
      auth: createFakeAuthClaimsGateway(),
    });
    const req = { user: { uid: 'u1', email: 'u@test.com', role: 'user' } } as AuthRequest;
    const res = mockRes();
    await mw(req, res, () => undefined);
    assert.equal(res.statusCode, 403);
  });
});
