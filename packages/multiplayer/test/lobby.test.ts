import {
  getGameLegalMoves,
  type CheckersMove,
  type ChineseCheckersState,
  type ChinesePlayerCount,
  type GameType,
  type WesternCheckersState,
} from "@arcade/games";
import {
  createLobby,
  isClientMessage,
  normalizeTurn,
  publicView,
  reduceLobby,
  type Lobby,
  type ReduceResult,
} from "../src/index.js";

const NOW = 1_000_000;
const TTL_MS = 60_000;
const OPTIONS = { now: NOW, ttlMs: TTL_MS };
const HOST = "host-token";
const GUEST = "guest-token";

function makeLobby(game: GameType = "western-checkers", playerCount?: ChinesePlayerCount): Lobby {
  return createLobby({ code: "ABC123", game, playerCount, token: HOST, now: NOW, ttlMs: TTL_MS });
}

function apply(lobby: Lobby, action: Parameters<typeof reduceLobby>[1]): Lobby {
  return reduceLobby(lobby, action, OPTIONS).lobby;
}

function expectError(result: ReduceResult, code: string): void {
  expect(result.changed).toBe(false);
  expect(result.errors.map((error) => error.code)).toContain(code);
}

describe("createLobby", () => {
  test("assigns the creator to the first seat with an expiry timestamp", () => {
    const lobby = makeLobby();
    expect(lobby.seats).toHaveLength(2);
    expect(lobby.seats[0]).toMatchObject({ color: "light", token: HOST, connected: false });
    expect(lobby.seats[1]).toMatchObject({ color: "dark", token: undefined, connected: false });
    expect(lobby.hostSeatId).toBe(0);
    expect(lobby.status).toBe("waiting");
    expect(lobby.state).toBeNull();
    expect(lobby.expiresAt).toBe(NOW + TTL_MS);
  });

  test("uses the requested Chinese Checkers player count and colors", () => {
    const lobby = makeLobby("chinese-checkers", 3);
    expect(lobby.playerCount).toBe(3);
    expect(lobby.seats.map((seat) => seat.color)).toEqual(["light", "dark", "red"]);
    expect(() => makeLobby("chinese-checkers", 5 as ChinesePlayerCount)).toThrow();
  });
});

