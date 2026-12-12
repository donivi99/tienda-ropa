import type { UserProfile } from '../../domain/user/user.js';
import type { UserRepository } from '../../application/ports/user-repository.js';
import { getAdminDb } from './firebase.js';

export function createFirestoreUserRepository(): UserRepository {
  return {
    async findById(uid: string): Promise<UserProfile | null> {
      const db = getAdminDb();
      const doc = await db.collection('users').doc(uid).get();
      if (!doc.exists) return null;
      return doc.data() as UserProfile;
    },

    async create(
      profile: UserProfile & { createdAt: string; updatedAt: string },
    ): Promise<UserProfile> {
      const db = getAdminDb();
      await db.collection('users').doc(profile.uid).create(profile);
      return profile;
    },

    async update(uid: string, data: Record<string, unknown>): Promise<UserProfile | null> {
      const db = getAdminDb();
      await db.collection('users').doc(uid).update(data);
      return this.findById(uid);
    },

    async findAll(): Promise<UserProfile[]> {
      const db = getAdminDb();
      const snapshot = await db.collection('users').get();
      return snapshot.docs.map((doc) => doc.data() as UserProfile);
    },

    async findPage(options?: { limit?: number; cursor?: string }) {
      const db = getAdminDb();
      const limit = options?.limit ?? 50;
      let query: FirebaseFirestore.Query = db.collection('users').orderBy('createdAt', 'desc').limit(limit);
      if (options?.cursor) {
        const cursorDoc = await db.collection('users').doc(options.cursor).get();
        if (cursorDoc.exists) {
          query = db
            .collection('users')
            .orderBy('createdAt', 'desc')
            .startAfter(cursorDoc)
            .limit(limit);
        }
      }
      const snapshot = await query.get();
      const users = snapshot.docs.map((doc) => doc.data() as UserProfile);
      const nextCursor =
        snapshot.docs.length === limit ? snapshot.docs[snapshot.docs.length - 1].id : null;
      return { users, nextCursor };
    },
  };
}
