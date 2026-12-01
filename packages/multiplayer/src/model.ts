import type {
  AnyPlayerColor,
  ChinesePlayerCount,
  GameState,
  GameType,
} from "@arcade/games";

export type SeatToken = string;
export type LobbyCode = string;
export type SeatKind = "human" | "bot";
export type LobbyStatus = "waiting" | "playing" | "finished";

/**
 * A player slot. Bots are already modeled so a future AI driver can claim a
 * vacant seat and submit moves through the exact same reducer path as humans.
 */
export interface Seat {
  id: number;
  color: AnyPlayerColor;
  kind: SeatKind;
  /** Present for human seats only. Never exposed to other players. */
  token?: SeatToken;
  /** Humans stay "connected" while their socket is open; seats remain reserved on disconnect. */
  connected: boolean;
  name?: string;
  bot?: { strategy: string };
}

export interface Lobby {
  code: LobbyCode;
  game: GameType;
  playerCount?: ChinesePlayerCount;
  hostSeatId: number;
  seats: Seat[];
  status: LobbyStatus;
  state: GameState | null;
  /** Increments on every accepted game-state change; used to reject stale move submissions. */
  version: number;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}