describe("seats", () => {
  test("a stored token reclaims its seat instead of taking a new one", () => {
    const connected = apply(makeLobby(), { type: "join", token: HOST, name: "Ada" });
    expect(connected.seats[0]).toMatchObject({ id: 0, token: HOST, connected: true, name: "Ada" });

    const rejoined = apply(connected, { type: "join", token: HOST });
    expect(rejoined.seats[0].connected).toBe(true);
    expect(rejoined.seats[1].token).toBeUndefined();
  });

  test("new tokens fill open seats and a full lobby is rejected", () => {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST, name: "Grace" });
    expect(lobby.seats[1]).toMatchObject({ id: 1, token: GUEST, connected: true, name: "Grace" });

    expectError(reduceLobby(lobby, { type: "join", token: "third" }, OPTIONS), "lobby-full");
  });

  test("disconnect reserves the seat; reconnect restores it", () => {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    lobby = apply(lobby, { type: "disconnect", token: GUEST });
    expect(lobby.seats[1]).toMatchObject({ token: GUEST, connected: false });

    lobby = apply(lobby, { type: "join", token: GUEST });
    expect(lobby.seats[1].connected).toBe(true);
  });

  test("host migrates on disconnect and can be claimed explicitly when disconnected", () => {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    expectError(reduceLobby(lobby, { type: "claim-host", token: GUEST }, OPTIONS), "host-connected");

    lobby = apply(lobby, { type: "disconnect", token: HOST });
    expect(lobby.hostSeatId).toBe(1);

    lobby = { ...lobby, hostSeatId: 0 };
    lobby = apply(lobby, { type: "claim-host", token: GUEST });
    expect(lobby.hostSeatId).toBe(1);
  });

  test("leaving frees a seat so someone else can claim it", () => {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    lobby = apply(lobby, { type: "leave", token: GUEST });
    expect(lobby.seats[1]).toMatchObject({ token: undefined, connected: false, name: undefined });

    lobby = apply(lobby, { type: "join", token: "newcomer" });
    expect(lobby.seats[1].token).toBe("newcomer");
  });

  test("a guest can leave mid-game and the vacant turn is skipped", () => {
    let lobby = apply(makeLobby("chinese-checkers", 3), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    lobby = apply(lobby, { type: "join", token: "third" });
    lobby = apply(lobby, { type: "start", token: HOST });
    lobby = { ...lobby, state: { ...(lobby.state as ChineseCheckersState), turn: "dark" } };

    const result = reduceLobby(lobby, { type: "leave", token: GUEST }, OPTIONS);
    expect(result.changed).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.lobby.status).toBe("playing");
    expect(result.lobby.hostSeatId).toBe(0);
    expect(result.lobby.seats[1]).toMatchObject({ token: undefined, connected: false });
    expect((result.lobby.state as ChineseCheckersState).turn).toBe("red");
  });

  test("a join can claim a specific vacant seat", () => {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST, seatId: 1 });
    expect(lobby.seats[1]).toMatchObject({ token: GUEST, connected: true });

    expectError(reduceLobby(lobby, { type: "join", token: "third", seatId: 1 }, OPTIONS), "seat-taken");
    expectError(reduceLobby(lobby, { type: "join", token: "third", seatId: 9 }, OPTIONS), "invalid-seat");
  });

  test("a seated player can switch to another vacant seat while waiting", () => {
    let lobby = apply(makeLobby("chinese-checkers", 3), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST, seatId: 2 });
    lobby = apply(lobby, { type: "join", token: HOST, seatId: 1 });

    expect(lobby.seats[0]).toMatchObject({ token: undefined, connected: false });
    expect(lobby.seats[1]).toMatchObject({ token: HOST, connected: true });
    expect(lobby.seats[2]).toMatchObject({ token: GUEST, connected: true });
    expect(lobby.hostSeatId).toBe(1);

    const started = apply(lobby, { type: "start", token: HOST });
    expectError(reduceLobby(started, { type: "join", token: HOST, seatId: 0 }, OPTIONS), "seats-locked");
  });

  test("public views never expose tokens and mark the recipient's seat", () => {
    const lobby = apply(makeLobby(), { type: "join", token: HOST });
    const view = publicView(lobby, GUEST);
    expect(JSON.stringify(view)).not.toContain(HOST);
    expect(view.seats.map((seat) => seat.isYou)).toEqual([false, false]);
    expect(publicView(lobby, HOST).seats.map((seat) => seat.isYou)).toEqual([true, false]);
  });
});

describe("starting and restarting", () => {
  function readyLobby(): Lobby {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    return lobby;
  }

  test("only the host can start, and only with at least two occupied seats", () => {
    const lobby = readyLobby();
    expectError(reduceLobby(lobby, { type: "start", token: GUEST }, OPTIONS), "not-host");
    const hostOnly = apply(makeLobby(), { type: "join", token: HOST });
    expectError(reduceLobby(hostOnly, { type: "start", token: HOST }, OPTIONS), "not-enough-players");

    const started = apply(lobby, { type: "start", token: HOST });
    expect(started.status).toBe("playing");
    expect(started.state?.turn).toBe("light");
    expect(started.version).toBe(1);
  });

  test("starting twice is rejected; the host can restart", () => {
    const started = apply(readyLobby(), { type: "start", token: HOST });
    expectError(reduceLobby(started, { type: "start", token: HOST }, OPTIONS), "game-already-started");

    const restarted = apply(started, { type: "restart", token: HOST });
    expect(restarted.status).toBe("playing");
    expect(restarted.version).toBe(2);
    expect(restarted.state?.turn).toBe("light");
    expectError(reduceLobby(readyLobby(), { type: "restart", token: HOST }, OPTIONS), "game-not-started");
  });

  test("add-bot is a typed but unsupported action", () => {
    const lobby = readyLobby();
    expectError(reduceLobby(lobby, { type: "add-bot", token: GUEST, seatId: 1 }, OPTIONS), "not-host");
    expectError(reduceLobby(lobby, { type: "add-bot", token: HOST, seatId: 1 }, OPTIONS), "unsupported");
  });
});

