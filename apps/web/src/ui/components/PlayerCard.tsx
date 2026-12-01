import type { DisplayPlayerColor } from "../shared";
import { PIECE_STYLES } from "../pieces";
import { playerName } from "../shared";

/** Piece badges for each seat color; themed through the `--piece-*` variables. */
export const MARBLE_STYLES: Record<DisplayPlayerColor, string> = PIECE_STYLES;

interface PlayerCardProps {
  color: DisplayPlayerColor;
  active: boolean;
  isWinner: boolean;
  finished: boolean;
  vacant?: boolean;
  isYou?: boolean;
  isHost?: boolean;
  connected?: boolean;
  /** Shown to spectators on open or disconnected seats. */
  onTakeSeat?: () => void;
  /** A reaction this player just sent; pops above the card. */
  reaction?: { key: number; emoji: string };
}

export function PlayerCard({
  color,
  active,
  isWinner,
  finished,
  vacant = false,
  isYou = false,
  isHost = false,
  connected = true,
  onTakeSeat,
  reaction,
}: PlayerCardProps) {
  const status = isWinner
    ? "Winner"
    : finished
      ? "Game over"
      : vacant
        ? "Open seat"
        : !connected
          ? "Disconnected"
          : active
            ? "To move"
            : "Waiting";

  return (
    <div
      className={`glass-blur relative flex w-full max-w-47.5 items-center gap-3.25 rounded-[18px] border bg-(image:--player-surface) px-4 py-3.75 transition-[border-color,box-shadow,transform] duration-250 max-[900px]:max-w-none max-[560px]:gap-2.5 max-[560px]:p-3 motion-reduce:transition-none ${isWinner
        ? "border-player-winner-border shadow-player-winner"
        : active
          ? "-translate-y-0.5 border-player-active-border shadow-player-active"
          : "border-player-border shadow-player"
        }${vacant || !connected ? " opacity-60" : ""}`}
    >
      <span className="relative isolate size-9.5 shrink-0 max-[560px]:size-7.5" aria-hidden="true">
        {active && !vacant && connected && (
          <span className="absolute inset-0 rounded-full border-2 border-accent-bright/80 animate-turn-ring motion-reduce:animate-none" />
        )}
        <span
          className={`absolute inset-0 rounded-full border-2 ${MARBLE_STYLES[color]}${vacant ? " grayscale" : ""}`}
        />
      </span>
      <div className="grid min-w-0 gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <strong className="text-[15px] font-semibold tracking-[-0.01em] max-[560px]:text-[13px]">{playerName(color)}</strong>
          {isYou && (
            <span className="rounded-full bg-accent-deep px-1.5 py-0.5 font-mono text-[8px] font-semibold tracking-widest text-white uppercase">You</span>
          )}
          {isHost && (
            <span className="rounded-full border border-control-border px-1.5 py-0.5 font-mono text-[8px] font-semibold tracking-widest text-muted uppercase">Host</span>
          )}
        </div>
        <small
          className={`font-mono text-[9px] font-medium tracking-[0.16em] uppercase ${active ? "text-accent-bright" : isWinner ? "text-winner-text" : "text-muted"
            }`}
        >
          {status}
        </small>
      </div>
      {reaction && (
        // Keyed so the same emoji sent twice restarts the animation.
        <span
          key={reaction.key}
          className="pointer-events-none absolute -top-4 right-3 text-3xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)] animate-reaction-pop motion-reduce:animate-none"
          aria-hidden="true"
        >
          {reaction.emoji}
        </span>
      )}
      {onTakeSeat && (
        <button
          type="button"
          className="ml-auto shrink-0 cursor-pointer rounded-full border border-control-border bg-control-surface px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-accent-deep"
          onClick={onTakeSeat}
          aria-label={`Take the ${playerName(color)} seat`}
        >
          Take seat
        </button>
      )}
    </div>
  );
}
