import { getAppRoot } from '../app-root.js';
import type { CreatorMessageInput } from '../application/ports/creator-message-repository.js';

export type { CreatorMessageInput };

export async function createCreatorMessage(uid: string, data: CreatorMessageInput) {
  return getAppRoot().useCases.createCreatorMessage(uid, data);
}
