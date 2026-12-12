import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PROTECTED_ADMIN_EMAIL } from '../../../domain/user/admin-policy.js';
import { createAuthUseCases } from './auth-use-cases.js';
import { InMemoryUserRepository } from '../_fakes/in-memory-user-repository.js';
import { InMemoryOrderRepository } from '../_fakes/in-memory-order-repository.js';
import { InMemoryProductRepository } from '../_fakes/in-memory-product-repository.js';
import { InMemoryCacheStore } from '../_fakes/in-memory-cache-store.js';
import { FakeAuthClaimsGateway } from '../_fakes/fake-auth-claims-gateway.js';

function buildAuthUseCases(adminSeedEmail?: string) {
  const products = new InMemoryProductRepository();
  const users = new InMemoryUserRepository();
  const orders = new InMemoryOrderRepository(products);
  const auth = new FakeAuthClaimsGateway();
  const cache = new InMemoryCacheStore();
  const uc = createAuthUseCases({
    users,
    orders,
    auth,
    cache,
    adminSeedEmail: adminSeedEmail ?? null,
  });
  return { uc, users, auth };
}

describe('auth use cases', () => {
  it('ensureUserProfile grants admin role for protected admin email', async () => {
    const { uc, users, auth } = buildAuthUseCases();

    const profile = await uc.ensureUserProfile('admin-uid', PROTECTED_ADMIN_EMAIL);

    assert.ok(profile);
    assert.equal(profile?.role, 'admin');
    assert.equal(auth.roleClaims.get('admin-uid'), 'admin');
    const stored = await users.findById('admin-uid');
    assert.equal(stored?.role, 'admin');
  });

  it('ensureUserProfile uses env admin seed email when configured', async () => {
    const seedEmail = 'boss@example.com';
    const { uc } = buildAuthUseCases(seedEmail);

    const profile = await uc.ensureUserProfile('boss-uid', seedEmail);
    assert.equal(profile?.role, 'admin');
  });

  it('registerUser creates user and sets role claim', async () => {
    const { uc, auth } = buildAuthUseCases();

    const user = await uc.registerUser('u1', 'buyer@test.com', 'Buyer', 'user');

    assert.deepEqual(user, {
      uid: 'u1',
      email: 'buyer@test.com',
      nombre: 'Buyer',
      role: 'user',
    });
    assert.equal(auth.roleClaims.get('u1'), 'user');
  });

  it('registerUser is idempotent when profile exists', async () => {
    const { uc, users } = buildAuthUseCases();
    users.seed({
      uid: 'u1',
      email: 'buyer@test.com',
      nombre: 'Existing',
      role: 'user',
    });

    const user = await uc.registerUser('u1', 'buyer@test.com', 'New Name', 'admin');
    assert.equal(user.nombre, 'Existing');
    assert.equal(user.role, 'user');
  });

  it('setUserRole updates profile and Firebase claim', async () => {
    const { uc, users, auth } = buildAuthUseCases();
    users.seed({ uid: 'u1', email: 'a@b.com', nombre: 'A', role: 'user' });

    await uc.setUserRole('u1', 'admin');

    assert.equal((await users.findById('u1'))?.role, 'admin');
    assert.equal(auth.roleClaims.get('u1'), 'admin');
  });

  it('protected admin helpers reflect env and default email', () => {
    const { uc } = buildAuthUseCases('ops@shop.com');

    assert.equal(uc.getProtectedAdminEmail(), 'ops@shop.com');
    assert.equal(uc.isProtectedAdminEmail(PROTECTED_ADMIN_EMAIL), true);
    assert.equal(uc.isProtectedAdminEmail('ops@shop.com'), true);
    assert.equal(uc.isProtectedAdminEmail('other@test.com'), false);
  });
});