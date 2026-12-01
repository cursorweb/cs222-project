import {
  applyChineseCheckersMove,
  createChineseCheckersGame,
  getChineseCheckersLegalMoves,
  type ChineseCheckersMove,
  type ChineseCheckersState,
  type ChinesePlayerColor,
} from "./chinese.js";

export * from "./chinese.js";

export type GameType = "western-checkers" | "chinese-checkers";
export type PlayerColor = "dark" | "light";
export type CheckersPiece = "d" | "D" | "l" | "L" | null;

export const SIZE = 8;
export const DARK: PlayerColor = "dark";
export const LIGHT: PlayerColor = "light";
export const PIECES = Object.freeze({
  DARK_MAN: "d" as const,
  DARK_KING: "D" as const,
  LIGHT_MAN: "l" as const,
  LIGHT_KING: "L" as const,
});

export interface Position {
  row: number;
  col: number;
}

export interface CheckersMove {
  from: Position;
  to: Position;
  capture?: Position;
}

export interface WesternMoveTrace {
  from: Position;
  to: Position;
  /** Every tile visited after the origin, in order: captures and landings. */
  path: Position[];
}

export interface WesternCheckersState {
  type: "western-checkers";
  board: CheckersPiece[][];
  turn: PlayerColor;
  /** Set when a capturing piece must continue jumping before the turn changes. */
  continuation?: Position;
  /** Full trace of the most recently applied move sequence. */
  lastMove?: WesternMoveTrace;
  winner?: PlayerColor;
}

const BOARD_SIZE = SIZE;
const DIRECTIONS = [-1, 1] as const;
const inBounds = ({ row, col }: Position) =>
  row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
const samePosition = (a: Position, b: Position) => a.row === b.row && a.col === b.col;
const otherPlayer = (player: PlayerColor): PlayerColor => player === DARK ? LIGHT : DARK;

export function isDarkSquare(row: number, col: number): boolean {
  return (row + col) % 2 === 1;
}

function pieceOwner(piece: CheckersPiece): PlayerColor | null {
  if (piece === PIECES.DARK_MAN || piece === PIECES.DARK_KING) return DARK;
  if (piece === PIECES.LIGHT_MAN || piece === PIECES.LIGHT_KING) return LIGHT;
  return null;
}

function isKing(piece: CheckersPiece): boolean {
  return piece === PIECES.DARK_KING || piece === PIECES.LIGHT_KING;
}

function forwardDirection(player: PlayerColor): number {
  return player === DARK ? 1 : -1;
}

function movementDirections(piece: Exclude<CheckersPiece, null>, player: PlayerColor): number[] {
  return isKing(piece) ? [...DIRECTIONS] : [forwardDirection(player)];
}

function capturesFrom(board: CheckersPiece[][], from: Position, player: PlayerColor): CheckersMove[] {
  const piece = board[from.row]?.[from.col];
  if (pieceOwner(piece ?? null) !== player || piece === null || piece === undefined) return [];
  const moves: CheckersMove[] = [];
  for (const dr of movementDirections(piece, player)) {
    for (const dc of DIRECTIONS) {
      const captured = { row: from.row + dr, col: from.col + dc };
      const to = { row: from.row + dr * 2, col: from.col + dc * 2 };
      if (inBounds(captured) && inBounds(to)
        && pieceOwner(board[captured.row][captured.col]) === otherPlayer(player)
        && board[to.row][to.col] === null) {
        moves.push({ from, to, capture: captured });
      }
    }
  }
  return moves;
}

function movesFrom(board: CheckersPiece[][], from: Position, player: PlayerColor): CheckersMove[] {
  const piece = board[from.row]?.[from.col];
  if (pieceOwner(piece ?? null) !== player || piece === null || piece === undefined) return [];
  const moves: CheckersMove[] = [];
  for (const dr of movementDirections(piece, player)) {
    for (const dc of DIRECTIONS) {
      const to = { row: from.row + dr, col: from.col + dc };
      if (inBounds(to) && board[to.row][to.col] === null) moves.push({ from, to });
    }
  }
  return moves;
}

export function createWesternCheckersGame(): WesternCheckersState {
  const board: CheckersPiece[][] = Array.from({ length: BOARD_SIZE }, (_, row) =>
    Array.from({ length: BOARD_SIZE }, (_, col) => {
      if (!isDarkSquare(row, col)) return null;
      if (row <= 2) return PIECES.DARK_MAN;
      if (row >= 5) return PIECES.LIGHT_MAN;
      return null;
    }),
  );
  return { type: "western-checkers", board, turn: LIGHT };
}

/** Returns the legal moves for the current player, enforcing compulsory captures. */
export function getLegalMoves(state: WesternCheckersState, from?: Position): CheckersMove[] {
  if (state.winner) return [];
  if (state.continuation) {
    if (from && !samePosition(from, state.continuation)) return [];
    return capturesFrom(state.board, state.continuation, state.turn);
  }

  const positions = state.board.flatMap((row, rowIndex) =>
    row.map((piece, colIndex) => pieceOwner(piece) === state.turn ? { row: rowIndex, col: colIndex } : null)
      .filter((position): position is Position => position !== null),
  );
  const captures = positions.flatMap((position) => capturesFrom(state.board, position, state.turn));
  const availableMoves = captures.length > 0
    ? captures
    : positions.flatMap((position) => movesFrom(state.board, position, state.turn));
  return from ? availableMoves.filter((move) => samePosition(move.from, from)) : availableMoves;
}

