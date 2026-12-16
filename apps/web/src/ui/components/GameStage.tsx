import { useState, type ReactNode } from "react";
import { LogOut, RotateCcw } from "lucide-react";
import type { PlayerSeat } from "../session";
import type { DisplayPlayerColor } from "../shared";
import { PlayerCard } from "./PlayerCard";

interface GameStageProps {
  players: readonly PlayerSeat[];
  turn: DisplayPlayerColor;
  winner?: DisplayPlayerColor;
  onNewGame: () => void;
  newGameLabel?: string;
  newGameDisabled?: boolean;
  /** Supplied for every online player (host, guest or spectator) to return to local play. */
  onLeave?: () => void;
  /** The host leaving hands hosting to another connected player; the dialog says so. */
  leavingHost?: boolean;
  notice?: string;
  /** True for an online viewer who has no seat (e.g. they reopened the link in a new tab). */
  spectating?: boolean;
  /** Lets a spectator take an open seat or one whose player disconnected. */
  onTakeSeat?: (seatId: number) => void;
  /** Reactions on screen now; players' pop over their card, spectators' float over the board. */
  reactions?: readonly { key: number; reaction: string; seatId: number | null }[];
  children: ReactNode;
}

export function GameStage({
  players,
  turn,
  winner,
  onNewGame,
  newGameLabel = "New game",
  newGameDisabled = false,
  onLeave,
  leavingHost = false,
  notice,
  spectating = false,
  onTakeSeat,
  reactions = [],
  children,
}: GameStageProps) {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const youIndex = players.findIndex((seat) => seat.isYou);
  const orderedPlayers = youIndex >= 0
    ? [...players.slice(youIndex + 1), ...players.slice(0, youIndex + 1)]
    : players;
  const playerCard = (seat: PlayerSeat) => (
    <PlayerCard
      key={seat.color}
      color={seat.color}
      active={!winner && turn === seat.color}
      isWinner={winner === seat.color}
      finished={Boolean(winner)}
      vacant={!seat.occupied}
      isYou={seat.isYou}
      isHost={seat.isHost}
      connected={seat.connected}
      onTakeSeat={spectating && onTakeSeat && !seat.connected ? () => onTakeSeat(seat.id) : undefined}
      reaction={latestReaction(seat.id)}
    />
  );
  function latestReaction(seatId: number) {
    const latest = reactions.filter((entry) => entry.seatId === seatId).at(-1);
    return latest ? { key: latest.key, emoji: latest.reaction } : undefined;
  }
  const spectatorReactions = reactions.filter((entry) => entry.seatId === null);
  const canTakeASeat = players.some((seat) => !seat.connected);

  return (
    <section className="relative flex flex-1 flex-col items-center justify-center gap-4 pt-1.5 pb-7 min-[901px]:py-3.5 min-[901px]:pb-7">
      {notice && (
        <p className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full border border-control-border bg-control-surface px-3 py-1.5 font-mono text-[10px] font-medium tracking-widest text-muted uppercase shadow-control" role="status">
          {notice}
        </p>
      )}
      <div className="flex w-full min-w-0 flex-col items-center gap-4.5 pt-1.5 min-[901px]:pt-0">
        {spectating && (
          <p className="rounded-full border border-control-border bg-control-surface px-3.5 py-1.5 text-center text-xs text-muted" role="status">
            {canTakeASeat
              ? "You're watching. Take an open or disconnected seat to play."
              : "You're watching. Every seat is taken."}
          </p>
        )}
        <div className="relative w-full max-w-140">
          {children}
          {/* Spectator reactions drift up over the board like stream reactions. */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {spectatorReactions.map((entry) => (
              <span
                key={entry.key}
                className="absolute bottom-2 text-3xl animate-reaction-float motion-reduce:animate-none"
                style={{ left: `${12 + ((entry.key * 37) % 76)}%` }}
              >
                {entry.reaction}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            className="glass-blur inline-flex cursor-pointer items-center gap-2 rounded-full border border-new-game-border bg-(image:--new-game-surface) px-4 py-2.5 text-xs font-medium tracking-[0.01em] text-new-game-text shadow-new-game transition-[border-color,color,transform,box-shadow] duration-200 hover:-translate-y-px hover:border-new-game-hover-border hover:text-new-game-hover-text hover:shadow-new-game-hover motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            type="button"
            onClick={() => setConfirmNewGame(true)}
            disabled={newGameDisabled}
            title={newGameDisabled ? "Only the host can start a new game" : undefined}
          >
            <RotateCcw className="size-3.5 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]" aria-hidden="true" />
            {newGameLabel}
          </button>
          {onLeave && (
            <button
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-control-border bg-control-surface px-4 py-2.5 text-xs font-medium text-muted transition-colors hover:text-ink motion-reduce:transition-none"
              type="button"
              onClick={() => setConfirmLeave(true)}
              title="Leave this online game and return to local play"
            >
              <LogOut className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
              Leave game
            </button>
          )}
        </div>
      </div>
      <div className="grid w-full max-w-55 content-start gap-2 min-[901px]:absolute min-[901px]:right-0 min-[901px]:top-1/2 min-[901px]:-translate-y-1/2 min-[901px]:gap-3">
        {orderedPlayers.map(playerCard)}
      </div>

      {confirmNewGame && (
        <div className="fixed inset-0 z-60 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Confirm new game">
          <div className="glass-blur w-full max-w-sm rounded-2xl border border-control-border bg-(image:--player-surface) p-5 shadow-player">
            <h2 className="text-base font-semibold text-ink">Start a new game?</h2>
            <p className="mt-2 text-sm text-muted">This will reset the current game.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="inline-flex cursor-pointer items-center rounded-full border border-control-border bg-control-surface px-4 py-2 text-xs font-medium text-muted transition-colors hover:text-ink"
                onClick={() => setConfirmNewGame(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex cursor-pointer items-center rounded-full border border-accent/40 bg-accent/15 px-4 py-2 text-xs font-medium text-accent-bright transition-colors hover:bg-accent/25"
                onClick={() => {
                  setConfirmNewGame(false);
                  onNewGame();
                }}
              >
                {newGameLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmLeave && onLeave && (
        <div className="fixed inset-0 z-60 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Confirm leave game">
          <div className="glass-blur w-full max-w-sm rounded-2xl border border-control-border bg-(image:--player-surface) p-5 shadow-player">
            <h2 className="text-base font-semibold text-ink">Leave game?</h2>
            <p className="mt-2 text-sm text-muted">
              You'll leave this online game and return to local play.
              {leavingHost && " Another connected player will become the host."}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="inline-flex cursor-pointer items-center rounded-full border border-control-border bg-control-surface px-4 py-2 text-xs font-medium text-muted transition-colors hover:text-ink"
                onClick={() => setConfirmLeave(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex cursor-pointer items-center rounded-full border border-accent/40 bg-accent/15 px-4 py-2 text-xs font-medium text-accent-bright transition-colors hover:bg-accent/25"
                onClick={() => {
                  setConfirmLeave(false);
                  onLeave();
                }}
              >
                Leave game
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
