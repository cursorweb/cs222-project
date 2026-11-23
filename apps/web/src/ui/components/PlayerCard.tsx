import type { DisplayPlayerColor } from "../shared";
import { playerName } from "../shared";

const MARBLE_STYLES: Record<DisplayPlayerColor, string> = {
  dark: "border-[#7f303b] bg-[radial-gradient(circle_at_34%_28%,#86323d,#2a0e13_48%,#080405_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.14),inset_0_-6px_9px_rgba(0,0,0,0.8),0_6px_12px_rgba(0,0,0,0.55)]",
  light: "border-[#ffe6e0] bg-[radial-gradient(circle_at_34%_28%,#fff9f6,#e8c4bf_46%,#ad6266_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.85),inset_0_-6px_9px_rgba(118,46,52,0.35),0_6px_12px_rgba(0,0,0,0.5)]",
  red: "border-[#ff9ca7] bg-[radial-gradient(circle_at_34%_28%,#ff8491,#cb354d_48%,#67101e_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_rgba(68,5,16,0.55),0_6px_12px_rgba(0,0,0,0.4)]",
  blue: "border-[#a4dbfa] bg-[radial-gradient(circle_at_34%_28%,#78c5f5,#277fc2_48%,#12345e_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_rgba(5,27,58,0.55),0_6px_12px_rgba(0,0,0,0.4)]",
  green: "border-[#a7edc5] bg-[radial-gradient(circle_at_34%_28%,#81e5ae,#2d9b65_48%,#123f2c_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_rgba(5,42,26,0.55),0_6px_12px_rgba(0,0,0,0.4)]",
  yellow: "border-[#fff0a9] bg-[radial-gradient(circle_at_34%_28%,#ffe98a,#d29a27_48%,#71430c_100%)] shadow-[inset_0_3px_5px_rgba(255,255,255,0.36),inset_0_-6px_9px_rgba(74,38,0,0.5),0_6px_12px_rgba(0,0,0,0.4)]",
};

interface PlayerCardProps {
  color: DisplayPlayerColor;
  active: boolean;
  isWinner: boolean;
  finished: boolean;
}

export function PlayerCard({ color, active, isWinner, finished }: PlayerCardProps) {
  const status = isWinner ? "Winner" : finished ? "Game over" : active ? "To move" : "Waiting";

  return (
    <div
      className={`flex w-full max-w-47.5 items-center gap-3.25 rounded-[18px] border bg-[image:var(--player-surface)] px-4 py-[15px] transition-[border-color,box-shadow,transform] duration-[250ms] max-[900px]:max-w-none max-[560px]:gap-2.5 max-[560px]:p-3 motion-reduce:transition-none ${
        isWinner
          ? "border-player-winner-border shadow-player-winner"
          : active
            ? "-translate-y-0.5 border-player-active-border shadow-player-active"
            : "border-player-border shadow-player"
      }`}
    >
      <span
        className={`size-9.5 shrink-0 rounded-full border-2 max-[560px]:size-7.5 ${MARBLE_STYLES[color]}`}
        aria-hidden="true"
      />
      <div className="grid min-w-0 gap-1">
        <strong className="text-[15px] font-semibold tracking-[-0.01em] max-[560px]:text-[13px]">{playerName(color)}</strong>
        <small
          className={`font-mono text-[9px] font-medium tracking-[0.16em] uppercase ${
            active ? "text-accent-bright" : isWinner ? "text-winner-text" : "text-muted"
          }`}
        >
          {status}
        </small>
      </div>
    </div>
  );
}