describe("changing player count while waiting", () => {
  test("the host can grow a two-seat Chinese lobby to six and shrink it again", () => {
    let lobby = apply(makeLobby("chinese-checkers", 2), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST, seatId: 1 });

    lobby = apply(lobby, { type: "set-player-count", token: HOST, playerCount: 6 });
    expect(lobby.playerCount).toBe(6);
    expect(lobby.seats.map((seat) => seat.color)).toEqual([
      "light", "dark", "red", "blue", "green", "yellow",
    ]);
    expect(lobby.seats[0].token).toBe(HOST);
    expect(lobby.seats[1].token).toBe(GUEST);
    expect(lobby.seats.slice(2).every((seat) => seat.token === undefined)).toBe(true);

    lobby = apply(lobby, { type: "set-player-count", token: HOST, playerCount: 3 });
    expect(lobby.playerCount).toBe(3);
    expect(lobby.seats.map((seat) => seat.color)).toEqual(["light", "dark", "red"]);
    expect(lobby.seats.map((seat) => seat.token)).toEqual([HOST, GUEST, undefined]);
  });

  test("occupied seats, non-hosts, invalid counts, and started games are rejected", () => {
    let lobby = apply(makeLobby("chinese-checkers", 6), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST, seatId: 5 });

    expectError(
      reduceLobby(lobby, { type: "set-player-count", token: HOST, playerCount: 2 }, OPTIONS),
      "occupied-seat",
    );
    expectError(
      reduceLobby(lobby, { type: "set-player-count", token: GUEST, playerCount: 6 }, OPTIONS),
      "not-host",
    );
    expectError(
      reduceLobby(lobby, { type: "set-player-count", token: HOST, playerCount: 5 as ChinesePlayerCount }, OPTIONS),
      "invalid-player-count",
    );

    const started = apply(lobby, { type: "start", token: HOST });
    expectError(
      reduceLobby(started, { type: "set-player-count", token: HOST, playerCount: 2 }, OPTIONS),
      "seats-locked",
    );
  });

  test("western checkers has a fixed seat count", () => {
    const lobby = apply(makeLobby(), { type: "join", token: HOST });
    expectError(
      reduceLobby(lobby, { type: "set-player-count", token: HOST, playerCount: 6 }, OPTIONS),
      "unsupported",
    );
  });
});

