import {
  CHAT_HISTORY_LIMIT,
  CHAT_MAX_LENGTH,
  REACTIONS,
  allowRate,
  createLobby,
  isClientMessage,
  normalizeChatText,
  publicView,
  reduceLobby,
  type Lobby,
  type LobbyAction,
} from "../src/index.js";

const OPTIONS = { now: 1_000_000, ttlMs: 60_000 };
const HOST = "host-token";
const GUEST = "guest-token";
const SPECTATOR = "spectator-token";

function apply(lobby: Lobby, action: LobbyAction): Lobby {
  return reduceLobby(lobby, action, OPTIONS).lobby;
}

/** A full two-player Western lobby (host = light, guest = dark). */
function fullLobby(): Lobby {
  let lobby = createLobby({ code: "ABC123", game: "western-checkers", token: HOST, ...OPTIONS });
  lobby = apply(lobby, { type: "join", token: HOST, name: "Emir" });
  return apply(lobby, { type: "join", token: GUEST });
}

describe("normalizeChatText", () => {
  test("trims and collapses whitespace and line breaks", () => {
    expect(normalizeChatText("  good\n\n game \t ")).toBe("good game");
  });

  test("rejects empty or whitespace-only messages", () => {
    expect(normalizeChatText("")).toBeNull();
    expect(normalizeChatText(" \n\t ")).toBeNull();
  });

  test("allows exactly the maximum length, counting emoji as one character", () => {
    expect(normalizeChatText("a".repeat(CHAT_MAX_LENGTH))).toHaveLength(CHAT_MAX_LENGTH);
    expect(normalizeChatText("a".repeat(CHAT_MAX_LENGTH + 1))).toBeNull();
    expect(normalizeChatText("🔥".repeat(CHAT_MAX_LENGTH))).not.toBeNull();
  });
});

describe("allowRate", () => {
  const limit = { limit: 2, windowMs: 1_000 };

  test("allows up to the limit inside a window, then blocks", () => {
    let times: number[] = [];
    for (const now of [0, 100]) {
      const result = allowRate(times, now, limit);
      expect(result.allowed).toBe(true);
      times = result.times;
    }
    expect(allowRate(times, 200, limit).allowed).toBe(false);
  });

  test("allows again once old actions leave the window", () => {
    const blocked = allowRate([0, 100], 999, limit);
    expect(blocked.allowed).toBe(false);
    expect(allowRate(blocked.times, 1_050, limit).allowed).toBe(true);
  });
});

describe("chat messages", () => {
  test("a seated player's message is logged with their seat and name", () => {
    const lobby = fullLobby();
    const result = reduceLobby(lobby, { type: "chat", token: HOST, text: " gl hf " }, OPTIONS);
    expect(result.errors).toEqual([]);
    expect(result.lobby.chat).toEqual([
      { id: 0, at: OPTIONS.now, seatId: 0, color: "light", name: "Emir", text: "gl hf" },
    ]);
    expect(result.changed).toBe(true);
    expect(result.persist).toBe(false);
    expect(result.broadcast).toBe(false);
    expect(result.events).toEqual([
      { type: "chat", entry: { id: 0, at: OPTIONS.now, seatId: 0, color: "light", name: "Emir", text: "gl hf" } },
    ]);
    expect(publicView(result.lobby).chat).toEqual(result.lobby.chat);
  });

  test("chat never changes the game version, so it can't make a move stale", () => {
    let lobby = apply(fullLobby(), { type: "start", token: HOST });
    const version = lobby.version;
    lobby = apply(lobby, { type: "chat", token: GUEST, text: "your move" });
    expect(lobby.version).toBe(version);

    const moved = reduceLobby(lobby, {
      type: "move",
      token: HOST,
      expectedVersion: version,
      move: { from: { row: 5, col: 0 }, to: { row: 4, col: 1 } },
    }, OPTIONS);
    expect(moved.errors).toEqual([]);
  });

  test("spectators can't chat", () => {
    const result = reduceLobby(fullLobby(), { type: "chat", token: SPECTATOR, text: "hi" }, OPTIONS);
    expect(result.errors.map((error) => error.code)).toEqual(["chat-not-allowed"]);
    expect(result.changed).toBe(false);
  });

  test("empty or too-long messages are rejected", () => {
    const lobby = fullLobby();
    for (const text of ["   ", "x".repeat(CHAT_MAX_LENGTH + 1)]) {
      const result = reduceLobby(lobby, { type: "chat", token: HOST, text }, OPTIONS);
      expect(result.errors.map((error) => error.code)).toEqual(["invalid-chat"]);
    }
  });

  test(`only the newest ${CHAT_HISTORY_LIMIT} entries are kept`, () => {
    let lobby = fullLobby();
    for (let i = 0; i < CHAT_HISTORY_LIMIT + 5; i += 1) {
      lobby = apply(lobby, { type: "chat", token: HOST, text: `message ${i}` });
    }
    expect(lobby.chat).toHaveLength(CHAT_HISTORY_LIMIT);
    expect(lobby.chat?.[0].text).toBe("message 5");
    expect(lobby.chat?.[CHAT_HISTORY_LIMIT - 1].id).toBe(CHAT_HISTORY_LIMIT + 4);
  });

  test("lobbies saved before chat existed still accept messages", () => {
    const old: Lobby = { ...fullLobby(), chat: undefined, nextChatId: undefined };
    const next = apply(old, { type: "chat", token: GUEST, text: "hello" });
    expect(next.chat?.map((entry) => [entry.id, entry.text])).toEqual([[0, "hello"]]);
  });
});

describe("reactions", () => {
  test("a player's reaction is broadcast for their seat but never logged", () => {
    const result = reduceLobby(fullLobby(), { type: "react", token: GUEST, reaction: "🎉" }, OPTIONS);
    expect(result.changed).toBe(false);
    expect(result.events).toEqual([{ type: "reaction", reaction: "🎉", seatId: 1 }]);
    expect(result.lobby.chat).toEqual([]);
  });

  test("a spectator's reaction is broadcast but not attributed to a seat", () => {
    const lobby = fullLobby();
    const result = reduceLobby(lobby, { type: "react", token: SPECTATOR, reaction: "😮" }, OPTIONS);
    expect(result.changed).toBe(false);
    expect(result.errors).toEqual([]);
    expect(result.events).toEqual([{ type: "reaction", reaction: "😮", seatId: null }]);
    expect(result.lobby.chat).toEqual([]);
  });

  test("only the fixed set of reactions is accepted", () => {
    const action = { type: "react", token: HOST, reaction: "💩" } as unknown as LobbyAction;
    const result = reduceLobby(fullLobby(), action, OPTIONS);
    expect(result.errors.map((error) => error.code)).toEqual(["invalid-chat"]);
    expect(result.events).toBeUndefined();
  });
});

describe("isClientMessage for chat", () => {
  test("accepts valid chat and reaction messages", () => {
    expect(isClientMessage({ type: "chat", token: HOST, text: "hi" })).toBe(true);
    for (const reaction of REACTIONS) {
      expect(isClientMessage({ type: "react", token: HOST, reaction })).toBe(true);
    }
  });

  test("rejects malformed ones", () => {
    expect(isClientMessage({ type: "chat", token: HOST })).toBe(false);
    expect(isClientMessage({ type: "chat", token: HOST, text: 5 })).toBe(false);
    expect(isClientMessage({ type: "chat", token: HOST, text: "x".repeat(2_001) })).toBe(false);
    expect(isClientMessage({ type: "react", token: HOST, reaction: "hello" })).toBe(false);
  });
});
