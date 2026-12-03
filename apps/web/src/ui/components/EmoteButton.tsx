import { useState } from "react";
import { MessageCircle, Smile } from "lucide-react";
import { REACTIONS, type Reaction } from "@arcade/multiplayer";

interface EmoteButtonProps {
  onReact: (reaction: Reaction) => void;
  /** Shown while the chat is collapsed. */
  onOpenChat?: () => void;
}

/** Clash-Royale-style emote trigger, with a chat tab when the chat is collapsed. */
export function EmoteButton({ onReact, onOpenChat }: EmoteButtonProps) {
  const [open, setOpen] = useState(false);

  function react(reaction: Reaction) {
    onReact(reaction);
    setOpen(false);
  }

  return (
    <div className="fixed right-5 bottom-5 z-50 flex flex-col items-end gap-2">
      {onOpenChat && (
        <button
          type="button"
          className="grid size-10 cursor-pointer place-items-center rounded-full border border-player-border bg-(image:--player-surface) text-ink shadow-player backdrop-blur transition-colors hover:text-accent-bright"
          onClick={onOpenChat}
          aria-label="Open chat"
        >
          <MessageCircle className="size-5" aria-hidden="true" />
        </button>
      )}
      <div className="relative">
        {open && (
          <div className="absolute right-0 bottom-full z-10 mb-2 grid w-max grid-cols-4 gap-1 rounded-2xl border border-player-border bg-(image:--player-surface) p-2 shadow-player glass-blur">
            {REACTIONS.map((reaction) => (
              <button
                key={reaction}
                type="button"
                className="grid size-10 cursor-pointer place-items-center rounded-xl text-xl transition-transform hover:scale-110 hover:bg-control-surface motion-reduce:transition-none"
                onClick={() => react(reaction)}
                aria-label={`React ${reaction}`}
                title={`React ${reaction}`}
              >
                {reaction}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="grid size-12 cursor-pointer place-items-center rounded-full border border-player-border bg-accent-deep text-white shadow-player transition-transform hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transition-none"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Hide emotes" : "Send an emote"}
          aria-expanded={open}
        >
          <Smile className="size-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
