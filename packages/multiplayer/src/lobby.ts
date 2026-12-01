import {
  CHINESE_PLAYER_COUNTS,
  applyGameMove,
  createGameWithOptions,
  getChineseCheckersPlayers,
  type AnyPlayerColor,
  type ChinesePlayerColor,
  type ChinesePlayerCount,
  type GameState,
  type GameType,
  type PlayerColor,
} from "@arcade/games";
import {
  CHAT_HISTORY_LIMIT,
  isReaction,
  normalizeChatText,
  type ChatEntry,
} from "./chat.js";
import type { Lobby, Seat, SeatToken } from "./model.js";
import type { LobbyAction, LobbyErrorCode, LobbyView, ReduceResult } from "./protocol.js";

export const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

export interface CreateLobbyOptions {
  code: string;
  game: GameType;
  playerCount?: ChinesePlayerCount;
  token: SeatToken;
  name?: string;
  now?: number;
  ttlMs?: number;
}

export interface ReduceOptions {
  now?: number;
  ttlMs?: number;
}

function colorsFor(game: GameType, playerCount?: ChinesePlayerCount): AnyPlayerColor[] {
  if (game === "western-checkers") return ["light", "dark"];
  return getChineseCheckersPlayers(playerCount ?? 2).map((setup) => setup.color);
}

export function createLobby(options: CreateLobbyOptions): Lobby {
  if (options.playerCount !== undefined && !CHINESE_PLAYER_COUNTS.includes(options.playerCount)) {
    throw new Error(`Unsupported Chinese Checkers player count: ${options.playerCount}`);
  }

  const now = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const playerCount = options.game === "chinese-checkers" ? options.playerCount ?? 2 : undefined;
  const seats: Seat[] = colorsFor(options.game, playerCount).map((color, id) => ({
    id,
    color,
    kind: "human",
    token: id === 0 ? options.token : undefined,
    connected: false,
    name: id === 0 ? options.name : undefined,
  }));

  return {
    code: options.code,
    game: options.game,
    playerCount,
    hostSeatId: 0,
    seats,
    status: "waiting",
    state: null,
    version: 0,
    createdAt: now,
    updatedAt: now,
    expiresAt: now + ttlMs,
    chat: [],
    nextChatId: 0,
  };
}

function isOccupied(seat: Seat): boolean {
  return seat.kind === "bot" || seat.token !== undefined;
}

function isConnectedHuman(seat: Seat): boolean {
  return seat.kind === "human" && seat.token !== undefined && seat.connected;
}

function nextColor(state: GameState, color: AnyPlayerColor): AnyPlayerColor {
  if (state.type === "western-checkers") return color === "light" ? "dark" : "light";
  const index = state.players.indexOf(color as ChinesePlayerColor);
  return state.players[(index + 1) % state.players.length] ?? state.players[0];
}

/**
 * Hands the turn to another player. Any unfinished multi-jump belongs to the
 * previous player, so `continuation` is cleared; otherwise the next player
 * would be locked into continuing a jump with a piece that is not theirs.
 */
function withTurn(state: GameState, turn: AnyPlayerColor): GameState {
  if (state.turn === turn) return state;
  if (state.type === "western-checkers") {
    return { ...state, turn: turn as PlayerColor, continuation: undefined };
  }
  return { ...state, turn: turn as ChinesePlayerColor, continuation: undefined };
}

/** Advances the turn past seats nobody occupies, so early starts with vacant seats work. */
export function normalizeTurn(state: GameState, seats: readonly Seat[]): GameState {
  if (state.winner) return state;
  let turn = state.turn;
  for (let attempt = 0; attempt < seats.length; attempt += 1) {
    const seat = seats.find((candidate) => candidate.color === turn);
    if (!seat || isOccupied(seat)) return withTurn(state, turn);
    turn = nextColor(state, turn);
  }
  return withTurn(state, turn);
}

/** A vacant player can never be declared the winner; the game simply continues. */
function clearVacantWinner(state: GameState, seats: readonly Seat[]): GameState {
  if (!state.winner) return state;
  const seat = seats.find((candidate) => candidate.color === state.winner);
  return !seat || isOccupied(seat) ? state : { ...state, winner: undefined };
}

/**
 * Deep-copies game state so reducers and snapshots never share mutable nested
 * data with a previous lobby. Game state is JSON-shaped but contains nested
 * arrays/objects (boards, continuation, lastMove coordinates/paths, players),
 * so a shallow spread would leak references and break pure-reducer semantics.
 */
