import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCreateCreatorMessage } from '../../application/use-cases/contact/create-creator-message.js';
import { createFakeCreatorMessageRepository } from '../../application/use-cases/_fakes/fake-creator-message-repository.js';

describe('Application · contact use case', () => {
  // Flow: authenticated contact form persists a creator message.
  it('persists a contact message for the creator inbox', async () => {
    const messages = createFakeCreatorMessageRepository();
    const create = createCreateCreatorMessage(messages);

    const saved = await create('u1', {
      clientName: 'Ana',
      email: 'u1@test.com',
      message: 'Hola, ¿tenéis la talla L?',
      customRequest: false,
    });

    assert.ok(saved.id);
    assert.equal(messages.messages.length, 1);
  });
});
