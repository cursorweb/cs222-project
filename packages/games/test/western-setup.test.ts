import { createGame, SIZE, LIGHT, PIECES, isDarkSquare } from "../src/index.js";

function cellsWith(board: (string | null)[][], value: string) {
  const found: [number, number][] = [];
  board.forEach((cells, row) => {
    cells.forEach((cell, col) => {
      if (cell === value) found.push([row, col]);
    });
  });
  return found;
}

describe("Western Checkers starting position", () => {
  const game = createGame("western-checkers");

  test("is an 8x8 board", () => {
    expect(game.board).toHaveLength(SIZE);
    game.board.forEach((row) => expect(row).toHaveLength(SIZE));
  });

  test("each side has 12 men and there are no kings", () => {
    expect(cellsWith(game.board, PIECES.DARK_MAN)).toHaveLength(12);
    expect(cellsWith(game.board, PIECES.LIGHT_MAN)).toHaveLength(12);
    expect(cellsWith(game.board, PIECES.DARK_KING)).toHaveLength(0);
    expect(cellsWith(game.board, PIECES.LIGHT_KING)).toHaveLength(0);
  });

  test("every piece is on a dark square", () => {
    [PIECES.DARK_MAN, PIECES.LIGHT_MAN].forEach((piece) => {
      cellsWith(game.board, piece).forEach(([row, col]) => {
        expect(isDarkSquare(row, col)).toBe(true);
      });
    });
  });

  test("dark fills rows 0-2, light fills rows 5-7, and rows 3-4 are empty", () => {
    cellsWith(game.board, PIECES.DARK_MAN).forEach(([row]) => expect(row).toBeLessThanOrEqual(2));
    cellsWith(game.board, PIECES.LIGHT_MAN).forEach(([row]) => expect(row).toBeGreaterThanOrEqual(5));
    expect(game.board[3].every((cell) => cell === null)).toBe(true);
    expect(game.board[4].every((cell) => cell === null)).toBe(true);
  });

  test("the bottom-left corner contains a light man", () => {
    expect(isDarkSquare(7, 0)).toBe(true);
    expect(game.board[7][0]).toBe(PIECES.LIGHT_MAN);
  });

  test("light moves first and the state uses the canonical game ID", () => {
    expect(game.turn).toBe(LIGHT);
    expect(game.type).toBe("western-checkers");
  });

  test("each game gets a fresh board", () => {
    const first = createGame("western");
    const second = createGame("western");
    first.board[3][0] = PIECES.DARK_MAN;
    expect(second.board[3][0]).toBeNull();
  });
});

describe("shared game factory", () => {
  test("rejects unknown game types", () => {
    expect(() => createGame("chess")).toThrow("Unknown game type");
  });

  test("creates a Chinese Checkers game", () => {
    const game = createGame("chinese-checkers");
    expect(game.type).toBe("chinese-checkers");
  });
});
