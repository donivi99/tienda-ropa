import type { UserProfile } from '../../domain/user/user.js';

export interface UserRepository {
  findById(uid: string): Promise<UserProfile | null>;
  create(profile: UserProfile & { createdAt: string; updatedAt: string }): Promise<UserProfile>;
  update(uid: string, data: Record<string, unknown>): Promise<UserProfile | null>;
  findAll(): Promise<UserProfile[]>;
  findPage(options?: { limit?: number; cursor?: string }): Promise<{
    users: UserProfile[];
    nextCursor: string | null;
  }>;
}
