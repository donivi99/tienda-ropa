import type {
  CreatorMessageInput,
  CreatorMessageRepository,
} from '../../ports/creator-message-repository.js';

export function createFakeCreatorMessageRepository(): CreatorMessageRepository & {
  messages: Array<{ id: string; uid: string } & CreatorMessageInput>;
} {
  const messages: Array<{ id: string; uid: string } & CreatorMessageInput> = [];
  return {
    messages,
    async create(uid, data) {
      const id = `msg_${messages.length + 1}`;
      messages.push({ id, uid, ...data });
      return { id };
    },
  };
}
