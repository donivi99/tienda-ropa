import type {
  CreatorMessageInput,
  CreatorMessageRepository,
} from '../../ports/creator-message-repository.js';

export interface StoredCreatorMessage extends CreatorMessageInput {
  id: string;
  uid: string;
}

export class FakeCreatorMessageRepository implements CreatorMessageRepository {
  readonly messages: StoredCreatorMessage[] = [];
  private seq = 0;

  async create(uid: string, data: CreatorMessageInput): Promise<{ id: string }> {
    this.seq += 1;
    const id = `msg-${this.seq}`;
    this.messages.push({ id, uid, ...data });
    return { id };
  }
}