function cloneState(state: GameState): GameState {
  if (state.type === "western-checkers") {
    return {
      ...state,
      board: state.board.map((row) => [...row]),
      continuation: state.continuation ? { ...state.continuation } : undefined,
      lastMove: state.lastMove
        ? {
          ...state.lastMove,
          from: { ...state.lastMove.from },
          to: { ...state.lastMove.to },
          path: state.lastMove.path.map((position) => ({ ...position })),
        }
        : undefined,
    };
  }
  return {
    ...state,
    board: [...state.board],
    players: [...state.players],
    continuation: state.continuation,
    lastMove: state.lastMove
      ? { ...state.lastMove, path: [...state.lastMove.path] }
      : undefined,
  };
}

/**
 * Copies a lobby before applying an action. This preserves pure reducer behavior:
 * callers keep their old lobby object, and the reducer returns a new snapshot
 * when it changes state.
 */
function cloneLobby(lobby: Lobby): Lobby {
  return {
    ...lobby,
    seats: lobby.seats.map((seat) => ({
      ...seat,
      bot: seat.bot ? { ...seat.bot } : undefined,
    })),
    state: lobby.state ? cloneState(lobby.state) : null,
    chat: (lobby.chat ?? []).map((entry) => ({ ...entry })),
  };
}

function touch(lobby: Lobby, now: number, ttlMs: number): Lobby {
  return { ...lobby, updatedAt: now, expiresAt: now + ttlMs };
}

function accept(lobby: Lobby): ReduceResult {
  return { lobby, errors: [], changed: true };
}

function unchanged(lobby: Lobby): ReduceResult {
  return { lobby, errors: [], changed: false };
}

function reject(
  lobby: Lobby,
  code: LobbyErrorCode,
  message: string,
  token?: SeatToken,
): ReduceResult {
  return { lobby, errors: [{ token: token ?? null, code, message }], changed: false };
}

function seatForToken(lobby: Lobby, token: SeatToken): Seat | undefined {
  return lobby.seats.find((seat) => seat.kind === "human" && seat.token === token);
}

function seatById(lobby: Lobby, seatId: number): Seat | undefined {
  return lobby.seats.find((seat) => seat.id === seatId);
}

function requireHost(lobby: Lobby, token: SeatToken): Seat | ReduceResult {
  const seat = seatForToken(lobby, token);
  if (!seat || !seat.connected) {
    return reject(lobby, "not-in-lobby", "You are not seated in this lobby", token);
  }
  if (seat.id !== lobby.hostSeatId) {
    return reject(lobby, "not-host", "Only the host can do that", token);
  }
  return seat;
}

function isReduceResult(value: Seat | ReduceResult): value is ReduceResult {
  return "errors" in value;
}

function handleJoin(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "join" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const existing = seatForToken(lobby, action.token);
  const next = cloneLobby(lobby);

  if (existing) {
    // Choosing a different vacant seat moves the player before the game starts.
    if (action.seatId !== undefined && action.seatId !== existing.id) {
      if (lobby.status !== "waiting") {
        return reject(lobby, "seats-locked", "Seats are locked after the game starts", action.token);
      }
      const target = seatById(next, action.seatId);
      if (!target || target.kind !== "human") {
        return reject(lobby, "invalid-seat", "That seat does not exist", action.token);
      }
      if (target.token !== undefined) {
        return reject(lobby, "seat-taken", "That seat is already taken", action.token);
      }
      const previous = next.seats.find((seat) => seat.id === existing.id);
      if (!previous) return unchanged(lobby);
      previous.token = undefined;
      previous.connected = false;
      previous.name = undefined;
      target.token = action.token;
      target.connected = true;
      if (action.name !== undefined) target.name = action.name;
      if (next.hostSeatId === previous.id) next.hostSeatId = target.id;
      return accept(touch(next, now, ttlMs));
    }

    const target = next.seats.find((seat) => seat.id === existing.id);
    if (!target) return unchanged(lobby);
    const changed = !target.connected || (action.name !== undefined && target.name !== action.name);
    target.connected = true;
    if (action.name !== undefined) target.name = action.name;
    return changed ? accept(touch(next, now, ttlMs)) : unchanged(lobby);
  }

  let openSeat: Seat | undefined;
  if (action.seatId === undefined) {
    openSeat = next.seats.find((seat) => seat.kind === "human" && seat.token === undefined);
    if (!openSeat) return reject(lobby, "lobby-full", "This lobby has no open seats", action.token);
  } else {
    openSeat = seatById(next, action.seatId);
    if (!openSeat || openSeat.kind !== "human") {
      return reject(lobby, "invalid-seat", "That seat does not exist", action.token);
    }
    // A newcomer may explicitly take over a seat whose player has disconnected.
    // Seat keys live in sessionStorage, so a player who closes their tab comes
    // back with a new key; this lets them (or a replacement) reclaim the seat
    // instead of leaving the game stuck. A connected player's seat is never taken,
    // and an automatic join (no seatId) only ever fills a vacant seat.
    if (openSeat.token !== undefined && openSeat.connected) {
      return reject(lobby, "seat-taken", "That seat is already taken", action.token);
    }
  }
  const tookOver = openSeat.token !== undefined;
  openSeat.token = action.token;
  openSeat.connected = true;
  if (action.name !== undefined || tookOver) openSeat.name = action.name;
  return accept(touch(next, now, ttlMs));
}