/** Applies a legal move immutably, promoting pieces and updating turn/game status. */
export function applyCheckersMove(state: WesternCheckersState, move: CheckersMove): WesternCheckersState {
  const legalMove = getLegalMoves(state, move.from).find((candidate) => samePosition(candidate.to, move.to));
  if (!legalMove) throw new Error("Illegal Checkers move");

  const board = state.board.map((row) => [...row]);
  let piece = board[legalMove.from.row][legalMove.from.col];
  if (!piece) throw new Error("No piece at the move origin");
  board[legalMove.from.row][legalMove.from.col] = null;
  board[legalMove.to.row][legalMove.to.col] = piece;
  if (legalMove.capture) board[legalMove.capture.row][legalMove.capture.col] = null;

  const promoted = (piece === PIECES.DARK_MAN && legalMove.to.row === BOARD_SIZE - 1)
    || (piece === PIECES.LIGHT_MAN && legalMove.to.row === 0);
  if (promoted) piece = piece === PIECES.DARK_MAN ? PIECES.DARK_KING : PIECES.LIGHT_KING;
  board[legalMove.to.row][legalMove.to.col] = piece;

  const movePath = [
    ...(state.continuation && samePosition(state.continuation, legalMove.from) ? state.lastMove?.path ?? [] : []),
    ...(legalMove.capture ? [legalMove.capture] : []),
    legalMove.to,
  ];
  const traceFrom = state.continuation && samePosition(state.continuation, legalMove.from) && state.lastMove
    ? state.lastMove.from
    : legalMove.from;
  const nextState: WesternCheckersState = {
    type: "western-checkers",
    board,
    turn: state.turn,
    lastMove: { from: traceFrom, to: legalMove.to, path: movePath },
  };
  const followUpCaptures = legalMove.capture && !promoted
    ? capturesFrom(board, legalMove.to, state.turn)
    : [];

  if (followUpCaptures.length > 0) {
    nextState.continuation = legalMove.to;
  } else {
    nextState.turn = otherPlayer(state.turn);
  }

  const opponent = otherPlayer(nextState.turn);
  const opponentHasPiece = board.some((row) => row.some((square) => pieceOwner(square) === opponent));
  if (!opponentHasPiece || getLegalMoves(nextState).length === 0) nextState.winner = state.turn;
  return nextState;
}

/** Compatibility alias for the earlier Checkers prototype; game state stays canonical. */
export const createWesternGame = createWesternCheckersGame;

/** Shared factory; legacy short names resolve to the canonical game identifiers. */
export function createGame(type: "western-checkers" | "western"): WesternCheckersState;
export function createGame(type: "chinese-checkers" | "chinese"): ChineseCheckersState;
export function createGame(type: string): WesternCheckersState | ChineseCheckersState;
export function createGame(type: string): WesternCheckersState | ChineseCheckersState {
  if (type === "western-checkers" || type === "western") return createWesternCheckersGame();
  if (type === "chinese-checkers" || type === "chinese") return createChineseCheckersGame();
  throw new Error(`Unknown game type: ${type}`);
}

/** Any color that can appear in either game, including the four extra Chinese Checkers colors. */
export type AnyPlayerColor = PlayerColor | ChinesePlayerColor;
export type GameState = WesternCheckersState | ChineseCheckersState;
export type GameMove = CheckersMove | ChineseCheckersMove;

/** Creates a fresh state for a game type, honoring the player count for Chinese Checkers. */
export function createGameWithOptions(
  type: GameType,
  playerCount?: import("./chinese.js").ChinesePlayerCount,
): GameState {
  if (type === "western-checkers") return createWesternCheckersGame();
  return createChineseCheckersGame(playerCount ?? 2);
}

export function getGameLegalMoves(state: WesternCheckersState, from?: Position): CheckersMove[];
export function getGameLegalMoves(state: ChineseCheckersState, from?: number): ChineseCheckersMove[];
export function getGameLegalMoves(state: GameState, from?: Position | number): GameMove[];
export function getGameLegalMoves(state: GameState, from?: Position | number): GameMove[] {
  if (state.type === "western-checkers") {
    return getLegalMoves(state, typeof from === "number" ? undefined : from);
  }
  return getChineseCheckersLegalMoves(state, typeof from === "number" ? from : undefined);
}

/** Generic move dispatcher used by the multiplayer server and the client's shared UI path. */
export function applyGameMove(state: WesternCheckersState, move: CheckersMove): WesternCheckersState;
export function applyGameMove(state: ChineseCheckersState, move: ChineseCheckersMove): ChineseCheckersState;
export function applyGameMove(state: GameState, move: GameMove): GameState;
export function applyGameMove(state: GameState, move: GameMove): GameState {
  if (state.type === "western-checkers") {
    if (typeof move.to === "number") throw new Error("Move does not match game type");
    return applyCheckersMove(state, move as CheckersMove);
  }
  if (typeof move.to !== "number") throw new Error("Move does not match game type");
  return applyChineseCheckersMove(state, move as ChineseCheckersMove);
}