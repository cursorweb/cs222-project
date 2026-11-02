// Western (American) checkers rules.
// W1: board model and starting position.
//
// Board: 8x8 array, board[row][col]. Row 0 is the top (light's side),
// row 7 is the bottom (dark's side). Only dark squares are used; a square
// is dark when (row + col) is odd, so the bottom-left corner (7, 0) is dark.
//
// Cell values:
//   null  empty square
//   'd'   dark man      'D'  dark king
//   'l'   light man     'L'  light king

export const SIZE = 8;
export const DARK = 'dark';
export const LIGHT = 'light';

export const PIECES = Object.freeze({
  DARK_MAN: 'd',
  DARK_KING: 'D',
  LIGHT_MAN: 'l',
  LIGHT_KING: 'L',
} as const);

export type Piece = (typeof PIECES)[keyof typeof PIECES];
export type Cell = Piece | null;
export type Player = typeof DARK | typeof LIGHT;

export interface WesternGame {
  type: 'western';
  board: Cell[][];
  turn: Player;
}

export function isDarkSquare(row: number, col: number): boolean {
  return (row + col) % 2 === 1;
}

export function createWesternGame(): WesternGame {
  const board: Cell[][] = [];
  for (let row = 0; row < SIZE; row += 1) {
    const cells: Cell[] = [];
    for (let col = 0; col < SIZE; col += 1) {
      let cell: Cell = null;
      if (isDarkSquare(row, col)) {
        if (row <= 2) cell = PIECES.LIGHT_MAN;
        else if (row >= 5) cell = PIECES.DARK_MAN;
      }
      cells.push(cell);
    }
    board.push(cells);
  }

  return {
    type: 'western',
    board,
    turn: DARK, // dark moves first (W1)
  };
}
