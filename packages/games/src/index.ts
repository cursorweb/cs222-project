export type GameType = "western-checkers" | "chinese-checkers";
export type PlayerColor = "dark" | "light";
export type CheckersPiece = "d" | "D" | "l" | "L" | null;

export interface Position {
  row: number;
  col: number;
}

export interface CheckersMove {
  from: Position;
  to: Position;
  capture?: Position;
}

export interface WesternCheckersState {
  type: "western-checkers";
  board: CheckersPiece[][];
  turn: PlayerColor;
  /** Set when a capturing piece must continue jumping before the turn changes. */
  continuation?: Position;
  winner?: PlayerColor;
}

const BOARD_SIZE = 8;
const DIRECTIONS = [-1, 1] as const;
const inBounds = ({ row, col }: Position) =>
  row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
const samePosition = (a: Position, b: Position) => a.row === b.row && a.col === b.col;
const otherPlayer = (player: PlayerColor): PlayerColor => player === "dark" ? "light" : "dark";

function pieceOwner(piece: CheckersPiece): PlayerColor | null {
  if (piece === "d" || piece === "D") return "dark";
  if (piece === "l" || piece === "L") return "light";
  return null;
}

function isKing(piece: CheckersPiece): boolean {
  return piece === "D" || piece === "L";
}

function forwardDirection(player: PlayerColor): number {
  return player === "dark" ? -1 : 1;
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
      if ((row + col) % 2 !== 1) return null;
      if (row <= 2) return "l";
      if (row >= 5) return "d";
      return null;
    }),
  );
  return { type: "western-checkers", board, turn: "dark" };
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

  const promoted = (piece === "d" && legalMove.to.row === 0) || (piece === "l" && legalMove.to.row === BOARD_SIZE - 1);
  if (promoted) piece = piece === "d" ? "D" : "L";
  board[legalMove.to.row][legalMove.to.col] = piece;

  const nextState: WesternCheckersState = {
    type: "western-checkers",
    board,
    turn: state.turn,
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

// Registered for the game selector; Chinese Checkers board geometry and rules are not implemented yet.
export function createChineseCheckersGame(): never {
  throw new Error("Chinese Checkers is not implemented yet");
}

export function createGame(type: GameType): WesternCheckersState {
  if (type === "western-checkers") return createWesternCheckersGame();
  return createChineseCheckersGame();
}
