import { createLobby, reduceLobby, type Lobby } from "../src/index.js";

const OPTIONS = { now: 1_000_000, ttlMs: 60_000 };
const HOST = "host-token";
const GUEST = "guest-token";
const RETURNING = "new-tab-token";

function apply(lobby: Lobby, action: Parameters<typeof reduceLobby>[1]): Lobby {
  return reduceLobby(lobby, action, OPTIONS).lobby;
}

function errorCodes(lobby: Lobby, action: Parameters<typeof reduceLobby>[1]): string[] {
  return reduceLobby(lobby, action, OPTIONS).errors.map((error) => error.code);
}

/** A started Western game where the guest (dark, seat 1) closed their tab. */
function gameWithDisconnectedGuest(): Lobby {
  let lobby = createLobby({ code: "ABC123", game: "western-checkers", token: HOST, ...OPTIONS });
  lobby = apply(lobby, { type: "join", token: HOST });
  lobby = apply(lobby, { type: "join", token: GUEST });
  lobby = apply(lobby, { type: "start", token: HOST });
  return apply(lobby, { type: "disconnect", token: GUEST });
}

describe("taking over a disconnected seat", () => {
  test("an automatic join never takes a disconnected player's seat", () => {
    const lobby = gameWithDisconnectedGuest();
    expect(errorCodes(lobby, { type: "join", token: RETURNING })).toEqual(["lobby-full"]);
  });

  test("a newcomer can explicitly take over the disconnected seat mid-game", () => {
    const lobby = gameWithDisconnectedGuest();
    const result = reduceLobby(lobby, { type: "join", token: RETURNING, seatId: 1 }, OPTIONS);
    expect(result.errors).toEqual([]);
    expect(result.lobby.seats[1]).toMatchObject({ token: RETURNING, connected: true });
    expect(result.lobby.status).toBe("playing");
  });

  test("the new player can then move for that seat, and the old key cannot", () => {
    let lobby = gameWithDisconnectedGuest();
    lobby = apply(lobby, {
      type: "move",
      token: HOST,
      expectedVersion: lobby.version,
      move: { from: { row: 5, col: 0 }, to: { row: 4, col: 1 } },
    });
    lobby = apply(lobby, { type: "join", token: RETURNING, seatId: 1 });

    const darkMove = { from: { row: 2, col: 1 }, to: { row: 3, col: 0 } };
    expect(errorCodes(lobby, { type: "move", token: GUEST, expectedVersion: lobby.version, move: darkMove }))
      .toEqual(["not-in-lobby"]);

    const next = apply(lobby, { type: "move", token: RETURNING, expectedVersion: lobby.version, move: darkMove });
    expect(next.state?.turn).toBe("light");
    expect(next.version).toBe(lobby.version + 1);
  });

  test("a connected player's seat cannot be taken", () => {
    const lobby = gameWithDisconnectedGuest();
    expect(errorCodes(lobby, { type: "join", token: RETURNING, seatId: 0 })).toEqual(["seat-taken"]);
  });

  test("a seated player cannot switch into someone else's disconnected seat", () => {
    let lobby = createLobby({ code: "ABC123", game: "chinese-checkers", playerCount: 3, token: HOST, ...OPTIONS });
    lobby = apply(lobby, { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST });
    lobby = apply(lobby, { type: "disconnect", token: GUEST });
    expect(errorCodes(lobby, { type: "join", token: HOST, seatId: 1 })).toEqual(["seat-taken"]);
  });

  test("taking over clears the previous player's name", () => {
    let lobby = createLobby({ code: "ABC123", game: "western-checkers", token: HOST, ...OPTIONS });
    lobby = apply(lobby, { type: "join", token: HOST });
    lobby = apply(lobby, { type: "join", token: GUEST, name: "Old name" });
    lobby = apply(lobby, { type: "disconnect", token: GUEST });
    lobby = apply(lobby, { type: "join", token: RETURNING, seatId: 1 });
    expect(lobby.seats[1].name).toBeUndefined();
  });
});
