import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCreateCreatorMessage } from '../../../application/use-cases/contact/create-creator-message.js';
import { createFakeCreatorMessageRepository } from '../../../application/use-cases/_fakes/fake-creator-message-repository.js';

describe('create creator message use case', () => {
  it('persists a contact message', async () => {
    const repo = createFakeCreatorMessageRepository();
    const create = createCreateCreatorMessage(repo);
    const result = await create('uid-1', {
      clientName: 'Ana',
      email: 'ana@test.com',
      message: 'Quiero un diseño a medida',
      customRequest: true,
    });
    assert.equal(result.id, 'msg_1');
    assert.equal(repo.messages[0].customRequest, true);
  });
});
