import { CHINESE_PLAYER_COUNTS } from "@arcade/games";
import type { GameMove, GameState, GameType, ChinesePlayerCount, AnyPlayerColor } from "@arcade/games";
import { isReaction, type ChatEntry, type Reaction } from "./chat.js";
import type { Lobby, LobbyStatus, SeatKind, SeatToken } from "./model.js";

export type LobbyErrorCode =
  | "invalid-message"
  | "lobby-full"
  | "not-in-lobby"
  | "token-mismatch"
  | "not-host"
  | "host-connected"
  | "game-not-started"
  | "game-already-started"
  | "not-enough-players"
  | "invalid-seat"
  | "seat-taken"
  | "seats-locked"
  | "invalid-player-count"
  | "occupied-seat"
  | "not-your-turn"
  | "stale-state"
  | "illegal-move"
  | "lobby-expired"
  | "chat-not-allowed"
  | "invalid-chat"
  | "rate-limited"
  | "unsupported";

export interface LobbyError {
  /** Socket token to receive the error, or null to broadcast to everyone. */
  token: SeatToken | null;
  code: LobbyErrorCode;
  message: string;
}

export interface SeatView {
  id: number;
  color: AnyPlayerColor;
  kind: SeatKind;
  occupied: boolean;
  connected: boolean;
  isHost: boolean;
  isYou: boolean;
  name?: string;
}

/** Public lobby snapshot. Contains no seat tokens. */
export interface LobbyView {
  code: string;
  game: GameType;
  playerCount?: ChinesePlayerCount;
  status: LobbyStatus;
  hostSeatId: number;
  seats: SeatView[];
  state: GameState | null;
  version: number;
  expiresAt: number;
  chat: ChatEntry[];
}

export interface CreateLobbyRequest {
  game: GameType;
  playerCount?: ChinesePlayerCount;
}

export function isCreateLobbyRequest(value: unknown): value is CreateLobbyRequest {
  if (typeof value !== "object" || value === null) return false;
  const request = value as Record<string, unknown>;
  if (request.game !== "western-checkers" && request.game !== "chinese-checkers") return false;
  if (request.playerCount === undefined) return true;
  return typeof request.playerCount === "number"
    && CHINESE_PLAYER_COUNTS.includes(request.playerCount as ChinesePlayerCount);
}

export type ClientMessage =
  | { type: "join"; token: SeatToken; name?: string; seatId?: number }
  | { type: "move"; token: SeatToken; move: GameMove; expectedVersion: number }
  | { type: "end-turn"; token: SeatToken; expectedVersion: number }
  | { type: "start"; token: SeatToken }
  | { type: "restart"; token: SeatToken }
  | { type: "leave"; token: SeatToken }
  | { type: "claim-host"; token: SeatToken }
  | { type: "set-player-count"; token: SeatToken; playerCount: ChinesePlayerCount }
  | { type: "add-bot"; token: SeatToken; seatId: number; strategy?: string }
  | { type: "chat"; token: SeatToken; text: string }
  | { type: "react"; token: SeatToken; reaction: Reaction };

/** Internal actions produced by the transport, not sent by clients. */
export type SystemAction = { type: "disconnect"; token: SeatToken };

export type LobbyAction = ClientMessage | SystemAction;

/**
 * A one-off event pushed to every socket. Reactions pop over a player card and
 * fade; chat entries are appended without rebroadcasting a full snapshot.
 * `seatId` is null for a spectator's reaction.
 */
export type LobbyEvent =
  | { type: "reaction"; reaction: Reaction; seatId: number | null }
  | { type: "chat"; entry: ChatEntry };

export type ServerMessage =
  | { type: "lobby"; lobby: LobbyView }
  | { type: "error"; code: LobbyErrorCode; message: string }
  | LobbyEvent;

export interface ReduceResult {
  lobby: Lobby;
  errors: LobbyError[];
  changed: boolean;
  /** Events to broadcast right away, whether or not the lobby changed. */
  events?: LobbyEvent[];
  /**
   * False when a change should be broadcast but never written to storage, e.g.
   * chat. Undefined means persist. Chat history is deliberately ephemeral.
   */
  persist?: boolean;
  /** False to skip the full lobby snapshot (chat sends a small event instead). */
  broadcast?: boolean;
}

function isPosition(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const position = value as Record<string, unknown>;
  return typeof position.row === "number" && typeof position.col === "number";
}

function isGameMove(value: unknown): value is GameMove {
  if (typeof value !== "object" || value === null) return false;
  const move = value as Record<string, unknown>;
  const numeric = typeof move.from === "number" && typeof move.to === "number";
  const positional = isPosition(move.from) && isPosition(move.to);
  const pathOk = move.path === undefined
    || (Array.isArray(move.path) && move.path.every((id) => typeof id === "number"));
  return (numeric || positional) && pathOk;
}

export function isClientMessage(value: unknown): value is ClientMessage {
  if (typeof value !== "object" || value === null) return false;
  const message = value as Record<string, unknown>;
  const validName = message.name === undefined || typeof message.name === "string";
  const validSeatId = message.seatId === undefined
    || (typeof message.seatId === "number" && Number.isInteger(message.seatId));
  switch (message.type) {
    case "join":
      return typeof message.token === "string" && validName && validSeatId;
    case "move":
      return typeof message.token === "string"
        && typeof message.expectedVersion === "number"
        && Number.isInteger(message.expectedVersion)
        && isGameMove(message.move);
    case "end-turn":
      return typeof message.token === "string"
        && typeof message.expectedVersion === "number"
        && Number.isInteger(message.expectedVersion);
    case "start":
    case "restart":
    case "leave":
    case "claim-host":
      return typeof message.token === "string";
    case "set-player-count":
      return typeof message.token === "string"
        && typeof message.playerCount === "number"
        && CHINESE_PLAYER_COUNTS.includes(message.playerCount as ChinesePlayerCount);
    case "add-bot":
      return typeof message.token === "string"
        && typeof message.seatId === "number"
        && (message.strategy === undefined || typeof message.strategy === "string");
    case "chat":
      // Length is checked properly by normalizeChatText; this just bounds the payload.
      return typeof message.token === "string"
        && typeof message.text === "string"
        && message.text.length <= 2_000;
    case "react":
      return typeof message.token === "string" && isReaction(message.reaction);
    default:
      return false;
  }
}
