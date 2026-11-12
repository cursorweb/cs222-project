import {
  applyCheckersMove,
  createWesternCheckersGame,
  getLegalMoves,
  isDarkSquare,
  type CheckersMove,
  type CheckersPiece,
  type PlayerColor,
  type Position,
  type WesternCheckersState,
} from "../src/index.js";

// Builds a position from 8 strings, one per row (row 0 first).
// "." is an empty square; d/D are dark men/kings, l/L are light men/kings.
function position(rows: string[], turn: PlayerColor = "dark"): WesternCheckersState {
  const board = rows.map((line) => [...line].map((ch) => (ch === "." ? null : ch) as CheckersPiece));
  return { type: "western-checkers", board, turn };
}

const at = (row: number, col: number): Position => ({ row, col });
const move = (from: Position, to: Position): CheckersMove => ({ from, to });

// Short form of a move, e.g. "5,0>4,1", so tests can compare sorted lists.
const name = (m: CheckersMove) => `${m.from.row},${m.from.col}>${m.to.row},${m.to.col}`;
const names = (moves: CheckersMove[]) => moves.map(name).sort();

const pieceCount = (state: WesternCheckersState) => state.board.flat().filter((cell) => cell !== null).length;

describe("steps (W3)", () => {
  test("dark has 7 opening moves, all one square forward from row 5", () => {
    const moves = getLegalMoves(createWesternCheckersGame());
    expect(moves).toHaveLength(7);
    moves.forEach((m) => {
      expect(m.from.row).toBe(5);
      expect(m.to.row).toBe(4);
      expect(m.capture).toBeUndefined();
    });
  });

  test("a dark man steps diagonally forward (up) only", () => {
    const state = position([
      "........",
      "........",
      "........",
      "........",
      "...d....",
      "........",
      "........",
      "l.......",
    ]);
    expect(names(getLegalMoves(state))).toEqual(["4,3>3,2", "4,3>3,4"]);
  });

  test("a light man steps diagonally forward (down) only", () => {
    const state = position([
      "..l.....",
      "........",
      "........",
      "........",
      "........",
      "........",
      "........",
      ".......d",
    ], "light");
    expect(names(getLegalMoves(state))).toEqual(["0,2>1,1", "0,2>1,3"]);
  });

  test("a man on the edge has one direction, and its own pieces block it", () => {
    const state = position([
      "........",
      "........",
      "........",
      "........",
      ".d......",
      "d.d.....",
      "........",
      "l.......",
    ]);
    expect(getLegalMoves(state, at(5, 0))).toEqual([]);
    expect(names(getLegalMoves(state, at(5, 2)))).toEqual(["5,2>4,3"]);
  });

  test("a step moves the piece, passes the turn, and leaves the old state alone", () => {
    const start = createWesternCheckersGame();
    const next = applyCheckersMove(start, move(at(5, 0), at(4, 1)));
    expect(next.board[5][0]).toBeNull();
    expect(next.board[4][1]).toBe("d");
    expect(next.turn).toBe("light");
    expect(start.board[5][0]).toBe("d");
    expect(start.turn).toBe("dark");
  });

  test("light can answer dark's first move", () => {
    const afterDark = applyCheckersMove(createWesternCheckersGame(), move(at(5, 0), at(4, 1)));
    const moves = getLegalMoves(afterDark);
    expect(moves).toHaveLength(7);
    moves.forEach((m) => expect(m.from.row).toBe(2));
  });
});

describe("single captures (W3)", () => {
  test("a capture jumps the opponent piece and removes it", () => {
    const state = position([
      "........",
      "........",
      "........",
      "..l.....",
      "...d....",
      "........",
      "........",
      "......l.",
    ]);
    const moves = getLegalMoves(state);
    expect(names(moves)).toEqual(["4,3>2,1"]);
    expect(moves[0].capture).toEqual(at(3, 2));

    const next = applyCheckersMove(state, moves[0]);
    expect(next.board[4][3]).toBeNull();
    expect(next.board[3][2]).toBeNull();
    expect(next.board[2][1]).toBe("d");
    expect(next.turn).toBe("light");
  });

  test("men cannot capture backward", () => {
    const state = position([
      "........",
      "........",
      "........",
      "...d....",
      "..l.....",
      "........",
      "........",
      "......l.",
    ]);
    expect(getLegalMoves(state).every((m) => m.capture === undefined)).toBe(true);
  });

  test("you cannot jump your own piece", () => {
    const state = position([
      "........",
      "........",
      "........",
      "..d.....",
      "...d....",
      "........",
      "........",
      "......l.",
    ]);
    expect(getLegalMoves(state).every((m) => m.capture === undefined)).toBe(true);
  });

  test("a jump cannot land on an occupied square or off the board", () => {
    const state = position([
      "........",
      "........",
      ".l......",
      "l.l.....",
      ".d......",
      "........",
      "........",
      "........",
    ]);
    // Over 3,0 would land off the board; over 3,2 lands on the empty 2,3.
    expect(names(getLegalMoves(state))).toEqual(["4,1>2,3"]);
  });
});

