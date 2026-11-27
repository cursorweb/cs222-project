import { useState } from "react";
import {
  CHINESE_PLAYER_COUNTS,
  applyCheckersMove,
  applyChineseCheckersMove,
  createChineseCheckersGame,
  createWesternCheckersGame,
  getChineseCheckersLegalMoves,
  getLegalMoves,
  type ChinesePlayerCount,
  type GameType,
  type PlayerColor,
  type Position,
} from "@arcade/games";
import { seatsFromColors, type GameSession } from "../session";
import { samePosition } from "../shared";

const WESTERN_PLAYERS: PlayerColor[] = ["light", "dark"];

export function useLocalGame(): GameSession {
  const [selectedGame, setSelectedGame] = useState<GameType>("western-checkers");
  const [western, setWestern] = useState(createWesternCheckersGame);
  const [chinese, setChinese] = useState(createChineseCheckersGame);
  const [westernSelected, setWesternSelected] = useState<Position | null>(null);
  const [chineseSelected, setChineseSelected] = useState<number | null>(null);

  const state = selectedGame === "western-checkers" ? western : chinese;
  const westernTargets = westernSelected && selectedGame === "western-checkers" && !western.winner
    ? getLegalMoves(western, westernSelected)
    : [];
  const chineseTargets = chineseSelected !== null && selectedGame === "chinese-checkers" && !chinese.winner
    ? getChineseCheckersLegalMoves(chinese, chineseSelected)
    : [];

  function onSelectGame(game: GameType) {
    setSelectedGame(game);
    setWesternSelected(null);
    setChineseSelected(null);
  }

  function onCyclePlayerCount() {
    const currentIndex = CHINESE_PLAYER_COUNTS.indexOf(chinese.playerCount);
    const nextCount = CHINESE_PLAYER_COUNTS[(currentIndex + 1) % CHINESE_PLAYER_COUNTS.length] as ChinesePlayerCount;
    setChinese(createChineseCheckersGame(nextCount));
    setChineseSelected(null);
  }

  function onSquare(position: Position) {
    if (western.winner) {
      setWesternSelected(null);
      return;
    }

    const chosenMove = westernTargets.find((move) => samePosition(move.to, position));
    if (chosenMove) {
      const nextGame = applyCheckersMove(western, chosenMove);
      setWestern(nextGame);
      setWesternSelected(nextGame.continuation ?? null);
      return;
    }

    const piece = western.board[position.row][position.col];
    const owner: PlayerColor | null = piece === "d" || piece === "D"
      ? "dark"
      : piece === "l" || piece === "L"
        ? "light"
        : null;

    if (owner === western.turn && getLegalMoves(western, position).length > 0) {
      setWesternSelected((current) => (current && samePosition(current, position) ? null : position));
      return;
    }

    if (!westernSelected) setWesternSelected(null);
  }

  function onHole(id: number) {
    if (chinese.winner) {
      setChineseSelected(null);
      return;
    }

    const chosenMove = chineseTargets.find((move) => move.to === id);
    if (chosenMove) {
      const nextGame = applyChineseCheckersMove(chinese, chosenMove);
      setChinese(nextGame);
      setChineseSelected(nextGame.continuation ?? null);
      return;
    }

    if (chinese.continuation !== undefined && id === chinese.continuation) {
      setChinese({
        ...chinese,
        continuation: undefined,
        turn: chinese.players[(chinese.players.indexOf(chinese.turn) + 1) % chinese.players.length],
      });
      setChineseSelected(null);
      return;
    }

    const isOwnMarble = chinese.board[id] === chinese.turn;
    if (isOwnMarble && getChineseCheckersLegalMoves(chinese, id).length > 0) {
      setChineseSelected((current) => (current === id ? null : id));
      return;
    }

    if (chineseSelected === null) setChineseSelected(null);
  }

  return {
    mode: "local",
    status: "local",
    selectedGame,
    playerCount: chinese.playerCount,
    state,
    seats: seatsFromColors(selectedGame === "western-checkers" ? WESTERN_PLAYERS : chinese.players),
    turn: state.turn,
    winner: state.winner,
    canInteract: !state.winner,
    canSelectGame: true,
    canChangePlayerCount: true,
    canRestart: true,
    showLobby: false,
    notice: undefined,
    lobby: null,
    you: null,
    westernSelected,
    chineseSelected,
    westernTargets,
    chineseTargets,
    onSelectGame,
    onCyclePlayerCount,
    onSquare,
    onHole,
    onNewGame() {
      setWestern(createWesternCheckersGame());
      setChinese(createChineseCheckersGame(chinese.playerCount));
      setWesternSelected(null);
      setChineseSelected(null);
    },
    onStart() {},
    onClaimHost() {},
    onLeave() {},
  };
}
