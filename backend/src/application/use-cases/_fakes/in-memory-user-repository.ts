import type { UserProfile } from '../../../domain/user/user.js';
import type { UserRepository } from '../../ports/user-repository.js';

export class InMemoryUserRepository implements UserRepository {
  private users = new Map<string, UserProfile & { createdAt: string; updatedAt: string }>();

  seed(profile: UserProfile & { createdAt?: string; updatedAt?: string }): void {
    const now = new Date().toISOString();
    this.users.set(profile.uid, {
      ...profile,
      createdAt: profile.createdAt ?? now,
      updatedAt: profile.updatedAt ?? now,
    });
  }

  async findById(uid: string): Promise<UserProfile | null> {
    return this.users.get(uid) ?? null;
  }

  async create(
    profile: UserProfile & { createdAt: string; updatedAt: string },
  ): Promise<UserProfile> {
    this.users.set(profile.uid, { ...profile });
    return { ...profile };
  }

  async update(uid: string, data: Record<string, unknown>): Promise<UserProfile | null> {
    const existing = this.users.get(uid);
    if (!existing) return null;
    const updated = { ...existing, ...data } as UserProfile & {
      createdAt: string;
      updatedAt: string;
    };
    this.users.set(uid, updated);
    return updated;
  }

  async findAll(): Promise<UserProfile[]> {
    return [...this.users.values()];
  }

  async findPage(options?: { limit?: number; cursor?: string }) {
    const all = [...this.users.values()].sort((a, b) =>
      (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
    );
    const limit = options?.limit ?? 50;
    let start = 0;
    if (options?.cursor) {
      const idx = all.findIndex((u) => u.uid === options.cursor);
      start = idx >= 0 ? idx + 1 : 0;
    }
    const page = all.slice(start, start + limit);
    const nextCursor =
      page.length === limit && start + limit < all.length ? page[page.length - 1]?.uid ?? null : null;
    return { users: page, nextCursor };
  }
}