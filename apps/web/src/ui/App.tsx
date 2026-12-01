import { useEffect, useState } from "react";
import { ChineseBoard } from "./components/ChineseBoard";
import { GameHeader } from "./components/GameHeader";
import { GameStage } from "./components/GameStage";
import { LobbyDialog } from "./components/LobbyDialog";
import { LobbyRoom } from "./components/LobbyRoom";
import { WesternBoard } from "./components/WesternBoard";
import { useLocalGame } from "./hooks/useLocalGame";
import { useMultiplayer } from "./hooks/useMultiplayer";

export function App() {
  const [isLightMode, setIsLightMode] = useState(() => localStorage.getItem("arcade-theme") === "light");
  const [showLobbyDialog, setShowLobbyDialog] = useState(false);

  const local = useLocalGame();
  const online = useMultiplayer(local.selectedGame, local.playerCount);
  const session = online.active ? online : local;

  useEffect(() => {
    const theme = isLightMode ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("arcade-theme", theme);
  }, [isLightMode]);

  const board = session.state.type === "western-checkers" ? (
    <WesternBoard
      game={session.state}
      selected={session.westernSelected}
      targets={session.westernTargets}
      onSquare={session.onSquare}
    />
  ) : (
    <ChineseBoard
      game={session.state}
      selected={session.chineseSelected}
      targets={session.chineseTargets}
      onHole={session.onHole}
    />
  );

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-295 flex-col px-4 pb-6 min-[560px]:px-8 min-[560px]:pb-9">
      <GameHeader
        selectedGame={session.selectedGame}
        onSelectGame={session.onSelectGame}
        playerCount={session.playerCount}
        onCyclePlayerCount={session.onCyclePlayerCount}
        canSelectGame={session.canSelectGame}
        canChangePlayerCount={session.canChangePlayerCount}
        isLightMode={isLightMode}
        onToggleTheme={() => setIsLightMode((value) => !value)}
        onOpenMultiplayer={() => setShowLobbyDialog(true)}
        inLobby={online.active}
      />

      {session.showLobby ? (
        <LobbyRoom
          lobby={online.lobby}
          you={online.you}
          error={online.error}
          connecting={online.status === "connecting"}
          onStart={online.onStart}
          onClaimHost={online.onClaimHost}
          onLeave={online.onLeave}
          onTakeSeat={online.takeSeat}
          onSetPlayerCount={online.setPlayerCount}
        />
      ) : (
        <GameStage
          players={session.seats}
          turn={session.turn}
          winner={session.winner}
          onNewGame={session.onNewGame}
          newGameLabel={session.mode === "online" ? "Restart game" : "New game"}
          newGameDisabled={session.mode === "online" && !session.canRestart}
          onLeave={session.mode === "online" && !session.you?.isHost ? session.onLeave : undefined}
          notice={session.notice}
        >
          {board}
        </GameStage>
      )}

      <LobbyDialog
        open={showLobbyDialog}
        onClose={() => setShowLobbyDialog(false)}
        selectedGame={local.selectedGame}
        playerCount={local.playerCount}
        error={online.error}
        onCreate={async (game, playerCount) => {
          await online.createLobby(game, playerCount);
          setShowLobbyDialog(false);
        }}
        onJoin={(code) => {
          online.joinLobby(code);
          setShowLobbyDialog(false);
        }}
      />
    </main>
  );
}
