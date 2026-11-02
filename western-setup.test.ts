import { createGame } from './index.js';
import { SIZE, DARK, PIECES, isDarkSquare, type Cell, type Piece } from './western.js';

function cellsWith(board: Cell[][], value: Piece): Array<[number, number]> {
  const found: Array<[number, number]> = [];
  board.forEach((cells, row) => {
    cells.forEach((cell, col) => {
      if (cell === value) found.push([row, col]);
    });
  });
  return found;
}

describe('western checkers starting position (W1)', () => {
  const game = createGame('western');

  test('is an 8x8 board', () => {
    expect(game.board).toHaveLength(SIZE);
    game.board.forEach((row) => expect(row).toHaveLength(SIZE));
  });

  test('each side has 12 men and there are no kings', () => {
    expect(cellsWith(game.board, PIECES.DARK_MAN)).toHaveLength(12);
    expect(cellsWith(game.board, PIECES.LIGHT_MAN)).toHaveLength(12);
    expect(cellsWith(game.board, PIECES.DARK_KING)).toHaveLength(0);
    expect(cellsWith(game.board, PIECES.LIGHT_KING)).toHaveLength(0);
  });

  test('every piece is on a dark square', () => {
    [PIECES.DARK_MAN, PIECES.LIGHT_MAN].forEach((piece) => {
      cellsWith(game.board, piece).forEach(([row, col]) => {
        expect(isDarkSquare(row, col)).toBe(true);
      });
    });
  });

  test('light fills rows 0-2, dark fills rows 5-7, rows 3-4 are empty', () => {
    cellsWith(game.board, PIECES.LIGHT_MAN).forEach(([row]) => {
      expect(row).toBeLessThanOrEqual(2);
    });
    cellsWith(game.board, PIECES.DARK_MAN).forEach(([row]) => {
      expect(row).toBeGreaterThanOrEqual(5);
    });
    expect(game.board[3].every((cell) => cell === null)).toBe(true);
    expect(game.board[4].every((cell) => cell === null)).toBe(true);
  });

  test('the bottom-left corner is a dark square with a dark man', () => {
    expect(isDarkSquare(7, 0)).toBe(true);
    expect(game.board[7][0]).toBe(PIECES.DARK_MAN);
  });

  test('dark moves first', () => {
    expect(game.turn).toBe(DARK);
    expect(game.type).toBe('western');
  });

  test('each call returns a fresh board', () => {
    const a = createGame('western');
    const b = createGame('western');
    a.board[3][0] = PIECES.DARK_MAN;
    expect(b.board[3][0]).toBeNull();
  });
});

describe('createGame', () => {
  test('rejects unknown game types', () => {
    expect(() => createGame('chess')).toThrow('Unknown game type');
  });

  test('chinese is not implemented yet', () => {
    expect(() => createGame('chinese')).toThrow('not implemented');
  });
});
