export interface UserProfile {
  uid: string;
  email: string;
  nombre: string;
  role: string;
  phone?: string;
  address?: Record<string, string>;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserOrderStats {
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  pendingOrders: number;
}

export interface AuthUser {
  uid: string;
  email: string | null;
  role?: string;
}
