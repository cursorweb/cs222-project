import {
  PIECES,
  applyCheckersMove,
  getLegalMoves,
  type CheckersPiece,
  type PlayerColor,
  type WesternCheckersState,
} from "../src/index.js";

function emptyBoard(): CheckersPiece[][] {
  return Array.from({ length: 8 }, () => Array<CheckersPiece>(8).fill(null));
}

function stateWith(board: CheckersPiece[][], turn: PlayerColor): WesternCheckersState {
  return { type: "western-checkers", board, turn };
}

describe("Western Checkers rules", () => {
  test("a light man promotes to a king on the top row", () => {
    const board = emptyBoard();
    board[1][0] = PIECES.LIGHT_MAN;

    const next = applyCheckersMove(stateWith(board, "light"), {
      from: { row: 1, col: 0 },
      to: { row: 0, col: 1 },
    });

    expect(next.board[0][1]).toBe(PIECES.LIGHT_KING);
    expect(next.winner).toBe("light");
  });

  test("a dark man promotes to a king on the bottom row", () => {
    const board = emptyBoard();
    board[6][1] = PIECES.DARK_MAN;

    const next = applyCheckersMove(stateWith(board, "dark"), {
      from: { row: 6, col: 1 },
      to: { row: 7, col: 0 },
    });

    expect(next.board[7][0]).toBe(PIECES.DARK_KING);
    expect(next.winner).toBe("dark");
  });

  test("a king can move in all four diagonal directions", () => {
    const board = emptyBoard();
    board[4][3] = PIECES.LIGHT_KING;

    const moves = getLegalMoves(stateWith(board, "light"), { row: 4, col: 3 });
    expect(moves).toHaveLength(4);
  });

  test("captures are compulsory", () => {
    const board = emptyBoard();
    board[4][3] = PIECES.LIGHT_MAN;
    board[3][4] = PIECES.DARK_MAN;

    const moves = getLegalMoves(stateWith(board, "light"));

    expect(moves).toHaveLength(1);
    expect(moves[0].capture).toEqual({ row: 3, col: 4 });
    expect(moves[0].to).toEqual({ row: 2, col: 5 });
  });
});
