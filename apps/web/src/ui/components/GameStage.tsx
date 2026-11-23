import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import type { DisplayPlayerColor } from "../shared";
import { PlayerCard } from "./PlayerCard";

interface GameStageProps {
  players: readonly DisplayPlayerColor[];
  turn: DisplayPlayerColor;
  winner?: DisplayPlayerColor;
  onNewGame: () => void;
  children: ReactNode;
}

export function GameStage({ players, turn, winner, onNewGame, children }: GameStageProps) {
  const splitAt = Math.ceil(players.length / 2);
  const playerCard = (color: DisplayPlayerColor) => (
    <PlayerCard
      key={color}
      color={color}
      active={!winner && turn === color}
      isWinner={winner === color}
      finished={Boolean(winner)}
    />
  );

  return (
    <section className="grid flex-1 grid-cols-2 items-stretch justify-center gap-4 pt-1.5 pb-7 min-[901px]:grid-cols-[minmax(140px,190px)_minmax(0,560px)_minmax(140px,190px)] min-[901px]:items-center min-[901px]:gap-[clamp(20px,4vw,52px)] min-[901px]:py-[14px] min-[901px]:pb-7">
      <div className="grid w-full content-start justify-items-end gap-2 min-[901px]:content-center min-[901px]:gap-3">
        {players.slice(0, splitAt).map(playerCard)}
      </div>
      <div className="col-span-2 row-start-2 flex min-w-0 flex-col items-center gap-[18px] pt-1.5 min-[901px]:col-span-1 min-[901px]:col-start-2 min-[901px]:row-start-1 min-[901px]:pt-0">
        {children}
        <button
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-new-game-border bg-[image:var(--new-game-surface)] px-4 py-2.5 text-xs font-medium tracking-[0.01em] text-new-game-text shadow-new-game transition-[border-color,color,transform,box-shadow] duration-200 hover:-translate-y-px hover:border-new-game-hover-border hover:text-new-game-hover-text hover:shadow-new-game-hover motion-reduce:transition-none"
          type="button"
          onClick={onNewGame}
        >
          <RotateCcw className="size-3.5 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]" aria-hidden="true" />
          New game
        </button>
      </div>
      <div className="col-start-2 row-start-1 grid w-full content-start gap-2 min-[901px]:col-start-3 min-[901px]:content-center min-[901px]:gap-3">
        {players.slice(splitAt).map(playerCard)}
      </div>
    </section>
  );
}
