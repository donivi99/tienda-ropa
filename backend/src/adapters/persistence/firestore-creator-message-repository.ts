import type {
  CreatorMessageInput,
  CreatorMessageRepository,
} from '../../application/ports/creator-message-repository.js';
import { getAdminDb } from './firebase.js';

export function createFirestoreCreatorMessageRepository(): CreatorMessageRepository {
  return {
    async create(uid: string, data: CreatorMessageInput): Promise<{ id: string }> {
      const db = getAdminDb();
      const ref = db.collection('creator_messages').doc();
      await ref.set({
        uid,
        clientName: data.clientName.trim(),
        email: data.email.trim(),
        message: data.message.trim(),
        customRequest: Boolean(data.customRequest),
        createdAt: new Date().toISOString(),
      });
      return { id: ref.id };
    },
  };
}
