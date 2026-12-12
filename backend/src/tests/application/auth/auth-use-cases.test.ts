import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PROTECTED_ADMIN_EMAIL } from '../../../domain/user/admin-policy.js';
import { createAuthUseCases } from '../../../application/use-cases/auth/auth-use-cases.js';
import { createFakeAuthClaimsGateway } from '../../../application/use-cases/_fakes/fake-auth-claims-gateway.js';
import { createInMemoryCacheStore } from '../../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../../application/use-cases/_fakes/in-memory-order-repository.js';
import { createInMemoryUserRepository } from '../../../application/use-cases/_fakes/in-memory-user-repository.js';

describe('auth use cases', () => {
  it('ensureUserProfile assigns admin role for protected email', async () => {
    const authGateway = createFakeAuthClaimsGateway();
    const uc = createAuthUseCases({
      users: createInMemoryUserRepository(),
      orders: createInMemoryOrderRepository(),
      auth: authGateway,
      cache: createInMemoryCacheStore(),
    });

    const profile = await uc.ensureUserProfile('uid-admin', PROTECTED_ADMIN_EMAIL);
    assert.equal(profile?.role, 'admin');
    assert.equal(authGateway.claims.get('uid-admin'), 'admin');
  });

  it('ensureUserProfile assigns user role for normal email', async () => {
    const authGateway = createFakeAuthClaimsGateway();
    const uc = createAuthUseCases({
      users: createInMemoryUserRepository(),
      orders: createInMemoryOrderRepository(),
      auth: authGateway,
      cache: createInMemoryCacheStore(),
    });
    const profile = await uc.ensureUserProfile('uid-1', 'cliente@test.com');
    assert.equal(profile?.role, 'user');
  });

  it('setUserRole updates profile and claims', async () => {
    const authGateway = createFakeAuthClaimsGateway();
    const users = createInMemoryUserRepository([
      {
        uid: 'u2',
        email: 'u2@test.com',
        nombre: 'U2',
        role: 'user',
      },
    ]);
    const uc = createAuthUseCases({
      users,
      orders: createInMemoryOrderRepository(),
      auth: authGateway,
      cache: createInMemoryCacheStore(),
    });
    await uc.setUserRole('u2', 'admin');
    assert.equal((await users.findById('u2'))?.role, 'admin');
    assert.equal(authGateway.claims.get('u2'), 'admin');
  });
});