function handleDisconnect(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "disconnect" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const seat = seatForToken(lobby, action.token);
  if (!seat) return reject(lobby, "not-in-lobby", "Unknown seat", action.token);
  const next = cloneLobby(lobby);
  const target = next.seats.find((candidate) => candidate.id === seat.id);
  if (!target || !target.connected) return unchanged(lobby);

  target.connected = false;
  if (target.id === next.hostSeatId) {
    const replacement = next.seats.find(isConnectedHuman);
    if (replacement) next.hostSeatId = replacement.id;
  }
  return accept(touch(next, now, ttlMs));
}

function handleLeave(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "leave" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const seat = seatForToken(lobby, action.token);
  if (!seat) return reject(lobby, "not-in-lobby", "You are not seated in this lobby", action.token);
  const next = cloneLobby(lobby);
  const target = next.seats.find((candidate) => candidate.id === seat.id);
  if (!target) return unchanged(lobby);

  target.token = undefined;
  target.connected = false;
  target.name = undefined;
  if (target.id === next.hostSeatId) {
    next.hostSeatId = next.seats.find(isConnectedHuman)?.id ?? next.seats[0]?.id ?? 0;
  }
  if (next.state && !next.state.winner) {
    const before = next.state;
    next.state = normalizeTurn(before, next.seats);
    // Clients redraw the board when `version` changes, so a turn handed on by a
    // leave must bump it just like a move does.
    if (next.state !== before) next.version += 1;
  }
  return accept(touch(next, now, ttlMs));
}

function handleClaimHost(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "claim-host" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const seat = seatForToken(lobby, action.token);
  if (!seat || !seat.connected) {
    return reject(lobby, "not-in-lobby", "You must be connected to claim host", action.token);
  }
  if (seat.id === lobby.hostSeatId) return unchanged(lobby);
  const host = lobby.seats.find((candidate) => candidate.id === lobby.hostSeatId);
  if (host && isConnectedHuman(host)) {
    return reject(lobby, "host-connected", "The host is still connected", action.token);
  }

  const next = cloneLobby(lobby);
  next.hostSeatId = seat.id;
  return accept(touch(next, now, ttlMs));
}

/** Host-only seat-count change while waiting. Colors are a stable prefix, so changing the
 * count only appends or removes trailing vacant seats — occupied seats are never dropped. */
function handleSetPlayerCount(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "set-player-count" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const host = requireHost(lobby, action.token);
  if (isReduceResult(host)) return host;
  if (lobby.game !== "chinese-checkers") {
    return reject(lobby, "unsupported", "Player count only applies to Chinese Checkers", action.token);
  }
  if (lobby.status !== "waiting") {
    return reject(lobby, "seats-locked", "Player count is locked after the game starts", action.token);
  }
  if (!CHINESE_PLAYER_COUNTS.includes(action.playerCount)) {
    return reject(lobby, "invalid-player-count", "Unsupported player count", action.token);
  }

  const wantedColors = getChineseCheckersPlayers(action.playerCount).map((setup) => setup.color);
  const removed = lobby.seats.filter((seat) => !wantedColors.some((color) => color === seat.color));
  if (removed.some(isOccupied)) {
    return reject(lobby, "occupied-seat", "An occupied seat would be removed", action.token);
  }

  const next = cloneLobby(lobby);
  const previousSeats = next.seats;
  next.seats = wantedColors.map((color, id) => {
    const existing = previousSeats.find((seat) => seat.color === color);
    return existing
      ? { ...existing, id }
      : { id, color, kind: "human" as const, token: undefined, connected: false };
  });
  if (!next.seats.some((seat) => seat.id === next.hostSeatId)) {
    next.hostSeatId = next.seats.find(isConnectedHuman)?.id ?? next.seats[0]?.id ?? 0;
  }
  next.playerCount = action.playerCount;
  return accept(touch(next, now, ttlMs));
}

