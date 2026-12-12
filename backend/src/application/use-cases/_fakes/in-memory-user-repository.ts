import type { UserProfile } from '../../../domain/user/user.js';
import type { UserRepository } from '../../ports/user-repository.js';

export function createInMemoryUserRepository(
  seed: UserProfile[] = [],
): UserRepository {
  const users = new Map<string, UserProfile>(seed.map((u) => [u.uid, { ...u }]));

  return {
    async findById(uid) {
      return users.get(uid) ?? null;
    },
    async create(profile) {
      users.set(profile.uid, profile);
      return profile;
    },
    async update(uid, data) {
      const existing = users.get(uid);
      if (!existing) return null;
      const next = { ...existing, ...data } as UserProfile;
      users.set(uid, next);
      return next;
    },
    async findAll() {
      return [...users.values()];
    },
    async findPage(options) {
      const all = [...users.values()];
      const limit = options?.limit ?? 50;
      const start = options?.cursor
        ? all.findIndex((u) => u.uid === options.cursor) + 1
        : 0;
      const page = all.slice(Math.max(0, start), Math.max(0, start) + limit);
      return {
        users: page,
        nextCursor: page.length === limit ? page[page.length - 1]?.uid ?? null : null,
      };
    },
  };
}
