import {
  getProtectedAdminEmail,
  isProtectedAdminEmail,
} from '../../../domain/user/admin-policy.js';
import type { UserOrderStats } from '../../../domain/user/user.js';
import type { AuthClaimsGateway } from '../../ports/auth-claims-gateway.js';
import type { CacheStore } from '../../ports/cache-store.js';
import type { OrderRepository } from '../../ports/order-repository.js';
import type { UserRepository } from '../../ports/user-repository.js';

const ORDERS_CACHE_TTL_MS = 60_000;

type RawOrder = {
  userId?: string;
  total?: number;
  status?: string;
  createdAt?: string;
  id?: string;
};

export type AuthUseCasesDeps = {
  users: UserRepository;
  orders: OrderRepository;
  auth: AuthClaimsGateway;
  cache: CacheStore;
  adminSeedEmail?: string | null;
};

function computeUserOrderStats(orders: RawOrder[]): UserOrderStats {
  let orderCount = 0;
  let totalSpent = 0;
  let lastOrderAt: string | null = null;
  let pendingOrders = 0;

  for (const order of orders) {
    const isCancelled = order.status === 'cancelado';

    if (!isCancelled) {
      orderCount += 1;
      totalSpent += order.total ?? 0;
      if (order.createdAt) {
        if (!lastOrderAt || order.createdAt > lastOrderAt) {
          lastOrderAt = order.createdAt;
        }
      }
    }

    if (order.status === 'pagado' || order.status === 'enviado') {
      pendingOrders += 1;
    }
  }

  return { orderCount, totalSpent, lastOrderAt, pendingOrders };
}

function sortOrdersByCreatedAtDesc(orders: RawOrder[]) {
  return [...orders].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });
}

export function createAuthUseCases(deps: AuthUseCasesDeps) {
  const envAdmin = deps.adminSeedEmail ?? process.env.ADMIN_SEED_EMAIL;

  async function getOrdersByUserMap(): Promise<Map<string, RawOrder[]>> {
    const cached = deps.cache.get<Map<string, RawOrder[]>>('admin:orders-by-user');
    if (cached) return cached;

    const all = await deps.orders.listAllRaw();
    const ordersByUser = new Map<string, RawOrder[]>();
    for (const order of all) {
      const uid = order.userId;
      if (!uid) continue;
      const list = ordersByUser.get(uid) ?? [];
      list.push(order);
      ordersByUser.set(uid, list);
    }
    deps.cache.set('admin:orders-by-user', ordersByUser, ORDERS_CACHE_TTL_MS);
    return ordersByUser;
  }

  return {
    async ensureUserProfile(uid: string, email: string) {
      const existing = await deps.users.findById(uid);
      if (existing) return existing;

      const defaultRole = isProtectedAdminEmail(email, envAdmin) ? 'admin' : 'user';
      const now = new Date().toISOString();
      await deps.users.create({
        uid,
        email,
        nombre: email.split('@')[0],
        role: defaultRole,
        createdAt: now,
        updatedAt: now,
      });
      await deps.auth.setRoleClaim(uid, defaultRole);
      return deps.users.findById(uid);
    },

    async registerUser(uid: string, email: string, nombre: string, role = 'user') {
      const existing = await deps.users.findById(uid);
      if (existing) {
        return {
          uid: existing.uid,
          email: existing.email,
          nombre: existing.nombre,
          role: existing.role,
        };
      }

      const now = new Date().toISOString();
      await deps.users.create({
        uid,
        email,
        nombre,
        role,
        createdAt: now,
        updatedAt: now,
      });
      await deps.auth.setRoleClaim(uid, role);
      return { uid, email, nombre, role };
    },

    getUserProfile(uid: string) {
      return deps.users.findById(uid);
    },

    async updateUserProfile(
      uid: string,
      data: { nombre?: string; phone?: string; address?: Record<string, string> },
    ) {
      const update: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (data.nombre !== undefined) update.nombre = data.nombre.trim();
      if (data.phone !== undefined) update.phone = data.phone.trim();
      if (data.address !== undefined) update.address = data.address;
      return deps.users.update(uid, update);
    },

    getAllUsers() {
      return deps.users.findAll();
    },

    async getAdminUsersWithStats(options?: { limit?: number; cursor?: string }) {
      const ordersByUser = await getOrdersByUserMap();

      if (!options?.limit && !options?.cursor) {
        const allUsers = await deps.users.findAll();
        const users = allUsers.map((user) => {
          const uid = user.uid;
          const userOrders = ordersByUser.get(uid) ?? [];
          return { ...user, uid, stats: computeUserOrderStats(userOrders) };
        });
        users.sort((a, b) => {
          const ta = new Date(a.createdAt || 0).getTime();
          const tb = new Date(b.createdAt || 0).getTime();
          return tb - ta;
        });
        return { users, nextCursor: null, hasMore: false };
      }

      const page = await deps.users.findPage({
        limit: Math.min(Math.max(options?.limit ?? 50, 1), 100),
        cursor: options?.cursor,
      });
      const users = page.users.map((user) => {
        const uid = user.uid;
        const userOrders = ordersByUser.get(uid) ?? [];
        return { ...user, uid, stats: computeUserOrderStats(userOrders) };
      });
      return {
        users,
        nextCursor: page.nextCursor,
        hasMore: Boolean(page.nextCursor),
      };
    },

    async getAdminUserDetail(uid: string) {
      const user = await deps.users.findById(uid);
      if (!user) return null;

      const allOrders = await deps.orders.findByUserId(uid);
      const sorted = sortOrdersByCreatedAtDesc(allOrders);
      const recentOrders = sorted.slice(0, 5).map((order) => ({
        id: order.id,
        total: order.total ?? 0,
        status: order.status ?? '',
        createdAt: order.createdAt ?? '',
      }));

      return {
        ...user,
        uid: user.uid || uid,
        stats: computeUserOrderStats(allOrders),
        recentOrders,
      };
    },

    async setUserRole(uid: string, role: string) {
      await deps.users.update(uid, { role, updatedAt: new Date().toISOString() });
      await deps.auth.setRoleClaim(uid, role);
    },

    isProtectedAdminEmail(email: string | undefined | null) {
      return isProtectedAdminEmail(email, envAdmin);
    },

    getProtectedAdminEmail() {
      return getProtectedAdminEmail(envAdmin);
    },

    checkEmailExists(email: string) {
      return deps.auth.getUserByEmail(email);
    },
  };
}

export type AuthUseCases = ReturnType<typeof createAuthUseCases>;
