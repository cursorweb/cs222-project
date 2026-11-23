import { CircleDot, Moon, Star, Sun } from "lucide-react";
import type { ChinesePlayerCount, GameType } from "@arcade/games";

interface GameHeaderProps {
  selectedGame: GameType;
  onSelectGame: (id: GameType) => void;
  playerCount: ChinesePlayerCount;
  onCyclePlayerCount: () => void;
  isLightMode: boolean;
  onToggleTheme: () => void;
}

const GAME_OPTIONS: { id: GameType; label: string }[] = [
  { id: "western-checkers", label: "Western Checkers" },
  { id: "chinese-checkers", label: "Chinese Checkers" },
];

export function GameHeader({
  selectedGame,
  onSelectGame,
  playerCount,
  onCyclePlayerCount,
  isLightMode,
  onToggleTheme,
}: GameHeaderProps) {
  return (
    <header className="relative flex justify-center pt-[30px] pb-5 max-[560px]:flex-col max-[560px]:items-stretch max-[560px]:gap-2.5 max-[560px]:pt-[18px] max-[560px]:pb-3">
      {selectedGame === "chinese-checkers" && (
        <button
          className="absolute top-1/2 left-0 inline-flex -translate-y-1/2 cursor-pointer items-center gap-2 rounded-full border border-control-border bg-control-surface px-2.5 py-[7px] font-mono text-[10px] font-medium tracking-[0.08em] text-muted uppercase shadow-control transition-[background,border-color,color] duration-200 hover:border-control-hover-border hover:text-ink max-[560px]:static max-[560px]:translate-y-0 max-[560px]:self-start motion-reduce:transition-none"
          type="button"
          onClick={onCyclePlayerCount}
          aria-label={`Change player count, currently ${playerCount} players`}
        >
          <span>Players</span>
          <strong className="grid size-5 place-items-center rounded-full bg-accent-deep text-[10px] text-white">{playerCount}</strong>
        </button>
      )}
      <nav
        className="flex gap-1.5 rounded-full border border-nav-border bg-[image:var(--nav-surface)] p-1.5 shadow-nav max-[560px]:w-full"
        aria-label="Choose a game"
      >
        {GAME_OPTIONS.map((option) => {
          const isActive = option.id === selectedGame;
          return (
            <button
              key={option.id}
              type="button"
              className={`inline-flex cursor-pointer items-center gap-[9px] rounded-full border-0 bg-transparent px-[18px] py-[11px] text-[13px] font-medium tracking-[0.01em] transition-[color,background,box-shadow,transform] duration-200 max-[560px]:flex-1 max-[560px]:justify-center max-[560px]:px-2.5 max-[560px]:py-2.5 max-[560px]:text-xs motion-reduce:transition-none ${
                isActive
                  ? "-translate-y-px bg-[image:var(--nav-active-surface)] text-white shadow-nav-active"
                  : "text-muted hover:text-ink"
              }`}
              aria-pressed={isActive}
              onClick={() => onSelectGame(option.id)}
            >
              {option.id === "western-checkers"
                ? <CircleDot className="size-[18px] shrink-0 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round] max-[560px]:size-4" aria-hidden="true" />
                : <Star className="size-[18px] shrink-0 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round] max-[560px]:size-4" aria-hidden="true" />}
              <span>{option.label}</span>
            </button>
          );
        })}
      </nav>
      <button
        className="absolute top-1/2 right-0 inline-flex -translate-y-1/2 cursor-pointer items-center gap-2 rounded-full border border-control-border bg-control-surface px-2.5 py-[7px] font-mono text-[10px] font-medium tracking-[0.08em] text-muted uppercase shadow-control transition-[background,border-color,color] duration-200 hover:border-control-hover-border hover:text-ink max-[560px]:static max-[560px]:translate-y-0 max-[560px]:self-end motion-reduce:transition-none"
        type="button"
        role="switch"
        aria-checked={isLightMode}
        aria-label={`Switch to ${isLightMode ? "dark" : "light"} mode`}
        onClick={onToggleTheme}
      >
        {isLightMode
          ? <Moon className="size-3.5 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]" aria-hidden="true" />
          : <Sun className="size-3.5 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]" aria-hidden="true" />}
        <span className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-[background] duration-200 motion-reduce:transition-none ${isLightMode ? "bg-accent" : "bg-toggle-track"}`} aria-hidden="true">
          <span className={`size-3 rounded-full bg-toggle-knob shadow-[0_1px_3px_rgba(0,0,0,0.42)] transition-transform duration-200 motion-reduce:transition-none${isLightMode ? " translate-x-3" : ""}`} />
        </span>
        <span>{isLightMode ? "Light" : "Dark"}</span>
      </button>
    </header>
  );
}
