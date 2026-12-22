import type {
  Account,
  AccountsSummaryResponse,
  AnalyticsResponse,
  AuthMeResponse,
  Card,
  DepotOrder,
  DepotResponse,
  MailboxMessage,
  SavedRecipient,
  StandingOrder,
  Transaction,
  TransferPayload,
  UserProfile,
} from "@shared/types";

const TOKEN_STORAGE_KEY = "dkb_demo_token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(res.status, data.error || `Fehler (${res.status})`);
  }
  return data;
}

export interface LoginChallengeResponse {
  status: "requires_2fa";
  challengeId: string;
  verificationCode: string;
  expiresAt: number;
  summary: string;
}

export interface LoginSuccessResponse {
  status: "authenticated";
  token: string;
  user: UserProfile;
}

export const api = {
  health: () => apiFetch<{ status: string; demoMode: boolean }>("/api/health"),

  login: (loginName: string, pin: string) =>
    apiFetch<LoginChallengeResponse | LoginSuccessResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ loginName, pin }),
    }),

  approve2fa: (challengeId: string, approve: boolean) =>
    apiFetch<
      | LoginSuccessResponse
      | { status: "completed"; transaction: Transaction; message: string }
      | { status: "rejected"; message: string }
    >("/api/auth/approve-2fa", {
      method: "POST",
      body: JSON.stringify({ challengeId, approve }),
    }),

  logout: async () => {
    await apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }).catch(() => {});
    setStoredToken(null);
  },

  me: () => apiFetch<AuthMeResponse>("/api/auth/me"),

  updateProfile: (payload: {
    fullName?: string;
    email?: string;
    phone?: string;
    preferences?: Partial<UserProfile["preferences"]>;
  }) =>
    apiFetch<{ user: UserProfile }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  accounts: () => apiFetch<AccountsSummaryResponse>("/api/accounts"),

  renameAccount: (id: string, name: string) =>
    apiFetch<{ account: Account }>(`/api/accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }),

  transactions: (params?: {
    accountId?: string;
    category?: string;
    direction?: string;
    q?: string;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.accountId) sp.set("accountId", params.accountId);
    if (params?.category) sp.set("category", params.category);
    if (params?.direction) sp.set("direction", params.direction);
    if (params?.q) sp.set("q", params.q);
    if (params?.limit) sp.set("limit", String(params.limit));
    const qs = sp.toString();
    return apiFetch<{ transactions: Transaction[]; total: number }>(
      `/api/transactions${qs ? `?${qs}` : ""}`
    );
  },

  recipients: () => apiFetch<{ recipients: SavedRecipient[] }>("/api/recipients"),

  transfer: (payload: TransferPayload) =>
    apiFetch<
      | { status: "completed"; transaction: Transaction; message: string }
      | LoginChallengeResponse
    >("/api/transfers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  standingOrders: () => apiFetch<{ standingOrders: StandingOrder[] }>("/api/standing-orders"),

  createStandingOrder: (payload: {
    accountId: string;
    recipient: string;
    iban: string;
    amount: number;
    purpose: string;
    interval: StandingOrder["interval"];
    executionDay: number;
  }) =>
    apiFetch<{ standingOrder: StandingOrder }>("/api/standing-orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateStandingOrder: (id: string, payload: Partial<StandingOrder>) =>
    apiFetch<{ standingOrder: StandingOrder }>(`/api/standing-orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteStandingOrder: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/standing-orders/${id}`, { method: "DELETE" }),

  cards: () => apiFetch<{ cards: Card[] }>("/api/cards"),

  updateCard: (
    id: string,
    payload: {
      status?: "active" | "frozen";
      onlinePayments?: boolean;
      foreignPayments?: boolean;
      contactless?: boolean;
      applePay?: boolean;
      googlePay?: boolean;
      dailyLimit?: number;
      monthlyLimit?: number;
      resetPin?: boolean;
    }
  ) =>
    apiFetch<{ card: Card }>(`/api/cards/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  depot: () => apiFetch<DepotResponse>("/api/depot"),

  placeDepotOrder: (payload: {
    holdingId: string;
    side: "buy" | "sell";
    quantity: number;
    accountId: string;
  }) =>
    apiFetch<{ order: DepotOrder }>("/api/depot/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  messages: () =>
    apiFetch<{ messages: MailboxMessage[]; unreadCount: number }>("/api/messages"),

  updateMessage: (id: string, payload: { read?: boolean; archived?: boolean }) =>
    apiFetch<{ message: MailboxMessage; unreadCount: number }>(`/api/messages/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  analytics: () => apiFetch<AnalyticsResponse>("/api/analytics"),

  resetDemo: async () => {
    const res = await apiFetch<{ ok: boolean; token: string; message: string }>("/api/demo/reset", {
      method: "POST",
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },
};
