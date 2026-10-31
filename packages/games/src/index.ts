export type GameType = "western-checkers" | "chinese-checkers";
export type PlayerColor = "dark" | "light";
export type CheckersPiece = "d" | "D" | "l" | "L" | null;
export interface WesternCheckersState { type: "western-checkers"; board: CheckersPiece[][]; turn: PlayerColor; }
export function createWesternCheckersGame(): WesternCheckersState {
  const board: CheckersPiece[][] = Array.from({ length: 8 }, (_, row) => Array.from({ length: 8 }, (_, col) => {
    if ((row + col) % 2 !== 1) return null;
    if (row <= 2) return "l";
    if (row >= 5) return "d";
    return null;
  }));
  return { type: "western-checkers", board, turn: "dark" };
}
// Registered for the game selector; Chinese Checkers board geometry and rules are not implemented yet.
export function createChineseCheckersGame(): never { throw new Error("Chinese Checkers is not implemented yet"); }
export function createGame(type: GameType): WesternCheckersState {
  if (type === "western-checkers") return createWesternCheckersGame();
  return createChineseCheckersGame();
}
