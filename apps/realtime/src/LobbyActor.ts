import {
  CHAT_RATE_LIMIT,
  DEFAULT_TTL_MS,
  REACTION_RATE_LIMIT,
  allowRate,
  createLobby,
  isClientMessage,
  isCreateLobbyRequest,
  publicView,
  reduceLobby,
  type CreateLobbyRequest,
  type Lobby,
  type LobbyAction,
  type LobbyErrorCode,
  type ReduceResult,
  type SeatToken,
  type ServerMessage,
} from "@arcade/multiplayer";
import { log, shortToken } from "./log.js";

export interface Env {
  LOBBY: DurableObjectNamespace;
  /** Idle lobby lifetime in hours. Override with a Worker variable. */
  LOBBY_TTL_HOURS?: string;
  ALLOWED_ORIGIN?: string;
}

interface InitRequest extends CreateLobbyRequest {
  code: string;
  token: SeatToken;
  name?: string;
}

/** One Durable Object per invite code. Owns the authoritative state and all sockets. */
export class LobbyActor implements DurableObject {
  private lobby: Lobby | null = null;
  /** Kept separately so logs still show the lobby after an expiry clears `lobby`. */
  private code = "?";
  private loaded = false;
  private readonly sessions = new Map<WebSocket, SeatToken>();
  /** Recent chat/reaction timestamps per socket, for rate limiting. Not persisted. */
  private readonly rates = new Map<WebSocket, { chat: number[]; react: number[] }>();
  /** Alarm time we last scheduled, so rapid moves don't re-arm storage every time. */
  private alarmAt = 0;
  /** Newest lobby waiting to be written; coalesces bursts into one storage write. */
  private pendingPersist: Lobby | null = null;
  private persistRunning = false;
  private disposed = false;

  constructor(private readonly state: DurableObjectState, private readonly env: Env) { }

  private get ttlMs(): number {
    const hours = Number(this.env.LOBBY_TTL_HOURS ?? "24");
    return Number.isFinite(hours) && hours > 0 ? hours * 3_600_000 : DEFAULT_TTL_MS;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    await this.state.blockConcurrencyWhile(async () => {
      this.lobby = (await this.state.storage.get<Lobby>("lobby")) ?? null;
      if (this.lobby) this.code = this.lobby.code;
      this.loaded = true;
    });
  }

  async fetch(request: Request): Promise<Response> {
    await this.ensureLoaded();
    const url = new URL(request.url);

    if (url.pathname === "/init" && request.method === "POST") return this.init(request);
    if (url.pathname === "/snapshot" && request.method === "GET") return this.snapshot();
    if (url.pathname === "/ws" && request.method === "GET") return this.upgrade(request, url);
    return new Response("Not found", { status: 404 });
  }

  private async init(request: Request): Promise<Response> {
    if (this.lobby) return new Response("Lobby already exists", { status: 409 });
    // The same instance can be reused after an expired lobby was cleared.
    this.disposed = false;
    this.alarmAt = 0;
    this.pendingPersist = null;
    let body: InitRequest;
    try {
      body = (await request.json()) as InitRequest;
    } catch {
      return new Response("Invalid JSON", { status: 400 });
    }
    if (
      !isCreateLobbyRequest(body)
      || typeof body.code !== "string"
      || typeof body.token !== "string"
    ) {
      return new Response("Invalid lobby request", { status: 400 });
    }

    const lobby = createLobby({
      code: body.code,
      game: body.game,
      playerCount: body.playerCount,
      token: body.token,
      name: body.name,
      ttlMs: this.ttlMs,
    });
    await this.persist(lobby);
    this.lobby = lobby;
    this.code = lobby.code;
    return Response.json(publicView(lobby, body.token));
  }

  private snapshot(): Response {
    if (!this.lobby) return new Response("Lobby not found", { status: 404 });
    return Response.json(publicView(this.lobby));
  }

