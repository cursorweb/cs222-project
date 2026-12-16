/**
 * Online session hook — the single bridge between the UI and one lobby's WebSocket.
 *
 * It owns four jobs and nothing else:
 *
 * 1. Connection lifecycle. Resolve (or create) this tab's seat token, open
 *    `/ws?lobby=CODE&token=...`, send `join`, and reconnect with exponential
 *    backoff when the socket drops. A generation counter invalidates callbacks
 *    from an older socket so a late message cannot overwrite the new session.
 *
 * 2. Authoritative state. The server sends complete `lobby` snapshots; the hook
 *    stores them verbatim and never applies a move locally. Until the first
 *    snapshot arrives it renders an empty local board via
 *    `createGameWithOptions()` so the UI has something to show.
 *
 * 3. Derived UI state. From the snapshot it derives `state`, `seats`, `turn`,
 *    `canInteract` (your turn, game playing, socket connected, no winner),
 *    legal-move targets for the selected piece, and the status notice. Selecting
 *    a piece is a local detail only: selections are cleared whenever
 *    `lobby.version` changes so stale highlights never survive someone else's move.
 *
 * 4. Commands. Thin typed helpers send `move`, `join`/seat selection, `start`,
 *    `restart`, `claim-host`, `set-player-count`, `chat`, `react`, and `leave`. `leave()` also
 *    forgets the token and clears the invite code from the URL so returning to
 *    local play is clean.
 *
 * The returned object implements `GameSession`, the same shape `useLocalGame()`
 * returns, so components never need to know whether a game is local or online.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyGameMove,
  createGameWithOptions,
  getChineseCheckersLegalMoves,
  getLegalMoves,
  type CheckersMove,
  type ChineseCheckersMove,
  type ChinesePlayerCount,
  type GameType,
  type PlayerColor,
  type Position,
} from "@arcade/games";
import {
  CHAT_HISTORY_LIMIT,
  type ChatEntry,
  type ClientMessage,
  type LobbyView,
  type Reaction,
  type ServerMessage,
  type SeatView,
} from "@arcade/multiplayer";
import {
  apiUrl,
  forgetToken,
  getOrCreateToken,
  normalizeCode,
  readLobbyCode,
  rememberToken,
  setLobbyCode,
  wsUrl,
} from "../../net/config";
import type { GameSession, PlayerSeat } from "../session";
import { samePosition } from "../shared";

type Connection = "connecting" | "reconnecting" | "connected" | "error";

/** A reaction currently on screen. `seatId` is null for a spectator's reaction. */
export interface LiveReaction {
  key: number;
  reaction: Reaction;
  seatId: number | null;
}

/** How long a reaction stays on screen; matches the CSS animation. */
export const REACTION_SHOW_MS = 2400;
/** Most reactions on screen at once, so a burst can't pile up. */
const MAX_LIVE_REACTIONS = 12;

export interface MultiplayerSession extends GameSession {
  active: boolean;
  error: string | null;
  /** Resolves to false (with `error` set) if the lobby could not be created. */
  createLobby(game: GameType, playerCount: ChinesePlayerCount): Promise<boolean>;
  joinLobby(code: string): void;
  takeSeat(seatId: number): void;
  setPlayerCount(playerCount: ChinesePlayerCount): void;
  /** Recent chat messages, oldest first. Reactions are transient and never logged. */
  chat: ChatEntry[];
  /** Reactions to animate right now, from players and spectators. */
  reactions: LiveReaction[];
  /** Seated players can type; spectators can only react. */
  canChat: boolean;
  /** Anyone connected to a lobby can react. */
  canReact: boolean;
  sendChat(text: string): void;
  sendReaction(reaction: Reaction): void;
}

function toPlayerSeat(seat: SeatView): PlayerSeat {
  return {
    id: seat.id,
    color: seat.color,
    occupied: seat.occupied,
    connected: seat.connected,
    isYou: seat.isYou,
    isHost: seat.isHost,
    name: seat.name,
  };
}

/**
 * Asks the server whether a lobby exists. Browsers hide the HTTP status of a
 * failed WebSocket handshake, so without this a bad or expired code would just
 * look like a dropped connection and be retried forever. Returns null when the
 * server can't be reached, so the normal reconnect backoff still applies.
 */
