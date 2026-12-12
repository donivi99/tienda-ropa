export interface CreatorMessageInput {
  clientName: string;
  email: string;
  message: string;
  customRequest: boolean;
}

export interface CreatorMessageRepository {
  create(uid: string, data: CreatorMessageInput): Promise<{ id: string }>;
}
