import {
  getLegalMoves,
  type CheckersPiece,
  type WesternCheckersState,
} from "@arcade/games";
import { createLobby, reduceLobby, type Lobby } from "../src/index.js";

const OPTIONS = { now: 1_000_000, ttlMs: 60_000 };
const HOST = "host-token";
const GUEST = "guest-token";

function apply(lobby: Lobby, action: Parameters<typeof reduceLobby>[1]): Lobby {
  return reduceLobby(lobby, action, OPTIONS).lobby;
}

/** A started two-player Western Checkers lobby: host is light (moves first), guest is dark. */
function startedWesternLobby(): Lobby {
  let lobby = createLobby({ code: "ABC123", game: "western-checkers", token: HOST, ...OPTIONS });
  lobby = apply(lobby, { type: "join", token: HOST });
  lobby = apply(lobby, { type: "join", token: GUEST });
  return apply(lobby, { type: "start", token: HOST });
}

// Builds a board from 8 strings, one per row; "." is empty, l/L light, d/D dark.
function board(rows: string[]): CheckersPiece[][] {
  return rows.map((line) => [...line].map((ch) => (ch === "." ? null : ch) as CheckersPiece));
}

describe("leaving mid-game", () => {
  test("bumps the version when the leaver's turn is handed on", () => {
    let lobby = startedWesternLobby();
    lobby = apply(lobby, {
      type: "move",
      token: HOST,
      expectedVersion: lobby.version,
      move: { from: { row: 5, col: 0 }, to: { row: 4, col: 1 } },
    });
    expect(lobby.state?.turn).toBe("dark");

    const result = reduceLobby(lobby, { type: "leave", token: GUEST }, OPTIONS);
    expect(result.changed).toBe(true);
    expect(result.lobby.state?.turn).toBe("light");
    // Clients only redraw on a new version, so the remaining player would
    // otherwise still see "Dark to move" and be unable to play.
    expect(result.lobby.version).toBe(lobby.version + 1);
  });

  test("keeps the version when leaving does not change whose turn it is", () => {
    const lobby = startedWesternLobby();
    expect(lobby.state?.turn).toBe("light");

    const result = reduceLobby(lobby, { type: "leave", token: GUEST }, OPTIONS);
    expect(result.changed).toBe(true);
    expect(result.lobby.state?.turn).toBe("light");
    expect(result.lobby.version).toBe(lobby.version);
  });

  test("a move sent before the leave is rejected as stale once the turn moves on", () => {
    let lobby = startedWesternLobby();
    lobby = apply(lobby, {
      type: "move",
      token: HOST,
      expectedVersion: lobby.version,
      move: { from: { row: 5, col: 0 }, to: { row: 4, col: 1 } },
    });
    const versionBeforeLeave = lobby.version;
    lobby = apply(lobby, { type: "leave", token: GUEST });

    const result = reduceLobby(lobby, {
      type: "move",
      token: HOST,
      expectedVersion: versionBeforeLeave,
      move: { from: { row: 4, col: 1 }, to: { row: 3, col: 0 } },
    }, OPTIONS);
    expect(result.errors.map((error) => error.code)).toEqual(["stale-state"]);
  });

  test("leaving in the middle of a multi-jump does not freeze the game", () => {
    const lobby = startedWesternLobby();
    // Dark (the guest) is halfway through a multi-jump at 3,2. Light has a
    // normal capture available: 4,3 over 3,2 to 2,1.
    const state: WesternCheckersState = {
      type: "western-checkers",
      board: board([
        "........",
        "........",
        "........",
        "..d.....",
        "...l....",
        "........",
        ".l......",
        "........",
      ]),
      turn: "dark",
      continuation: { row: 3, col: 2 },
    };

    const result = reduceLobby({ ...lobby, state }, { type: "leave", token: GUEST }, OPTIONS);
    const next = result.lobby.state as WesternCheckersState;
    expect(next.turn).toBe("light");
    expect(next.continuation).toBeUndefined();
    expect(getLegalMoves(next)).toEqual([
      { from: { row: 4, col: 3 }, to: { row: 2, col: 1 }, capture: { row: 3, col: 2 } },
    ]);
  });

  test("the remaining player can actually play after the opponent leaves mid-jump", () => {
    const lobby = startedWesternLobby();
    const state: WesternCheckersState = {
      type: "western-checkers",
      board: board([
        "........",
        "........",
        "........",
        "..d.....",
        "...l....",
        "........",
        ".l......",
        "........",
      ]),
      turn: "dark",
      continuation: { row: 3, col: 2 },
    };
    let next = apply({ ...lobby, state }, { type: "leave", token: GUEST });

    next = apply(next, {
      type: "move",
      token: HOST,
      expectedVersion: next.version,
      move: { from: { row: 4, col: 3 }, to: { row: 2, col: 1 } },
    });
    const after = next.state as WesternCheckersState;
    expect(after.board[3][2]).toBeNull();
    expect(after.board[2][1]).toBe("l");
  });
});
