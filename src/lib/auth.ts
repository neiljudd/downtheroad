import type { FamilySettings, PlanType } from "./settings";

export type AccountStatus = "trial" | "active" | "cancelled" | "expired";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  organisation: string;
  plan: PlanType;
  status: AccountStatus;
  trialEndsAt: string;
  daysLeft: number;
  hasAccess: boolean;
  isAdmin: boolean;
  paypalConfigured: boolean;
}

export interface AdminUserRow extends AuthUser {
  notes: string;
  paypalSubscriptionId: string | null;
  createdAt: string;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const data = await apiJson<{ user: AuthUser | null }>("/api/auth/me");
  return data.user;
}

export async function signupAccount(input: {
  name: string;
  email: string;
  password: string;
  organisation?: string;
  plan: PlanType;
  message?: string;
}): Promise<AuthUser> {
  const data = await apiJson<{ user: AuthUser }>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.user;
}

export async function loginAccount(email: string, password: string): Promise<AuthUser> {
  const data = await apiJson<{ user: AuthUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return data.user;
}

export async function logoutAccount(): Promise<void> {
  await apiJson<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
}

export async function fetchRemoteSettings(): Promise<FamilySettings | null> {
  const data = await apiJson<{ settings: FamilySettings | null }>("/api/settings");
  return data.settings;
}

export async function saveRemoteSettings(settings: FamilySettings): Promise<void> {
  await apiJson<{ ok: boolean }>("/api/settings", {
    method: "PUT",
    body: JSON.stringify({ settings }),
  });
}

export async function startPayPalCheckout(plan: PlanType): Promise<{
  subscriptionId: string;
  approveUrl: string;
}> {
  return apiJson("/api/paypal/create-subscription", {
    method: "POST",
    body: JSON.stringify({ plan }),
  });
}

export async function confirmPayPalSubscription(subscriptionId: string): Promise<AuthUser> {
  const data = await apiJson<{ user: AuthUser }>("/api/paypal/confirm", {
    method: "POST",
    body: JSON.stringify({ subscriptionId }),
  });
  return data.user;
}

export async function fetchAdminUsers(): Promise<AdminUserRow[]> {
  const data = await apiJson<{ users: AdminUserRow[] }>("/api/admin/users");
  return data.users;
}

export async function updateAdminUser(
  id: string,
  action: "activate" | "extend_trial" | "cancel",
  days?: number
): Promise<AuthUser | null> {
  const data = await apiJson<{ user: AuthUser | null }>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    {
      method: "POST",
      body: JSON.stringify({ action, days }),
    }
  );
  return data.user;
}
