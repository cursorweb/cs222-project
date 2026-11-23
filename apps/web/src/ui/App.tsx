import { useEffect, useState } from "react";
import {
  CHINESE_PLAYER_COUNTS,
  applyCheckersMove,
  applyChineseCheckersMove,
  createChineseCheckersGame,
  createWesternCheckersGame,
  getChineseCheckersLegalMoves,
  getLegalMoves,
  type ChineseCheckersState,
  type ChinesePlayerCount,
  type GameType,
  type PlayerColor,
  type Position,
  type WesternCheckersState,
} from "@arcade/games";
import { ChineseBoard } from "./components/ChineseBoard";
import { GameHeader } from "./components/GameHeader";
import { GameStage } from "./components/GameStage";
import { WesternBoard } from "./components/WesternBoard";
import { samePosition } from "./shared";

const WESTERN_PLAYERS: PlayerColor[] = ["light", "dark"];

export function App() {
  const [selectedGame, setSelectedGame] = useState<GameType>("western-checkers");
  const [isLightMode, setIsLightMode] = useState(() => localStorage.getItem("arcade-theme") === "light");
  const [western, setWestern] = useState<WesternCheckersState>(createWesternCheckersGame);
  const [westernSelected, setWesternSelected] = useState<Position | null>(null);
  const [chinese, setChinese] = useState<ChineseCheckersState>(createChineseCheckersGame);
  const [chineseSelected, setChineseSelected] = useState<number | null>(null);

  const westernTargets = westernSelected ? getLegalMoves(western, westernSelected) : [];
  const chineseTargets = chineseSelected !== null
    ? getChineseCheckersLegalMoves(chinese, chineseSelected)
    : [];

  useEffect(() => {
    const theme = isLightMode ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("arcade-theme", theme);
  }, [isLightMode]);

  function chooseGame(id: GameType) {
    setSelectedGame(id);
    setWesternSelected(null);
    setChineseSelected(null);
  }

  function cycleChinesePlayerCount() {
    const currentIndex = CHINESE_PLAYER_COUNTS.indexOf(chinese.playerCount);
    const nextCount = CHINESE_PLAYER_COUNTS[(currentIndex + 1) % CHINESE_PLAYER_COUNTS.length] as ChinesePlayerCount;
    setChinese(createChineseCheckersGame(nextCount));
    setChineseSelected(null);
  }

  function handleWesternSquare(position: Position) {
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
      setWesternSelected(position);
    } else {
      setWesternSelected(null);
    }
  }

  function handleChineseHole(id: number) {
    if (chinese.winner) {
      setChineseSelected(null);
      return;
    }

    const chosenMove = chineseTargets.find((move) => move.to === id);
    if (chosenMove) {
      setChinese(applyChineseCheckersMove(chinese, chosenMove));
      setChineseSelected(null);
      return;
    }

    const isOwnMarble = chinese.board[id] === chinese.turn;
    if (isOwnMarble && getChineseCheckersLegalMoves(chinese, id).length > 0) {
      setChineseSelected(id);
    } else {
      setChineseSelected(null);
    }
  }

  function resetWestern() {
    setWestern(createWesternCheckersGame());
    setWesternSelected(null);
  }

  function resetChinese() {
    setChinese(createChineseCheckersGame());
    setChineseSelected(null);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1180px] flex-col px-4 pb-6 min-[560px]:px-8 min-[560px]:pb-9">
      <GameHeader
        selectedGame={selectedGame}
        onSelectGame={chooseGame}
        playerCount={chinese.playerCount}
        onCyclePlayerCount={cycleChinesePlayerCount}
        isLightMode={isLightMode}
        onToggleTheme={() => setIsLightMode((value) => !value)}
      />

      {selectedGame === "western-checkers" ? (
        <GameStage players={WESTERN_PLAYERS} turn={western.turn} winner={western.winner} onNewGame={resetWestern}>
          <WesternBoard
            game={western}
            selected={westernSelected}
            targets={westernTargets}
            onSquare={handleWesternSquare}
          />
        </GameStage>
      ) : (
        <GameStage players={chinese.players} turn={chinese.turn} winner={chinese.winner} onNewGame={resetChinese}>
          <ChineseBoard
            game={chinese}
            selected={chineseSelected}
            targets={chineseTargets}
            onHole={handleChineseHole}
          />
        </GameStage>
      )}
    </main>
  );
}