describe("forced capture (W4)", () => {
  const state = position([
    "........",
    "........",
    "........",
    "..l.....",
    "...d....",
    "......d.",
    "........",
    "......l.",
  ]);

  test("when a capture exists, plain steps are not offered", () => {
    expect(names(getLegalMoves(state))).toEqual(["4,3>2,1"]);
    expect(getLegalMoves(state, at(5, 6))).toEqual([]);
  });

  test("a plain step is rejected while a capture is available", () => {
    expect(() => applyCheckersMove(state, move(at(5, 6), at(4, 7)))).toThrow("Illegal Checkers move");
  });

  test("when several captures exist, the player may choose any of them", () => {
    const twoCaptures = position([
      "........",
      "........",
      "........",
      "........",
      ".l.l....",
      "..d.....",
      "........",
      "......l.",
    ]);
    expect(names(getLegalMoves(twoCaptures))).toEqual(["5,2>3,0", "5,2>3,4"]);
  });
});

describe("multi-jumps (W5)", () => {
  const start = position([
    "........",
    "........",
    "...l....",
    "........",
    ".l......",
    "d.....d.",
    "........",
    ".......l",
  ]);

  test("after a capture, the same piece must keep jumping and the turn stays", () => {
    const mid = applyCheckersMove(start, move(at(5, 0), at(3, 2)));
    expect(mid.turn).toBe("dark");
    expect(mid.continuation).toEqual(at(3, 2));
    expect(mid.board[4][1]).toBeNull();
    // Only the jumping piece may move, and only by capturing again.
    expect(names(getLegalMoves(mid))).toEqual(["3,2>1,4"]);
    expect(getLegalMoves(mid, at(5, 6))).toEqual([]);
    expect(() => applyCheckersMove(mid, move(at(5, 6), at(4, 5)))).toThrow("Illegal Checkers move");
  });

  test("finishing the chain removes both pieces and passes the turn", () => {
    const mid = applyCheckersMove(start, move(at(5, 0), at(3, 2)));
    const end = applyCheckersMove(mid, move(at(3, 2), at(1, 4)));
    expect(end.board[2][3]).toBeNull();
    expect(end.board[1][4]).toBe("d");
    expect(end.turn).toBe("light");
    expect(end.continuation).toBeUndefined();
    expect(pieceCount(start) - pieceCount(end)).toBe(2);
  });

  test("a triple jump continues until no capture is left", () => {
    const triple = position([
      "........",
      "..l.....",
      "........",
      "..l.....",
      "........",
      "..l.....",
      ".d......",
      "......l.",
    ]);
    let state = applyCheckersMove(triple, move(at(6, 1), at(4, 3)));
    expect(state.continuation).toEqual(at(4, 3));
    state = applyCheckersMove(state, move(at(4, 3), at(2, 1)));
    expect(state.continuation).toEqual(at(2, 1));
    state = applyCheckersMove(state, move(at(2, 1), at(0, 3)));
    expect(state.continuation).toBeUndefined();
    expect(state.turn).toBe("light");
    expect(state.board[0][3]).toBe("D");
  });
});

