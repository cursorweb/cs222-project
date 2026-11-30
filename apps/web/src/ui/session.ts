import type {
  CheckersMove,
  ChineseCheckersMove,
  ChinesePlayerCount,
  GameState,
  GameType,
  Position,
} from "@arcade/games";
import type { LobbyView, SeatView } from "@arcade/multiplayer";
import type { DisplayPlayerColor } from "./shared";

export interface PlayerSeat {
  /** Seat id in the lobby; local games number seats in turn order. */
  id: number;
  color: DisplayPlayerColor;
  occupied: boolean;
  connected: boolean;
  isYou: boolean;
  isHost: boolean;
  name?: string;
}

/** The common surface both local play and multiplayer feed into the UI. */
export interface GameSession {
  mode: "local" | "online";
  status: "local" | "connecting" | "waiting" | "playing" | "finished" | "error";
  selectedGame: GameType;
  playerCount: ChinesePlayerCount;
  state: GameState;
  seats: PlayerSeat[];
  turn: DisplayPlayerColor;
  winner?: DisplayPlayerColor;
  canInteract: boolean;
  canSelectGame: boolean;
  canChangePlayerCount: boolean;
  canRestart: boolean;
  showLobby: boolean;
  notice?: string;
  lobby: LobbyView | null;
  you: SeatView | null;
  westernSelected: Position | null;
  chineseSelected: number | null;
  westernTargets: CheckersMove[];
  chineseTargets: ChineseCheckersMove[];
  onSelectGame(game: GameType): void;
  onCyclePlayerCount(): void;
  onSquare(position: Position): void;
  onHole(id: number): void;
  onNewGame(): void;
  onStart(): void;
  onClaimHost(): void;
  onLeave(): void;
}

export function seatsFromColors(colors: readonly DisplayPlayerColor[]): PlayerSeat[] {
  return colors.map((color, id) => ({
    id,
    color,
    occupied: true,
    connected: true,
    isYou: false,
    isHost: false,
  }));
}
