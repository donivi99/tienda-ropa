import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCreateCreatorMessage } from './create-creator-message.js';
import { FakeCreatorMessageRepository } from '../_fakes/fake-creator-message-repository.js';

describe('createCreatorMessage', () => {
  it('persists message via repository', async () => {
    const repo = new FakeCreatorMessageRepository();
    const createCreatorMessage = createCreateCreatorMessage(repo);

    const result = await createCreatorMessage('user-1', {
      clientName: 'Ana',
      email: 'ana@test.com',
      message: 'Hola',
      customRequest: true,
    });

    assert.equal(result.id, 'msg-1');
    assert.equal(repo.messages.length, 1);
    assert.deepEqual(repo.messages[0], {
      id: 'msg-1',
      uid: 'user-1',
      clientName: 'Ana',
      email: 'ana@test.com',
      message: 'Hola',
      customRequest: true,
    });
  });
});