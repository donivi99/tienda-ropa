import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAuthUseCases } from '../../../application/use-cases/auth/auth-use-cases.js';
import { createFakeAuthClaimsGateway } from '../../../application/use-cases/_fakes/fake-auth-claims-gateway.js';
import { createInMemoryCacheStore } from '../../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../../application/use-cases/_fakes/in-memory-order-repository.js';
import { createInMemoryUserRepository } from '../../../application/use-cases/_fakes/in-memory-user-repository.js';

describe('auth use cases extra rules', () => {
  it('registerUser creates profile and checkEmailExists uses auth directory', async () => {
    const users = createInMemoryUserRepository();
    const auth = createFakeAuthClaimsGateway({
      emails: new Map([['new@test.com', { uid: 'u2', email: 'new@test.com' }]]),
    });
    const uc = createAuthUseCases({
      users,
      orders: createInMemoryOrderRepository(),
      auth,
      cache: createInMemoryCacheStore(),
    });

    await uc.registerUser('u2', 'new@test.com', 'Nueva');
    assert.equal((await uc.getUserProfile('u2'))?.email, 'new@test.com');
    assert.equal((await uc.checkEmailExists('new@test.com'))?.uid, 'u2');
    assert.equal(await uc.checkEmailExists('missing@test.com'), null);
  });

  it('updateUserProfile updates nombre', async () => {
    const users = createInMemoryUserRepository();
    const uc = createAuthUseCases({
      users,
      orders: createInMemoryOrderRepository(),
      auth: createFakeAuthClaimsGateway(),
      cache: createInMemoryCacheStore(),
    });
    await uc.registerUser('u3', 'u3@test.com', 'Old');
    const updated = await uc.updateUserProfile('u3', { nombre: 'New Name' });
    assert.equal(updated?.nombre, 'New Name');
  });
});