  private upgrade(request: Request, url: URL): Response {
    if (!this.lobby) {
      log("warn", this.code, "reject-connect", { reason: "lobby-not-found" });
      return new Response("Lobby not found", { status: 404 });
    }
    const token = url.searchParams.get("token");
    if (!token) {
      log("warn", this.code, "reject-connect", { reason: "missing-token" });
      return new Response("Missing token", { status: 400 });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    // workers-types models the pair as [client, server] (newer runtimes also expose .client/.server).
    const pair = new WebSocketPair();
    this.handleSocket(pair[1], token);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private handleSocket(socket: WebSocket, token: SeatToken): void {
    socket.accept();
    this.sessions.set(socket, token);
    this.dispatch(null, token, { type: "join", token });
    // A reconnect or a duplicate tab can join a token that is already connected.
    // That join is a no-op, so without this the socket would never see a snapshot.
    this.sendSnapshot(socket, token);

    const seat = this.lobby?.seats.find((entry) => entry.kind === "human" && entry.token === token);
    log("info", this.code, "connect", {
      token: shortToken(token),
      seat: seat?.color ?? "none",
      lobby: this.lobby?.code,
      sockets: this.sessions.size,
    });

    socket.addEventListener("message", (event) => {
      let message: unknown;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        this.sendError(socket, "invalid-message", "Message must be valid JSON");
        return;
      }
      if (!isClientMessage(message)) {
        this.sendError(socket, "invalid-message", "Unrecognized lobby message");
        return;
      }
      if (message.token !== token) {
        this.sendError(socket, "token-mismatch", "Message token does not match this connection");
        return;
      }
      if ((message.type === "chat" || message.type === "react") && !this.allowChat(socket, message.type)) {
        this.sendError(socket, "rate-limited", "You're sending messages too fast. Wait a moment.");
        return;
      }
      this.dispatch(socket, token, message);
    });

    socket.addEventListener("close", () => {
      this.sessions.delete(socket);
      this.rates.delete(socket);
      log("info", this.code, "disconnect", {
        token: shortToken(token),
        lobby: this.lobby?.code,
        sockets: this.sessions.size,
      });
      // Another tab with the same token may still be connected.
      if (Array.from(this.sessions.values()).some((value) => value === token)) return;
      this.dispatch(null, token, { type: "disconnect", token });
    });
  }

  /** Applies the per-connection rate limit for chat messages or reactions. */
  private allowChat(socket: WebSocket, kind: "chat" | "react"): boolean {
    const rates = this.rates.get(socket) ?? { chat: [], react: [] };
    const { allowed, times } = allowRate(rates[kind], Date.now(), kind === "chat" ? CHAT_RATE_LIMIT : REACTION_RATE_LIMIT);
    rates[kind] = times;
    this.rates.set(socket, rates);
    return allowed;
  }

  private dispatch(origin: WebSocket | null, token: SeatToken, action: LobbyAction): void {
    if (!this.lobby) return;
    const result = reduceLobby(this.lobby, action, { ttlMs: this.ttlMs });
    this.applyResult(result, origin, action);
  }

  private applyResult(result: ReduceResult, origin: WebSocket | null, action: LobbyAction): void {
    if (result.changed) {
      this.lobby = result.lobby;
      // Push first: waiting on storage before broadcasting adds a round trip to
      // every move. Chat skips the full snapshot and is sent as an event below.
      if (result.broadcast !== false) this.broadcast();
      if (result.persist !== false) this.queuePersist(result.lobby);
    }

    for (const error of result.errors) {
      log("warn", this.code, "reject", {
        action: action.type,
        token: error.token ? shortToken(error.token) : "system",
        code: error.code,
        message: error.message,
      });
      if (error.token === null) {
        for (const socket of this.sessions.keys()) this.sendError(socket, error.code, error.message);
        continue;
      }
      const recipients = Array.from(this.sessions.entries())
        .filter(([, sessionToken]) => sessionToken === error.token)
        .map(([socket]) => socket);
      for (const socket of recipients) this.sendError(socket, error.code, error.message);
      if (recipients.length === 0 && origin) this.sendError(origin, error.code, error.message);
    }

    // Events (reactions) go out right away; they don't wait for storage.
    for (const event of result.events ?? []) {
      for (const socket of this.sessions.keys()) {
        if (socket.readyState !== 1) continue;
        try {
          this.send(socket, event);
        } catch {
          // The close listener will clean up dead sockets.
        }
      }
    }

    if (result.changed && action.type === "leave") {
      for (const [socket, sessionToken] of this.sessions) {
        if (sessionToken === action.token) socket.close(1000, "Left lobby");
      }
    }
  }

  /** Queues a durable write without blocking the message that caused it. */
  private queuePersist(lobby: Lobby): void {
    this.pendingPersist = lobby;
    void this.flushPersist();
  }

  private async flushPersist(): Promise<void> {
    if (this.persistRunning) return;
    this.persistRunning = true;
    try {
      // If more actions land while a write is in flight, they collapse into the
      // latest snapshot instead of each forcing their own storage round trip.
      while (this.pendingPersist && !this.disposed) {
        const lobby = this.pendingPersist;
        this.pendingPersist = null;
        try {
          await this.persist(lobby);
        } catch (cause) {
          log("error", this.code, "persist-failed", {
            message: cause instanceof Error ? cause.message : String(cause),
          });
        }
      }
    } finally {
      this.persistRunning = false;
    }
  }

  private async persist(lobby: Lobby): Promise<void> {
    if (this.disposed) return;
    // Chat is intentionally ephemeral, so it never reaches durable storage.
    const durable: Lobby = { ...lobby };
    delete durable.chat;
    delete durable.nextChatId;
    await this.state.storage.put("lobby", durable);
    // Re-arming the alarm on every action is an extra storage write for no gain.
    if (Math.abs(lobby.expiresAt - this.alarmAt) >= 60_000) {
      await this.state.storage.setAlarm(lobby.expiresAt);
      this.alarmAt = lobby.expiresAt;
    }
  }

  private sendSnapshot(socket: WebSocket, token: SeatToken): void {
    if (!this.lobby || socket.readyState !== 1) return;
    try {
      this.send(socket, { type: "lobby", lobby: publicView(this.lobby, token) });
    } catch {
      // The close listener will clean up dead sockets.
    }
  }

  private broadcast(): void {
    for (const [socket, token] of this.sessions) this.sendSnapshot(socket, token);
  }

  private send(socket: WebSocket, message: ServerMessage): void {
    socket.send(JSON.stringify(message));
  }

  private sendError(socket: WebSocket, code: LobbyErrorCode, message: string): void {
    if (socket.readyState !== 1) return;
    this.send(socket, { type: "error", code, message });
  }

  /** Deletes idle lobbies and notifies anyone still connected. */
  async alarm(): Promise<void> {
    log("info", this.code, "expire", { sockets: this.sessions.size });
    for (const socket of this.sessions.keys()) {
      this.sendError(socket, "lobby-expired", "This lobby has expired");
      try {
        socket.close(1000, "Lobby expired");
      } catch {
        // Already closing.
      }
    }
    this.sessions.clear();
    this.rates.clear();
    this.disposed = true;
    this.pendingPersist = null;
    await this.state.storage.deleteAll();
    this.lobby = null;
  }
}