describe("moves", () => {
  function startedLobby(): Lobby {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    return apply(lobby, { type: "start", token: HOST });
  }

  test("rejects moves before the game starts", () => {
    let lobby = apply(makeLobby(), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    const move: CheckersMove = { from: { row: 5, col: 0 }, to: { row: 4, col: 1 } };
    expectError(reduceLobby(lobby, { type: "move", token: HOST, move, expectedVersion: 0 }, OPTIONS), "game-not-started");
  });

  test("enforces turn order, version, and rule validation", () => {
    const lobby = startedLobby();
    const move = getGameLegalMoves(lobby.state!)[0];

    expectError(reduceLobby(lobby, { type: "move", token: GUEST, move, expectedVersion: 1 }, OPTIONS), "not-your-turn");
    expectError(reduceLobby(lobby, { type: "move", token: HOST, move, expectedVersion: 0 }, OPTIONS), "stale-state");
    expectError(
      reduceLobby(lobby, {
        type: "move",
        token: HOST,
        move: { from: { row: 0, col: 0 }, to: { row: 7, col: 7 } },
        expectedVersion: 1,
      }, OPTIONS),
      "illegal-move",
    );
  });

  test("a legal move updates authoritative state, version, and turn", () => {
    const lobby = startedLobby();
    const move = getGameLegalMoves(lobby.state as WesternCheckersState)[0];
    const result = reduceLobby(lobby, { type: "move", token: HOST, move, expectedVersion: 1 }, OPTIONS);
    const nextState = result.lobby.state as WesternCheckersState;

    expect(result.changed).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.lobby.version).toBe(2);
    expect(nextState.turn).toBe("dark");
    expect(nextState.board[move.from.row][move.from.col]).toBeNull();
    expect(nextState.board[move.to.row][move.to.col]).not.toBeNull();
    expect(lobby.state?.turn).toBe("light");
  });

  test("vacant seats are skipped when advancing the turn", () => {
    let lobby = apply(makeLobby("chinese-checkers", 3), { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    // Host took light (seat 0), guest took dark (seat 1). Move the guest to red (seat 2)
    // to simulate a host starting with a vacant color between them.
    lobby = {
      ...lobby,
      seats: lobby.seats.map((seat) => {
        if (seat.color === "dark") return { ...seat, token: undefined, connected: false };
        if (seat.color === "red") return { ...seat, token: GUEST, connected: true };
        return seat;
      }),
    };
    expect(lobby.seats.map((seat) => [seat.color, seat.token])).toEqual([
      ["light", HOST],
      ["dark", undefined],
      ["red", GUEST],
    ]);

    lobby = apply(lobby, { type: "start", token: HOST });
    expect(lobby.state?.turn).toBe("light");

    const move = getGameLegalMoves(lobby.state!)[0];
    const after = apply(lobby, { type: "move", token: HOST, move, expectedVersion: lobby.version });
    expect(after.state?.turn).toBe("red");
  });

  test("expiry is refreshed on accepted actions", () => {
    const lobby = apply(startedLobby(), { type: "disconnect", token: GUEST });
    expect(lobby.expiresAt).toBe(NOW + TTL_MS);
    const later = reduceLobby(lobby, { type: "join", token: GUEST }, { now: NOW + 1_000, ttlMs: TTL_MS });
    expect(later.lobby.expiresAt).toBe(NOW + 1_000 + TTL_MS);
  });
});

describe("normalizeTurn", () => {
  test("leaves the turn alone when all seats are occupied", () => {
    const lobby = apply(makeLobby(), { type: "join", token: HOST });
    let started = apply(lobby, { type: "join", token: GUEST });
    started = apply(started, { type: "start", token: HOST });
    expect(normalizeTurn(started.state!, started.seats)).toBe(started.state);
  });
});

describe("isClientMessage", () => {
  test("accepts valid messages and rejects malformed ones", () => {
    expect(isClientMessage({ type: "join", token: "t" })).toBe(true);
    expect(isClientMessage({ type: "join", token: "t", seatId: 2 })).toBe(true);
    expect(isClientMessage({ type: "join", token: "t", seatId: 1.5 })).toBe(false);
    expect(isClientMessage({ type: "set-player-count", token: "t", playerCount: 6 })).toBe(true);
    expect(isClientMessage({ type: "set-player-count", token: "t", playerCount: 5 })).toBe(false);
    expect(isClientMessage({ type: "move", token: "t", expectedVersion: 1, move: { from: 0, to: 1, path: [1] } })).toBe(true);
    expect(isClientMessage({ type: "move", token: "t", expectedVersion: 1, move: { from: 0, to: 1 } })).toBe(true);
    expect(isClientMessage({ type: "start" })).toBe(false);
    expect(isClientMessage({ type: "move", token: "t", expectedVersion: 1.5, move: { from: 0, to: 1 } })).toBe(false);
    expect(isClientMessage({ type: "nope", token: "t" })).toBe(false);
    expect(isClientMessage(null)).toBe(false);
  });
});