describe("kings (W6)", () => {
  test("a dark man reaching row 0 is crowned", () => {
    const state = position([
      "........",
      "..d.....",
      "........",
      "........",
      "........",
      "........",
      "........",
      "......l.",
    ]);
    expect(applyCheckersMove(state, move(at(1, 2), at(0, 1))).board[0][1]).toBe("D");
  });

  test("a light man reaching row 7 is crowned", () => {
    const state = position([
      "D.......",
      "........",
      "........",
      "........",
      "........",
      "........",
      ".l......",
      "........",
    ], "light");
    expect(applyCheckersMove(state, move(at(6, 1), at(7, 0))).board[7][0]).toBe("L");
  });

  test("being crowned by a capture ends the turn, even if a king could jump again", () => {
    const state = position([
      "........",
      "..l.l...",
      ".d......",
      "........",
      "........",
      "........",
      "........",
      ".......l",
    ]);
    const next = applyCheckersMove(state, move(at(2, 1), at(0, 3)));
    expect(next.board[0][3]).toBe("D");
    expect(next.board[1][4]).toBe("l");
    expect(next.continuation).toBeUndefined();
    expect(next.turn).toBe("light");
  });

  test("a piece that was already a king keeps jumping from the far row", () => {
    const state = position([
      "........",
      "..l.l...",
      ".D......",
      "........",
      "........",
      "........",
      "........",
      ".......l",
    ]);
    const next = applyCheckersMove(state, move(at(2, 1), at(0, 3)));
    expect(next.continuation).toEqual(at(0, 3));
    expect(names(getLegalMoves(next))).toEqual(["0,3>2,5"]);
  });

  test("kings step in all four directions", () => {
    const state = position([
      "........",
      "........",
      "........",
      "........",
      "...D....",
      "........",
      "........",
      "l.......",
    ]);
    expect(names(getLegalMoves(state))).toEqual(["4,3>3,2", "4,3>3,4", "4,3>5,2", "4,3>5,4"]);
  });

  test("kings capture backward", () => {
    const state = position([
      "........",
      "........",
      "........",
      "...D....",
      "..l.....",
      "........",
      "........",
      ".......l",
    ]);
    expect(names(getLegalMoves(state))).toEqual(["3,3>5,1"]);
  });

  test("a king cannot jump the same piece back and forth", () => {
    const state = position([
      "........",
      "........",
      "........",
      "....l...",
      "...D....",
      "........",
      "........",
      ".......l",
    ]);
    const next = applyCheckersMove(state, move(at(4, 3), at(2, 5)));
    expect(next.board[3][4]).toBeNull();
    expect(next.continuation).toBeUndefined();
    expect(next.turn).toBe("light");
  });
});

describe("winning (W7)", () => {
  test("capturing the last opponent piece wins", () => {
    const state = position([
      "........",
      "........",
      "........",
      "..l.....",
      "...d....",
      "........",
      "........",
      "........",
    ]);
    const next = applyCheckersMove(state, move(at(4, 3), at(2, 1)));
    expect(next.winner).toBe("dark");
    expect(getLegalMoves(next)).toEqual([]);
    expect(() => applyCheckersMove(next, move(at(2, 1), at(1, 0)))).toThrow("Illegal Checkers move");
  });

  test("a player whose pieces are all blocked loses as soon as it is their turn", () => {
    // Light's only man, on 6,1, can step to 7,0 or 7,2, but dark men fill
    // both, and jumping them would leave the board. Dark men on 5,0 and 5,2
    // stop dark from capturing it (the landing squares are taken).
    const state = position([
      "........",
      "........",
      "........",
      "........",
      "...d....",
      "d.d.....",
      ".l......",
      "d.d.....",
    ]);
    const next = applyCheckersMove(state, move(at(4, 3), at(3, 2)));
    expect(next.turn).toBe("light");
    expect(getLegalMoves(next)).toEqual([]);
    expect(next.winner).toBe("dark");
  });

  test("the game is not over while both sides can move", () => {
    const next = applyCheckersMove(createWesternCheckersGame(), move(at(5, 0), at(4, 1)));
    expect(next.winner).toBeUndefined();
  });
});

describe("move validation", () => {
  const start = createWesternCheckersGame();

  test("rejects moving the opponent's piece", () => {
    expect(() => applyCheckersMove(start, move(at(2, 1), at(3, 0)))).toThrow("Illegal Checkers move");
  });

  test("rejects light squares, two-square steps and empty origins", () => {
    expect(() => applyCheckersMove(start, move(at(5, 0), at(4, 0)))).toThrow("Illegal Checkers move");
    expect(() => applyCheckersMove(start, move(at(5, 0), at(3, 2)))).toThrow("Illegal Checkers move");
    expect(() => applyCheckersMove(start, move(at(4, 1), at(3, 2)))).toThrow("Illegal Checkers move");
  });

  test("random games never break the rules", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let game = 0; game < 20; game += 1) {
      let state = createWesternCheckersGame();
      for (let ply = 0; ply < 300 && !state.winner; ply += 1) {
        const moves = getLegalMoves(state);
        expect(moves.length).toBeGreaterThan(0);
        // Forced capture: if any move captures, every offered move captures.
        const captures = moves.filter((m) => m.capture);
        if (captures.length > 0) expect(captures).toHaveLength(moves.length);

        const chosen = moves[Math.floor(random() * moves.length)];
        const next = applyCheckersMove(state, chosen);
        expect(pieceCount(state) - pieceCount(next)).toBe(chosen.capture ? 1 : 0);
        next.board.forEach((cells, row) => cells.forEach((cell, col) => {
          if (cell !== null) expect(isDarkSquare(row, col)).toBe(true);
        }));
        // The turn only stays with the same player in the middle of a multi-jump.
        if (next.turn === state.turn && !next.winner) expect(next.continuation).toEqual(chosen.to);
        state = next;
      }
    }
  });
});
