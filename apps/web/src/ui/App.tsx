import { useEffect, useState } from "react";
import { ChatPanel } from "./components/ChatPanel";
import { ChineseBoard } from "./components/ChineseBoard";
import { EmoteButton } from "./components/EmoteButton";
import { GameHeader } from "./components/GameHeader";
import { GameStage } from "./components/GameStage";
import { LobbyDialog } from "./components/LobbyDialog";
import { LobbyRoom } from "./components/LobbyRoom";
import { WesternBoard } from "./components/WesternBoard";
import { useLocalGame } from "./hooks/useLocalGame";
import { useMultiplayer } from "./hooks/useMultiplayer";
import { applyTheme, readStoredTheme, type ThemeId } from "./theme";

export function App() {
  const [theme, setTheme] = useState<ThemeId>(readStoredTheme);
  const [showLobbyDialog, setShowLobbyDialog] = useState(false);
  // Start expanded on wide screens; small screens collapse the chat to the emote dock.
  const [chatOpen, setChatOpen] = useState(
    () => typeof window === "undefined" || window.matchMedia("(min-width: 900px)").matches,
  );

  const local = useLocalGame();
  const online = useMultiplayer(local.selectedGame, local.playerCount);
  const session = online.active ? online : local;
  const spectating = online.active && online.lobby !== null && online.you === null;
  const inGame = online.active && online.lobby !== null && !session.showLobby;

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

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
        theme={theme}
        onSelectTheme={setTheme}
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
          chat={online.chat}
          canChat={online.canChat}
          onChat={online.sendChat}
        />
      ) : (
        <GameStage
          players={session.seats}
          turn={session.turn}
          winner={session.winner}
          onNewGame={session.onNewGame}
          newGameLabel={session.mode === "online" ? "Restart game" : "New game"}
          newGameDisabled={session.mode === "online" && !session.canRestart}
          onLeave={session.mode === "online" ? session.onLeave : undefined}
          leavingHost={Boolean(session.you?.isHost)}
          notice={session.notice}
          spectating={spectating}
          onTakeSeat={spectating ? online.takeSeat : undefined}
          reactions={online.active ? online.reactions : undefined}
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
          // Keep the dialog open on failure so its error message is visible.
          if (await online.createLobby(game, playerCount)) setShowLobbyDialog(false);
        }}
        onJoin={(code) => {
          online.joinLobby(code);
          setShowLobbyDialog(false);
        }}
      />
      {inGame && (
        <>
          <EmoteButton
            onReact={online.sendReaction}
            onOpenChat={chatOpen ? undefined : () => setChatOpen(true)}
          />
          <ChatPanel
            open={chatOpen}
            onMinimize={() => setChatOpen(false)}
            entries={online.chat}
            youSeatId={online.you?.id ?? null}
            canChat={online.canChat}
            onSend={online.sendChat}
          />
        </>
      )}
    </main>
  );
}
