const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
const AUTH_EXPIRED_EVENT = "auth:expired";
let refreshRequest: Promise<string | null> | null = null;

type PaginatedResponse<T> = {
  results: T[];
  next?: string | null;
};

function isPaginatedResponse<T>(value: unknown): value is PaginatedResponse<T> {
  return typeof value === "object" && value !== null &&
    "results" in value && Array.isArray(value.results) &&
    (!("next" in value) || value.next === null || typeof value.next === "string");
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("access");
}

function expireSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("access");
  localStorage.removeItem("refresh");
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
}

async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (!refreshRequest) {
    refreshRequest = (async () => {
      const refresh = localStorage.getItem("refresh");
      if (!refresh) {
        expireSession();
        return null;
      }

      const response = await fetch(`${BASE}/auth/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
        cache: "no-store",
      });
      if (response.status === 400 || response.status === 401) {
        expireSession();
        return null;
      }
      if (!response.ok) {
        throw new Error(`Token refresh failed: ${response.status}`);
      }

      const data: { access: string; refresh?: string } = await response.json();
      localStorage.setItem("access", data.access);
      if (data.refresh) localStorage.setItem("refresh", data.refresh);
      return data.access;
    })();
  }

  try {
    return await refreshRequest;
  } finally {
    refreshRequest = null;
  }
}

export async function api<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (typeof FormData !== "undefined" && options.body instanceof FormData) {
    delete headers["Content-Type"];
  }
  const apiUrl = path.startsWith("http://") || path.startsWith("https://")
    ? new URL(path)
    : new URL(`${BASE}${path}`);
  const baseUrl = new URL(BASE);
  const basePath = baseUrl.pathname.replace(/\/$/, "");
  if (
    apiUrl.origin !== baseUrl.origin ||
    (apiUrl.pathname !== basePath && !apiUrl.pathname.startsWith(`${basePath}/`))
  ) {
    throw new Error("API pagination returned an URL outside the configured API.");
  }
  const send = (token: string | null) => {
    const requestHeaders = { ...headers };
    if (token) requestHeaders.Authorization = `Bearer ${token}`;
    return fetch(apiUrl.toString(), { ...options, headers: requestHeaders, cache: "no-store" });
  };
  let res = await send(getToken());
  if (
    res.status === 401 &&
    !path.startsWith("/auth/login/") &&
    !path.startsWith("/auth/refresh/")
  ) {
    const access = await refreshAccessToken();
    if (access) res = await send(access);
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${text}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export async function apiList<T>(
  path: string,
  options: RequestInit = {}
): Promise<T[]> {
  const results: T[] = [];
  let response: unknown = await api<unknown>(path, options);
  while (true) {
    if (Array.isArray(response)) {
      results.push(...response);
      return results;
    }
    if (!isPaginatedResponse<T>(response)) {
      throw new Error(`Expected a list response from ${path}.`);
    }
    results.push(...response.results);
    if (!response.next) return results;
    response = await api<unknown>(response.next, options);
  }
}

export const apiBase = BASE;
