import type { DisplayPlayerColor } from "../shared";
import { playerName } from "../shared";

export const MARBLE_STYLES: Record<DisplayPlayerColor, string> = {
  dark: "border-[#7f303b] bg-[radial-gradient(circle_at_34%_28%,#86323d,#2a0e13_48%,#080405_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.14),inset_0_-6px_9px_rgba(0,0,0,0.8),0_6px_12px_rgba(0,0,0,0.55)]",
  light: "border-[#ffe6e0] bg-[radial-gradient(circle_at_34%_28%,#fff9f6,#e8c4bf_46%,#ad6266_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.85),inset_0_-6px_9px_rgba(118,46,52,0.35),0_6px_12px_rgba(0,0,0,0.45)]",
  red: "border-[#ff9ca7] bg-[radial-gradient(circle_at_34%_28%,#ff8491,#cb354d_48%,#67101e_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_rgba(68,5,16,0.55),0_6px_12px_rgba(0,0,0,0.4)]",
  blue: "border-[#a4dbfa] bg-[radial-gradient(circle_at_34%_28%,#78c5f5,#277fc2_48%,#12345e_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_rgba(5,27,58,0.55),0_6px_12px_rgba(0,0,0,0.4)]",
  green: "border-[#a7edc5] bg-[radial-gradient(circle_at_34%_28%,#81e5ae,#2d9b65_48%,#123f2c_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_rgba(5,42,26,0.5),0_6px_12px_rgba(0,0,0,0.4)]",
  yellow: "border-[#fff0a9] bg-[radial-gradient(circle_at_34%_28%,#ffe98a,#d29a27_48%,#71430c_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.36),inset_0_-6px_9px_rgba(74,38,0,0.5),0_6px_12px_rgba(0,0,0,0.4)]",
};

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
      className={`glass-blur flex w-full max-w-47.5 items-center gap-3.25 rounded-[18px] border bg-(image:--player-surface) px-4 py-3.75 transition-[border-color,box-shadow,transform] duration-250 max-[900px]:max-w-none max-[560px]:gap-2.5 max-[560px]:p-3 motion-reduce:transition-none ${isWinner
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
