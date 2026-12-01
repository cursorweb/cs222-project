import {
  isCreateLobbyRequest,
  type CreateLobbyRequest,
  type LobbyView,
} from "@arcade/multiplayer";
import { LobbyActor, type Env } from "./LobbyActor.js";
import { log, shortToken } from "./log.js";

export { LobbyActor };
export type { Env };

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_PATTERN = /^[A-Z0-9]{4,12}$/;

function generateCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length] ?? "A").join("");
}

function generateToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function corsHeaders(env: Env): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN ?? "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function stubFor(env: Env, code: string): DurableObjectStub {
  return env.LOBBY.get(env.LOBBY.idFromName(code));
}

async function doFetch(
  env: Env,
  code: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  return stubFor(env, code).fetch(new Request(`https://lobby${path}`, init));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const cors = corsHeaders(env);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === "/" && request.method === "GET") {
        return json({ service: "arcade-realtime", status: "ok" }, 200, cors);
      }

      if (url.pathname === "/lobbies" && request.method === "POST") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Invalid JSON" }, 400, cors);
        }
        if (!isCreateLobbyRequest(body)) {
          return json({ error: "Invalid lobby request" }, 400, cors);
        }

        const token = generateToken();
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const code = generateCode();
          const response = await doFetch(env, code, "/init", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ ...(body as CreateLobbyRequest), code, token }),
          });
          if (response.status === 409) continue;
          if (!response.ok) return json({ error: await response.text() }, response.status, cors);
          const lobby = (await response.json()) as LobbyView;
          log("info", code, "create", {
            game: lobby.game,
            seats: lobby.seats.length,
            host: shortToken(token),
          });
          return json({ code, token, lobby }, 201, cors);
        }
        return json({ error: "Could not allocate a lobby code" }, 503, cors);
      }

      const snapshotMatch = url.pathname.match(/^\/lobbies\/([A-Z0-9]{4,12})$/);
      if (snapshotMatch && request.method === "GET") {
        const response = await doFetch(env, snapshotMatch[1], "/snapshot");
        if (response.status === 404) return json({ error: "Lobby not found" }, 404, cors);
        if (!response.ok) return json({ error: await response.text() }, response.status, cors);
        return json(await response.json(), 200, cors);
      }

      if (url.pathname === "/ws" && request.method === "GET") {
        if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
          return json({ error: "WebSocket upgrade required" }, 426, cors);
        }
        const code = url.searchParams.get("lobby");
        const token = url.searchParams.get("token");
        if (!code || !CODE_PATTERN.test(code) || !token) {
          log("warn", code ?? "-", "reject-connect", { reason: "invalid-request" });
          return json({ error: "Missing lobby or token" }, 400, cors);
        }

        const headers = new Headers();
        request.headers.forEach((value, key) => {
          if (key.toLowerCase() !== "host") headers.set(key, value);
        });
        return stubFor(env, code).fetch(new Request(
          `https://lobby/ws?token=${encodeURIComponent(token)}`,
          { method: "GET", headers },
        ));
      }

      return json({ error: "Not found" }, 404, cors);
    } catch (error) {
      return json(
        { error: error instanceof Error ? error.message : "Internal error" },
        500,
        cors,
      );
    }
  },
} satisfies ExportedHandler<Env>;
