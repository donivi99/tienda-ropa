import type {
  CreatorMessageInput,
  CreatorMessageRepository,
} from '../../ports/creator-message-repository.js';

export function createCreateCreatorMessage(messages: CreatorMessageRepository) {
  return async function createCreatorMessage(uid: string, data: CreatorMessageInput) {
    return messages.create(uid, data);
  };
}