function startGame(lobby: Lobby, now: number, ttlMs: number): ReduceResult {
  if (lobby.status !== "waiting") {
    return reject(lobby, "game-already-started", "This game has already started");
  }
  if (lobby.seats.filter(isOccupied).length < 2) {
    return reject(lobby, "not-enough-players", "At least two seats must be filled before starting");
  }

  const next = cloneLobby(lobby);
  const state = createGameWithOptions(lobby.game, lobby.playerCount);
  next.state = normalizeTurn(state, next.seats);
  next.status = "playing";
  next.version += 1;
  return accept(touch(next, now, ttlMs));
}

function handleStart(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "start" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const host = requireHost(lobby, action.token);
  if (isReduceResult(host)) return host;
  return startGame(lobby, now, ttlMs);
}

function handleRestart(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "restart" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const host = requireHost(lobby, action.token);
  if (isReduceResult(host)) return host;
  if (lobby.status === "waiting") {
    return reject(lobby, "game-not-started", "Start the game before restarting it");
  }

  const next = cloneLobby(lobby);
  const state = createGameWithOptions(lobby.game, lobby.playerCount);
  next.state = normalizeTurn(state, next.seats);
  next.status = "playing";
  next.version += 1;
  return accept(touch(next, now, ttlMs));
}

function handleMove(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "move" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  if (lobby.status !== "playing" || !lobby.state) {
    return reject(lobby, "game-not-started", "The game has not started", action.token);
  }
  const seat = seatForToken(lobby, action.token);
  if (!seat || !seat.connected) {
    return reject(lobby, "not-in-lobby", "You are not connected to this lobby", action.token);
  }
  if (action.expectedVersion !== lobby.version) {
    return reject(lobby, "stale-state", "The game has changed since your last update", action.token);
  }
  if (lobby.state.turn !== seat.color) {
    return reject(lobby, "not-your-turn", "It is not your turn", action.token);
  }

  let nextState: GameState;
  try {
    nextState = applyGameMove(lobby.state, action.move);
  } catch (error) {
    return reject(
      lobby,
      "illegal-move",
      error instanceof Error ? error.message : "Illegal move",
      action.token,
    );
  }

  const next = cloneLobby(lobby);
  nextState = clearVacantWinner(nextState, next.seats);
  if (!nextState.winner) nextState = normalizeTurn(nextState, next.seats);
  next.state = nextState;
  next.status = nextState.winner ? "finished" : "playing";
  next.version += 1;
  return accept(touch(next, now, ttlMs));
}

function handleEndTurn(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "end-turn" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  if (lobby.status !== "playing" || !lobby.state) {
    return reject(lobby, "game-not-started", "The game has not started", action.token);
  }
  const seat = seatForToken(lobby, action.token);
  if (!seat || !seat.connected) {
    return reject(lobby, "not-in-lobby", "You are not connected to this lobby", action.token);
  }
  if (action.expectedVersion !== lobby.version) {
    return reject(lobby, "stale-state", "The game has changed since your last update", action.token);
  }
  if (lobby.state.turn !== seat.color) {
    return reject(lobby, "not-your-turn", "It is not your turn", action.token);
  }
  if (lobby.state.type !== "chinese-checkers" || lobby.state.continuation === undefined) {
    return reject(lobby, "illegal-move", "There is no continuation to end", action.token);
  }

  const next = cloneLobby(lobby);
  const state = next.state;
  if (!state || state.type !== "chinese-checkers") return unchanged(lobby);
  state.continuation = undefined;
  state.turn = state.players[(state.players.indexOf(state.turn) + 1) % state.players.length];
  next.state = normalizeTurn(state, next.seats);
  next.version += 1;
  return accept(touch(next, now, ttlMs));
}

