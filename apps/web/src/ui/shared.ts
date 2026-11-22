import type { ChinesePlayerColor, PlayerColor, Position } from "@arcade/games";

export type DisplayPlayerColor = PlayerColor | ChinesePlayerColor;

export const playerName = (color: DisplayPlayerColor) => color.charAt(0).toUpperCase() + color.slice(1);

export const samePosition = (a: Position, b: Position) => a.row === b.row && a.col === b.col;

export const squareName = ({ row, col }: Position) => `${String.fromCharCode(97 + col)}${8 - row}`;
