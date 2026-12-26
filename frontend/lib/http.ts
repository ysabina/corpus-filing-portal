// One request path for the whole app: same-origin cookies, the CSRF header, and a single
// silent refresh when the 15-minute access token runs out.
export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export const SIGNED_OUT = "corpus:signedout";
let refreshing: Promise<boolean> | null = null;

const raw = (path: string, init?: RequestInit) =>
  fetch(`/api${path}`, { ...init, credentials: "same-origin", headers: { "Content-Type": "application/json", "X-Corpus": "1" } });

function refreshOnce(): Promise<boolean> {
  refreshing ??= raw("/v1/auth/refresh", { method: "POST" }).then((r) => r.ok).catch(() => false).finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  return refreshing;
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res = await raw(path, init);
  if (res.status === 401 && !path.startsWith("/v1/auth/")) {
    if (await refreshOnce()) res = await raw(path, init);
    if (res.status === 401) window.dispatchEvent(new Event(SIGNED_OUT));
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error?.code ?? "network", body?.error?.message ?? `HTTP ${res.status}`);
  return body as T;
}

export type User = { id: number; email: string; role: "learner" | "admin" };
export const authApi = {
  me: () => request<{ user: User }>("/v1/auth/me"),
  login: (email: string, password: string) => request<{ user: User }>("/v1/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (email: string, password: string, code: string) => request<{ user: User }>("/v1/auth/register", { method: "POST", body: JSON.stringify({ email, password, code }) }),
  logout: () => request<{ ok: boolean }>("/v1/auth/logout", { method: "POST" }),
  refresh: () => request<{ user: User }>("/v1/auth/refresh", { method: "POST" }),
  progress: () => request<{ items: Record<string, never> }>("/v1/progress"),
  saveProgress: (items: Record<string, unknown>) => request<{ items: Record<string, never> }>("/v1/progress", { method: "POST", body: JSON.stringify({ items }) }),
};