/** Appends a chat entry for `seat`, keeping only the newest CHAT_HISTORY_LIMIT. */
function appendChat(next: Lobby, seat: Seat, kind: ChatEntry["kind"], text: string, now: number): void {
  const id = next.nextChatId ?? 0;
  const entry: ChatEntry = { id, at: now, seatId: seat.id, color: seat.color, kind, text };
  if (seat.name !== undefined) entry.name = seat.name;
  next.chat = [...(next.chat ?? []), entry].slice(-CHAT_HISTORY_LIMIT);
  next.nextChatId = id + 1;
}

/** Only seated, connected humans can chat; spectators read along. */
function handleChat(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "chat" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  const seat = seatForToken(lobby, action.token);
  if (!seat || !seat.connected) {
    return reject(lobby, "chat-not-allowed", "Only seated players can chat", action.token);
  }
  const text = normalizeChatText(action.text);
  if (text === null) {
    return reject(lobby, "invalid-chat", "Messages must be 1 to 200 characters", action.token);
  }
  const next = cloneLobby(lobby);
  appendChat(next, seatById(next, seat.id) as Seat, "text", text, now);
  return accept(touch(next, now, ttlMs));
}

/**
 * Anyone connected can react. Every reaction is broadcast as an event so it can
 * pop up on screen; only seated players' reactions are also logged, so
 * spectators can't flood the chat.
 */
function handleReact(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "react" }>,
  now: number,
  ttlMs: number,
): ReduceResult {
  if (!isReaction(action.reaction)) {
    return reject(lobby, "invalid-chat", "Unknown reaction", action.token);
  }
  const seat = seatForToken(lobby, action.token);
  if (!seat || !seat.connected) {
    return { lobby, errors: [], changed: false, events: [{ type: "reaction", reaction: action.reaction, seatId: null }] };
  }
  const next = cloneLobby(lobby);
  appendChat(next, seatById(next, seat.id) as Seat, "reaction", action.reaction, now);
  return {
    ...accept(touch(next, now, ttlMs)),
    events: [{ type: "reaction", reaction: action.reaction, seatId: seat.id }],
  };
}

function handleAddBot(
  lobby: Lobby,
  action: Extract<LobbyAction, { type: "add-bot" }>,
): ReduceResult {
  const host = requireHost(lobby, action.token);
  if (isReduceResult(host)) return host;
  return reject(lobby, "unsupported", "Bot seats are not supported yet", action.token);
}

export function reduceLobby(lobby: Lobby, action: LobbyAction, options: ReduceOptions = {}): ReduceResult {
  const now = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  switch (action.type) {
    case "join":
      return handleJoin(lobby, action, now, ttlMs);
    case "disconnect":
      return handleDisconnect(lobby, action, now, ttlMs);
    case "leave":
      return handleLeave(lobby, action, now, ttlMs);
    case "claim-host":
      return handleClaimHost(lobby, action, now, ttlMs);
    case "set-player-count":
      return handleSetPlayerCount(lobby, action, now, ttlMs);
    case "start":
      return handleStart(lobby, action, now, ttlMs);
    case "restart":
      return handleRestart(lobby, action, now, ttlMs);
    case "move":
      return handleMove(lobby, action, now, ttlMs);
    case "end-turn":
      return handleEndTurn(lobby, action, now, ttlMs);
    case "add-bot":
      return handleAddBot(lobby, action);
    case "chat":
      return handleChat(lobby, action, now, ttlMs);
    case "react":
      return handleReact(lobby, action, now, ttlMs);
    default:
      return reject(lobby, "invalid-message", "Unknown lobby message");
  }
}

/** Strips tokens and marks the recipient's own seat before sending over the wire. */
export function publicView(lobby: Lobby, token?: SeatToken | null): LobbyView {
  return {
    code: lobby.code,
    game: lobby.game,
    playerCount: lobby.playerCount,
    status: lobby.status,
    hostSeatId: lobby.hostSeatId,
    seats: lobby.seats.map((seat) => ({
      id: seat.id,
      color: seat.color,
      kind: seat.kind,
      occupied: isOccupied(seat),
      connected: seat.connected,
      isHost: seat.id === lobby.hostSeatId,
      isYou: Boolean(token) && seat.token === token,
      name: seat.name,
    })),
    state: lobby.state ? cloneState(lobby.state) : null,
    version: lobby.version,
    expiresAt: lobby.expiresAt,
    chat: (lobby.chat ?? []).map((entry) => ({ ...entry })),
  };
}
