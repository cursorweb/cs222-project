const configuredUrl = (import.meta.env.VITE_REALTIME_URL ?? "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  // `/api` exists only so the Vite dev proxy can forward it to the Worker.
  // A deployed client talks to the Worker directly, which serves `/lobbies`.
  return configuredUrl ? `${configuredUrl}${path}` : `/api${path}`;
}

export function wsUrl(code: string, token: string): string {
  const origin = configuredUrl || (typeof window === "undefined" ? "http://localhost:5173" : window.location.origin);
  const url = new URL(origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws";
  url.search = "";
  url.searchParams.set("lobby", code);
  url.searchParams.set("token", token);
  return url.toString();
}

export function lobbyLink(code: string): string {
  if (typeof window === "undefined") return `?lobby=${code}`;
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("lobby", code);
  return url.toString();
}

export function readLobbyCode(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("lobby");
}

export function setLobbyCode(code: string | null): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (code) url.searchParams.set("lobby", code);
  else url.searchParams.delete("lobby");
  window.history.pushState({}, "", url);
}

const TOKEN_PREFIX = "arcade:lobby:";
const memoryTokens = new Map<string, string>();

/** Store the token for this tab and lobby so a refresh reclaims the same seat. */
export function rememberToken(code: string, token: string): void {
  const key = `${TOKEN_PREFIX}${code}:token`;
  memoryTokens.set(key, token);
  try {
    sessionStorage.setItem(key, token);
  } catch {
    // In-memory token still works until this page is closed.
  }
}

/**
 * Tokens are per-tab, not per-origin. localStorage is shared by every tab on the
 * site, so two people opening the same invite link in different tabs would read
 * the same token and fight over one seat. sessionStorage is unique to the tab
 * and still survives a refresh, which is what seat reclaim needs.
 */
export function getOrCreateToken(code: string): string {
  const key = `${TOKEN_PREFIX}${code}:token`;
  const remembered = memoryTokens.get(key);
  if (remembered) return remembered;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
  } catch {
    // Storage may be unavailable (private mode); keep it in memory instead.
  }
  const token = typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  rememberToken(code, token);
  return token;
}

export function forgetToken(code: string): void {
  const key = `${TOKEN_PREFIX}${code}:token`;
  memoryTokens.delete(key);
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

export function normalizeCode(code: string): string | null {
  const normalized = code.trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(normalized) ? normalized : null;
}
