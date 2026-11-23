import type { ReactNode } from "react";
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
  /** Only supplied for online guests; the host has the restart button instead. */
  onLeave?: () => void;
  notice?: string;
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
  notice,
  children,
}: GameStageProps) {
  const splitAt = Math.ceil(players.length / 2);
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
    />
  );

  return (
    <section className="grid flex-1 grid-cols-2 items-stretch justify-center gap-4 pt-1.5 pb-7 min-[901px]:grid-cols-[minmax(140px,190px)_minmax(0,560px)_minmax(140px,190px)] min-[901px]:items-center min-[901px]:gap-[clamp(20px,4vw,52px)] min-[901px]:py-3.5 min-[901px]:pb-7">
      <div className="grid w-full content-start justify-items-end gap-2 min-[901px]:content-center min-[901px]:gap-3">
        {players.slice(0, splitAt).map(playerCard)}
      </div>
      <div className="col-span-2 row-start-2 flex min-w-0 flex-col items-center gap-4.5 pt-1.5 min-[901px]:col-span-1 min-[901px]:col-start-2 min-[901px]:row-start-1 min-[901px]:pt-0">
        {notice && (
          <p className="rounded-full border border-control-border bg-control-surface px-3 py-1.5 font-mono text-[10px] font-medium tracking-widest text-muted uppercase" role="status">
            {notice}
          </p>
        )}
        {children}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-new-game-border bg-(image:--new-game-surface) px-4 py-2.5 text-xs font-medium tracking-[0.01em] text-new-game-text shadow-new-game transition-[border-color,color,transform,box-shadow] duration-200 hover:-translate-y-px hover:border-new-game-hover-border hover:text-new-game-hover-text hover:shadow-new-game-hover motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            type="button"
            onClick={onNewGame}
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
              onClick={onLeave}
              title="Leave this online game and return to local play"
            >
              <LogOut className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
              Leave game
            </button>
          )}
        </div>
      </div>
      <div className="col-start-2 row-start-1 grid w-full content-start gap-2 min-[901px]:col-start-3 min-[901px]:content-center min-[901px]:gap-3">
        {players.slice(splitAt).map(playerCard)}
      </div>
    </section>
  );
}
