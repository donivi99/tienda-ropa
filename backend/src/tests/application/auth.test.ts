import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PROTECTED_ADMIN_EMAIL } from '../../domain/user/admin-policy.js';
import { createAuthUseCases } from '../../application/use-cases/auth/auth-use-cases.js';
import { createFakeAuthClaimsGateway } from '../../application/use-cases/_fakes/fake-auth-claims-gateway.js';
import { createInMemoryCacheStore } from '../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../application/use-cases/_fakes/in-memory-order-repository.js';
import { createInMemoryUserRepository } from '../../application/use-cases/_fakes/in-memory-user-repository.js';

function buildAuth() {
  const users = createInMemoryUserRepository();
  const auth = createFakeAuthClaimsGateway();
  const uc = createAuthUseCases({
    users,
    orders: createInMemoryOrderRepository(),
    auth,
    cache: createInMemoryCacheStore(),
  });
  return { uc, auth };
}

describe('Application · auth use cases', () => {
  // Rule: first login of the protected admin email becomes role=admin.
  it('assigns admin role when ensuring the protected admin profile', async () => {
    const { uc, auth } = buildAuth();
    const profile = await uc.ensureUserProfile('admin-uid', PROTECTED_ADMIN_EMAIL);
    assert.equal(profile.role, 'admin');
    assert.equal(auth.claims.get('admin-uid'), 'admin');
  });

  // Rule: everyone else starts as user; setUserRole updates profile + claims.
  it('assigns user role by default and can elevate via setUserRole', async () => {
    const { uc, auth } = buildAuth();
    const profile = await uc.ensureUserProfile('u1', 'buyer@test.com');
    assert.equal(profile.role, 'user');

    await uc.setUserRole('u1', 'admin');
    assert.equal((await uc.getUserProfile('u1'))?.role, 'admin');
    assert.equal(auth.claims.get('u1'), 'admin');
  });
});
