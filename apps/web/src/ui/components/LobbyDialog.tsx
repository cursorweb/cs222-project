import { useEffect, useState } from "react";
import { Link2, Users, X } from "lucide-react";
import {
  CHINESE_PLAYER_COUNTS,
  type ChinesePlayerCount,
  type GameType,
} from "@arcade/games";

interface LobbyDialogProps {
  open: boolean;
  onClose(): void;
  selectedGame: GameType;
  playerCount: ChinesePlayerCount;
  error?: string | null;
  onCreate(game: GameType, playerCount: ChinesePlayerCount): void;
  onJoin(code: string): void;
}

const GAME_OPTIONS: { id: GameType; label: string }[] = [
  { id: "western-checkers", label: "Western" },
  { id: "chinese-checkers", label: "Chinese" },
];

export function LobbyDialog({
  open,
  onClose,
  selectedGame,
  playerCount,
  error,
  onCreate,
  onJoin,
}: LobbyDialogProps) {
  const [game, setGame] = useState<GameType>(selectedGame);
  const [count, setCount] = useState<ChinesePlayerCount>(playerCount);
  const [code, setCode] = useState("");

  useEffect(() => {
    if (!open) return;
    setGame(selectedGame);
    setCount(playerCount);
    setCode("");
  }, [open, selectedGame, playerCount]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-4 py-6" role="presentation" onClick={onClose}>
      <section
        className="glass-blur w-full max-w-md rounded-[22px] border border-player-border bg-(image:--player-surface) p-5 shadow-board-frame"
        role="dialog"
        aria-modal="true"
        aria-label="Multiplayer lobby"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
            <Users className="size-4 fill-none stroke-current stroke-[1.7]" aria-hidden="true" />
            Multiplayer
          </h2>
          <button
            type="button"
            className="grid size-8 cursor-pointer place-items-center rounded-full border border-control-border bg-control-surface text-muted transition-colors hover:text-ink"
            onClick={onClose}
            aria-label="Close multiplayer dialog"
          >
            <X className="size-4 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-xl border border-player-winner-border px-3 py-2 text-xs text-winner-text" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 grid gap-4">
          <div className="grid gap-2">
            <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-muted uppercase">Create a lobby</span>
            <div className="flex gap-1.5">
              {GAME_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`flex-1 cursor-pointer rounded-full border px-3 py-2 text-xs font-medium transition-colors ${game === option.id
                      ? "border-accent-deep bg-accent-deep text-white"
                      : "border-control-border bg-control-surface text-muted hover:text-ink"
                    }`}
                  aria-pressed={game === option.id}
                  onClick={() => setGame(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {game === "chinese-checkers" && (
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] tracking-[0.12em] text-muted uppercase">Seats</span>
                {CHINESE_PLAYER_COUNTS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`size-7 cursor-pointer rounded-full border font-mono text-[11px] transition-colors ${count === option
                        ? "border-accent-deep bg-accent-deep text-white"
                        : "border-control-border bg-control-surface text-muted hover:text-ink"
                      }`}
                    aria-pressed={count === option}
                    onClick={() => setCount(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-accent-deep bg-accent-deep px-4 py-2.5 text-xs font-medium text-white transition-[transform,filter] hover:-translate-y-px hover:brightness-110 motion-reduce:transition-none"
              onClick={() => onCreate(game, count)}
            >
              <Link2 className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
              Create invite link
            </button>
          </div>

          <div className="grid gap-2 border-t border-control-border pt-4">
            <label className="font-mono text-[10px] font-medium tracking-[0.14em] text-muted uppercase" htmlFor="lobby-code">
              Join with a code
            </label>
            <div className="flex gap-2">
              <input
                id="lobby-code"
                className="min-w-0 flex-1 rounded-full border border-control-border bg-control-surface px-4 py-2.5 font-mono text-xs tracking-[0.14em] text-ink uppercase outline-none focus:border-accent-deep"
                placeholder="ABC123"
                maxLength={12}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onJoin(code);
                }}
              />
              <button
                type="button"
                className="cursor-pointer rounded-full border border-control-border bg-control-surface px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent-deep"
                onClick={() => onJoin(code)}
              >
                Join
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