async function lobbyExists(code: string): Promise<boolean | null> {
  try {
    const response = await fetch(apiUrl(`/lobbies/${code}`));
    if (response.status === 404) return false;
    return response.ok ? true : null;
  } catch {
    return null;
  }
}

/** How long a server error stays on screen if nothing else clears it. */
const ERROR_DISMISS_MS = 6000;

/** Errors that mean a locally-applied optimistic move was not accepted. */
const MOVE_ERROR_CODES = new Set(["stale-state", "illegal-move", "not-your-turn", "game-not-started", "not-in-lobby"]);

function pieceOwner(piece: string | null | undefined): PlayerColor | null {
  if (piece === "d" || piece === "D") return "dark";
  if (piece === "l" || piece === "L") return "light";
  return null;
}

export function useMultiplayer(
  defaultGame: GameType,
  defaultPlayerCount: ChinesePlayerCount,
): MultiplayerSession {
  const [active, setActive] = useState(false);
  const [lobby, setLobby] = useState<LobbyView | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<LiveReaction[]>([]);
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const reactionKeyRef = useRef(0);
  const [lastGame, setLastGame] = useState<GameType>(defaultGame);
  const [lastPlayerCount, setLastPlayerCount] = useState<ChinesePlayerCount>(defaultPlayerCount);
  const [westernSelected, setWesternSelected] = useState<Position | null>(null);
  const [chineseSelected, setChineseSelected] = useState<number | null>(null);
  const [displayState, setDisplayState] = useState<GameSession["state"] | null>(null);
  const [displayVersion, setDisplayVersion] = useState<number | null>(null);
  const lastMoveTimerRef = useRef<number | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const tokenRef = useRef<string | null>(null);
  const codeRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const backoffRef = useRef(500);
  const reconnectTimerRef = useRef<number | null>(null);
  const lastVersionRef = useRef<number | null>(null);
  /** Version we expect after our own queued moves; null when none are pending. */
  const expectedVersionRef = useRef<number | null>(null);

  const connect = useCallback((rawCode: string, knownToken?: string) => {
    const code = normalizeCode(rawCode);
    if (!code) {
      setError("Enter a valid lobby code");
      return;
    }

    const token = knownToken ?? getOrCreateToken(code);
    rememberToken(code, token);
    codeRef.current = code;
    tokenRef.current = token;
    setActive(true);
    setConnection("connecting");
    setError(null);
    setLobby(null);
    setChat([]);
    setWesternSelected(null);
    setChineseSelected(null);
    lastVersionRef.current = null;
    expectedVersionRef.current = null;

    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const generation = ++generationRef.current;
    socketRef.current?.close(1000, "Reconnecting");
    socketRef.current = null;

    /** Stops for good: the lobby is gone, so reconnecting can never succeed. */
    const giveUp = (message: string) => {
      if (generation !== generationRef.current) return;
      codeRef.current = null; // onclose checks this and will not reconnect
      forgetToken(code);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      socketRef.current?.close(1000, "Lobby unavailable");
      socketRef.current = null;
      setLobby(null);
      setChat([]);
      setConnection("error");
      setError(message);
    };

    const open = async () => {
      if (generation !== generationRef.current) return;
      const exists = await lobbyExists(code);
      if (generation !== generationRef.current) return;
      if (exists === false) {
        giveUp("This lobby doesn't exist or has expired.");
        return;
      }
      const socket = new WebSocket(wsUrl(code, token));
      socketRef.current = socket;

      socket.onopen = () => {
        if (generation !== generationRef.current) return;
        backoffRef.current = 500;
        setConnection("connected");
        const message: ClientMessage = { type: "join", token };
        socket.send(JSON.stringify(message));
      };

      socket.onmessage = (event) => {
        if (generation !== generationRef.current) return;
        let message: ServerMessage;
        try {
          message = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        if (message.type === "reaction") {
          const key = reactionKeyRef.current++;
          setReactions((current) => [...current, { key, reaction: message.reaction, seatId: message.seatId }].slice(-MAX_LIVE_REACTIONS));
          window.setTimeout(() => {
            setReactions((current) => current.filter((entry) => entry.key !== key));
          }, REACTION_SHOW_MS);
          return;
        }
        if (message.type === "chat") {
          // Chat arrives as a tiny event instead of a full lobby snapshot.
          setChat((current) => [...current, message.entry].slice(-CHAT_HISTORY_LIMIT));
          return;
        }
        if (message.type === "error") {
          if (message.code === "lobby-expired") {
            giveUp("This lobby has expired.");
            return;
          }
          // Joining a full lobby makes you a spectator; the game screen says so.
          if (message.code === "lobby-full") return;
          // Our optimistic move was rejected; drop it and show the real board.
          if (expectedVersionRef.current !== null && MOVE_ERROR_CODES.has(message.code)) {
            expectedVersionRef.current = null;
            setDisplayState(null);
          }
          setError(message.message);
          return;
        }
        setLobby(message.lobby);
        setChat(message.lobby.chat);
        setLastGame(message.lobby.game);
        if (message.lobby.playerCount) setLastPlayerCount(message.lobby.playerCount);
      };

      socket.onclose = () => {
        if (generation !== generationRef.current) return;
        socketRef.current = null;
        if (!codeRef.current) return;
        setConnection("reconnecting");
        const delay = backoffRef.current;
        backoffRef.current = Math.min(delay * 2, 5000);
        reconnectTimerRef.current = window.setTimeout(() => {
          reconnectTimerRef.current = null;
          void open();
        }, delay);
      };
    };

    void open();
  }, []);

  useEffect(() => {
    const code = readLobbyCode();
    if (code) connect(code);
    return () => {
      generationRef.current += 1;
      if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
      if (lastMoveTimerRef.current !== null) window.clearTimeout(lastMoveTimerRef.current);
      socketRef.current?.close(1000, "Unmount");
      socketRef.current = null;
    };
  }, [connect]);

  const game = lobby?.game ?? lastGame;
  const playerCount = lobby?.playerCount ?? lastPlayerCount;
  const authoritativeState = useMemo(
    () => lobby?.state ?? createGameWithOptions(game, playerCount),
    [lobby?.state, game, playerCount],
  );
  const state = displayState ?? authoritativeState;
  const you = lobby?.seats.find((seat) => seat.isYou) ?? null;
  const seats = lobby?.seats.map(toPlayerSeat) ?? [];
  const canInteract = Boolean(
    lobby && lobby.status === "playing" && you?.connected && !state.winner && state.turn === you.color,
  );

  const westernTargets = westernSelected && canInteract && state.type === "western-checkers"
    ? getLegalMoves(state, westernSelected)
    : [];
  const chineseTargets = chineseSelected !== null && canInteract && state.type === "chinese-checkers"
    ? getChineseCheckersLegalMoves(state, chineseSelected)
    : [];

  useEffect(() => {
    if (!lobby) {
      if (lastMoveTimerRef.current !== null) window.clearTimeout(lastMoveTimerRef.current);
      lastMoveTimerRef.current = null;
      setDisplayState(null);
      setDisplayVersion(null);
      lastVersionRef.current = null;
      expectedVersionRef.current = null;
      return;
    }

    if (lastVersionRef.current === lobby.version) return;
    const previousVersion = lastVersionRef.current;
    lastVersionRef.current = lobby.version;
    // A rejected action's error is stale once the game has moved on.
    if (previousVersion !== null) setError(null);
    setWesternSelected(null);
    setChineseSelected(null);
    if (lobby.state?.type === "western-checkers" && lobby.state.continuation) {
      const me = lobby.seats.find((seat) => seat.isYou);
      if (me?.color === lobby.state.turn) setWesternSelected(lobby.state.continuation);
    }
    if (lobby.state?.type === "chinese-checkers" && lobby.state.continuation !== undefined) {
      const me = lobby.seats.find((seat) => seat.isYou);
      if (me?.color === lobby.state.turn) setChineseSelected(lobby.state.continuation);
    }

    // A snapshot for only the first of several locally-queued moves. Keep the
    // optimistic board (e.g. a multi-jump) instead of flicking back a leg.
    const pendingTarget = expectedVersionRef.current;
    if (pendingTarget !== null && lobby.version < pendingTarget) {
      setDisplayVersion(lobby.version);
      return;
    }
    expectedVersionRef.current = null;

    const nextState = lobby.state ?? createGameWithOptions(lobby.game, lobby.playerCount ?? lastPlayerCount);
    const isFresh = previousVersion === null;
    const isOwnMove = displayVersion !== null && lobby.version === displayVersion + 1;
    if (isFresh || isOwnMove) {
      if (lastMoveTimerRef.current !== null) window.clearTimeout(lastMoveTimerRef.current);
      lastMoveTimerRef.current = null;
      setDisplayState(nextState);
      setDisplayVersion(lobby.version);
      return;
    }

    // Remote move: show new board immediately but suppress lastMove briefly to avoid
    // flickering the previous player's path on the updated board.
    const suppressed = nextState.type === "western-checkers" || nextState.type === "chinese-checkers"
      ? { ...nextState, lastMove: undefined }
      : nextState;
    setDisplayState(suppressed as GameSession["state"]);
    setDisplayVersion(lobby.version);
    if (lastMoveTimerRef.current !== null) window.clearTimeout(lastMoveTimerRef.current);
    lastMoveTimerRef.current = window.setTimeout(() => {
      setDisplayState(nextState);
      lastMoveTimerRef.current = null;
    }, 250);
  }, [lobby, authoritativeState, displayState, displayVersion, lastPlayerCount]);

  // ...and is dismissed after a few seconds otherwise. Errors shown before you
  // are in a lobby (create/join failures) stay until you act on them.
  const inLobby = lobby !== null;
  useEffect(() => {
    if (!error || !inLobby) return;
    const timer = window.setTimeout(() => setError(null), ERROR_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [error, inLobby]);

  function send(message: ClientMessage) {
    if (socketRef.current?.readyState !== 1) return;
    socketRef.current.send(JSON.stringify(message));
  }

  /** Version to send for the next action, accounting for moves not yet echoed back. */
  function nextExpectedVersion(): number {
    const base = expectedVersionRef.current ?? lobby?.version ?? 0;
    expectedVersionRef.current = base + 1;
    return base;
  }

  function sendMove(move: CheckersMove | ChineseCheckersMove) {
    const token = tokenRef.current;
    if (!token || !lobby || socketRef.current?.readyState !== 1) return;
    const expectedVersion = nextExpectedVersion();
    // Apply our own move at once instead of waiting for the server round trip.
    // The authoritative snapshot reconciles shortly after.
    if (lastMoveTimerRef.current !== null) {
      window.clearTimeout(lastMoveTimerRef.current);
      lastMoveTimerRef.current = null;
    }
    try {
      setDisplayState(applyGameMove(displayState ?? authoritativeState, move));
    } catch {
      // The server will reject it with a clear error.
    }
    send({ type: "move", token, move, expectedVersion });
  }

  function onSquare(position: Position) {
    if (!canInteract || state.type !== "western-checkers") return;
    const chosenMove = westernTargets.find((move) => samePosition(move.to, position));
    if (chosenMove) {
      sendMove(chosenMove);
      setWesternSelected(null);
      return;
    }
    const owner = pieceOwner(state.board[position.row]?.[position.col]);
    if (owner === state.turn && getLegalMoves(state, position).length > 0) {
      setWesternSelected((current) => (current && samePosition(current, position) ? null : position));
      return;
    }

    if (!westernSelected) setWesternSelected(null);
  }

  function onHole(id: number) {
    if (!canInteract || state.type !== "chinese-checkers") return;
    const chosenMove = chineseTargets.find((move) => move.to === id);
    if (chosenMove) {
      sendMove(chosenMove);
      setChineseSelected(null);
      return;
    }
    if (state.continuation !== undefined && id === state.continuation) {
      const token = tokenRef.current;
      if (token && lobby && socketRef.current?.readyState === 1) {
        send({ type: "end-turn", token, expectedVersion: nextExpectedVersion() });
      }
      setChineseSelected(null);
      return;
    }
    if (state.board[id] === state.turn && getChineseCheckersLegalMoves(state, id).length > 0) {
      setChineseSelected((current) => (current === id ? null : id));
      return;
    }

    if (chineseSelected === null) setChineseSelected(null);
  }

  function createLobby(nextGame: GameType, nextPlayerCount: ChinesePlayerCount) {
    setError(null);
    return (async () => {
      try {
        const response = await fetch(apiUrl("/lobbies"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            game: nextGame,
            playerCount: nextGame === "chinese-checkers" ? nextPlayerCount : undefined,
          }),
        });
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? "Could not create lobby");
        const created = (await response.json()) as { code: string; token: string; lobby: LobbyView };
        setLobbyCode(created.code);
        connect(created.code, created.token);
        return true;
      } catch (cause) {
        // A network failure (e.g. the worker isn't running) is a TypeError with
        // an unhelpful message, so say what actually went wrong.
        setError(cause instanceof TypeError
          ? "Could not reach the game server. Is it running?"
          : cause instanceof Error ? cause.message : "Could not create lobby");
        return false;
      }
    })();
  }

  function joinLobby(rawCode: string) {
    const code = normalizeCode(rawCode);
    if (!code) {
      setError("Enter a valid lobby code");
      return;
    }
    setLobbyCode(code);
    connect(code);
  }

  function leave() {
    const token = tokenRef.current;
    const code = codeRef.current;
    if (socketRef.current?.readyState === 1 && token) {
      send({ type: "leave", token });
    }
    generationRef.current += 1;
    if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    socketRef.current?.close(1000, "Leaving lobby");
    socketRef.current = null;
    if (code) forgetToken(code);
    codeRef.current = null;
    tokenRef.current = null;
    setActive(false);
    setLobby(null);
    setChat([]);
    setError(null);
    setReactions([]);
    setConnection("connecting");
    setWesternSelected(null);
    setChineseSelected(null);
    setLobbyCode(null);
  }

  function start() {
    const token = tokenRef.current;
    if (token) send({ type: "start", token });
  }

  function restart() {
    const token = tokenRef.current;
    if (token) send({ type: "restart", token });
  }

  function claimHost() {
    const token = tokenRef.current;
    if (token) send({ type: "claim-host", token });
  }

  function takeSeat(seatId: number) {
    const token = tokenRef.current;
    if (token) send({ type: "join", token, seatId });
  }

  function setPlayerCount(playerCount: ChinesePlayerCount) {
    const token = tokenRef.current;
    if (token) send({ type: "set-player-count", token, playerCount });
  }

  function sendChat(text: string) {
    const token = tokenRef.current;
    if (token && text.trim()) send({ type: "chat", token, text });
  }

  function sendReaction(reaction: Reaction) {
    const token = tokenRef.current;
    if (token) send({ type: "react", token, reaction });
  }

  const status: GameSession["status"] = lobby
    ? lobby.status
    : connection === "error"
      ? "error"
      : "connecting";

  const notice = connection === "reconnecting"
    ? "Connection lost — reconnecting…"
    : error && lobby
      ? error
      : undefined;

  return {
    mode: "online",
    status,
    selectedGame: game,
    playerCount,
    state,
    seats,
    turn: state.turn,
    winner: state.winner,
    canInteract,
    canSelectGame: false,
    canChangePlayerCount: false,
    canRestart: Boolean(you?.isHost && lobby && lobby.status !== "waiting"),
    showLobby: active && (!lobby || lobby.status === "waiting"),
    notice,
    lobby,
    you,
    westernSelected,
    chineseSelected,
    westernTargets,
    chineseTargets,
    onSelectGame() { },
    onCyclePlayerCount() { },
    onSquare,
    onHole,
    onNewGame: restart,
    onStart: start,
    onClaimHost: claimHost,
    onLeave: leave,
    active,
    error,
    createLobby,
    joinLobby,
    takeSeat,
    setPlayerCount,
    chat,
    reactions,
    canChat: Boolean(you?.connected) && connection === "connected",
    canReact: lobby !== null && connection === "connected",
    sendChat,
    sendReaction,
  };
}
