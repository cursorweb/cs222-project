import { useEffect, useRef, useState } from "react";
import { MessageCircle, SendHorizontal, Smile, X } from "lucide-react";
import { CHAT_MAX_LENGTH, REACTIONS, type ChatEntry, type Reaction } from "@arcade/multiplayer";
import { PIECE_STYLES } from "../pieces";
import { playerName } from "../shared";

/** Emoji offered by the picker in the message box (any emoji can still be typed). */
const PICKER_EMOJI = [
  "😀", "😁", "😂", "🤣", "😊", "😍", "😎", "🤔",
  "😏", "😴", "😢", "😭", "😡", "🤯", "😱", "🥳",
  "👍", "👎", "👏", "🙌", "🙏", "💪", "🤝", "👀",
  "🔥", "🎉", "💯", "✨", "❤️", "💔", "⭐", "🏆",
];

interface ChatPanelProps {
  entries: ChatEntry[];
  /** Your seat, to label your own messages; null for a spectator. */
  youSeatId: number | null;
  canChat: boolean;
  canReact: boolean;
  onSend: (text: string) => void;
  onReact: (reaction: Reaction) => void;
}

function senderName(entry: ChatEntry): string {
  return entry.name ?? playerName(entry.color);
}

export function ChatPanel({ entries, youSeatId, canChat, canReact, onSend, onReact }: ChatPanelProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const lastId = entries.length > 0 ? entries[entries.length - 1].id : -1;
  const [seenId, setSeenId] = useState(lastId);
  const listRef = useRef<HTMLOListElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // While open, everything is read; keep the newest message in view.
  useEffect(() => {
    if (!open) return;
    setSeenId(lastId);
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [open, lastId]);

  const unread = open ? 0 : entries.filter((entry) => entry.id > seenId && entry.seatId !== youSeatId).length;
  const remaining = CHAT_MAX_LENGTH - Array.from(draft).length;

  function submit() {
    const text = draft.trim();
    if (!text || remaining < 0) return;
    onSend(text);
    setDraft("");
    setShowPicker(false);
  }

  function insertEmoji(emoji: string) {
    const input = inputRef.current;
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    if (Array.from(next).length > CHAT_MAX_LENGTH) return;
    setDraft(next);
    // Put the caret after the inserted emoji once React has re-rendered.
    window.requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        className="glass-blur fixed right-4 bottom-4 z-40 inline-flex cursor-pointer items-center gap-2 rounded-full border border-control-border bg-(image:--player-surface) px-4 py-3 text-sm font-medium text-ink shadow-player transition-colors hover:border-control-hover-border"
        onClick={() => setOpen(true)}
        aria-label={unread > 0 ? `Open chat, ${unread} unread` : "Open chat"}
      >
        <MessageCircle className="size-4.5" aria-hidden="true" />
        Chat
        {unread > 0 && (
          <span className="grid min-w-5 place-items-center rounded-full bg-accent-deep px-1.5 text-[11px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
    );
  }

  return (
    <section
      className="glass-blur fixed right-4 bottom-4 z-40 flex h-[26rem] max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[22px] border border-player-border bg-(image:--player-surface) shadow-player"
      aria-label="Lobby chat"
    >
      <header className="flex items-center justify-between border-b border-player-border px-4 py-2.5">
        <h2 className="text-sm font-semibold text-ink">Chat</h2>
        <button
          type="button"
          className="grid size-7 cursor-pointer place-items-center rounded-full text-muted hover:text-ink"
          onClick={() => setOpen(false)}
          aria-label="Close chat"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </header>

      <ol ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-4 py-3" role="log" aria-live="polite">
        {entries.length === 0 && (
          <li className="pt-6 text-center text-xs text-muted">No messages yet. Say hi!</li>
        )}
        {entries.map((entry) => {
          const mine = entry.seatId === youSeatId;
          const name = `${senderName(entry)}${mine ? " (you)" : ""}`;
          return (
            <li key={entry.id} className="flex items-start gap-2 text-sm leading-snug">
              <span className={`mt-1 size-2.5 shrink-0 rounded-full border ${PIECE_STYLES[entry.color]}`} aria-hidden="true" />
              {entry.kind === "reaction" ? (
                <p className="text-muted">
                  <span className="font-medium text-ink">{name}</span> reacted <span className="text-base">{entry.text}</span>
                </p>
              ) : (
                <p className="min-w-0 break-words text-ink">
                  <span className="font-medium">{name}:</span> {entry.text}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {canReact && (
        <div className="flex justify-between gap-1 border-t border-player-border px-3 py-2" aria-label="Quick reactions">
          {REACTIONS.map((reaction) => (
            <button
              key={reaction}
              type="button"
              className="grid size-8 cursor-pointer place-items-center rounded-full text-lg transition-transform hover:scale-125 motion-reduce:transition-none"
              onClick={() => onReact(reaction)}
              aria-label={`React ${reaction}`}
              title={`React ${reaction}`}
            >
              {reaction}
            </button>
          ))}
        </div>
      )}

      {canChat ? (
        <form
          className="relative flex items-center gap-1.5 border-t border-player-border px-3 py-2.5"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {showPicker && (
            <div className="absolute right-3 bottom-full left-3 mb-2 grid grid-cols-8 gap-0.5 rounded-2xl border border-player-border bg-(image:--player-surface) p-2 shadow-player">
              {PICKER_EMOJI.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="grid aspect-square cursor-pointer place-items-center rounded-lg text-lg hover:bg-control-surface"
                  onClick={() => insertEmoji(emoji)}
                  aria-label={`Insert ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full ${showPicker ? "text-accent-bright" : "text-muted hover:text-ink"}`}
            onClick={() => setShowPicker((value) => !value)}
            aria-label={showPicker ? "Hide emoji" : "Add emoji"}
            aria-expanded={showPicker}
          >
            <Smile className="size-4.5" aria-hidden="true" />
          </button>
          <input
            ref={inputRef}
            className="min-w-0 flex-1 rounded-full border border-control-border bg-control-surface px-3 py-1.5 text-sm text-ink outline-none placeholder:text-muted focus:border-control-hover-border"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setShowPicker(false);
            }}
            placeholder="Message"
            aria-label="Chat message"
          />
          <button
            type="submit"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-accent-deep text-white disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!draft.trim() || remaining < 0}
            aria-label="Send message"
          >
            <SendHorizontal className="size-4" aria-hidden="true" />
          </button>
          {remaining < 20 && (
            <span className={`absolute right-14 -top-5 text-[10px] ${remaining < 0 ? "text-accent-bright" : "text-muted"}`}>
              {remaining}
            </span>
          )}
        </form>
      ) : (
        <p className="border-t border-player-border px-4 py-2.5 text-center text-xs text-muted">
          Spectators can react, but only players can chat.
        </p>
      )}
    </section>
  );
}
