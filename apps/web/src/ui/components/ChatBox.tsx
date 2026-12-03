import { useEffect, useRef, useState } from "react";
import { ChevronDown, SendHorizontal } from "lucide-react";
import { CHAT_MAX_LENGTH, type ChatEntry } from "@arcade/multiplayer";
import { PIECE_STYLES } from "../pieces";
import { playerName } from "../shared";

interface ChatBoxProps {
  entries: ChatEntry[];
  /** Your seat, to label your own messages; null for a spectator. */
  youSeatId: number | null;
  canChat: boolean;
  onSend: (text: string) => void;
  title?: string;
  /** Small-screen collapse action; the control is hidden on wide screens. */
  onMinimize?: () => void;
}

function senderName(entry: ChatEntry): string {
  return entry.name ?? playerName(entry.color);
}

/** Chat log and composer. Parents provide the sizing and frame. */
export function ChatBox({ entries, youSeatId, canChat, onSend, title = "Chat", onMinimize }: ChatBoxProps) {
  const [draft, setDraft] = useState("");
  const lastId = entries.length > 0 ? entries[entries.length - 1].id : -1;
  const listRef = useRef<HTMLOListElement | null>(null);

  // Keep the newest message in view.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [lastId]);

  const remaining = CHAT_MAX_LENGTH - Array.from(draft).length;

  function submit() {
    const text = draft.trim();
    if (!text || remaining < 0) return;
    onSend(text);
    setDraft("");
  }

  return (
    <>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-player-border px-4 py-3">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {onMinimize && (
          <button
            type="button"
            className="grid size-7 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:text-ink"
            onClick={onMinimize}
            aria-label="Minimize chat"
          >
            <ChevronDown className="size-4" aria-hidden="true" />
          </button>
        )}
      </header>

      <ol ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3" role="log" aria-live="polite">
        {entries.length === 0 && (
          <li className="pt-6 text-center text-xs text-muted">No messages yet. Say hi!</li>
        )}
        {entries.map((entry) => {
          const mine = entry.seatId === youSeatId;
          const name = `${senderName(entry)}${mine ? " (you)" : ""}`;
          return (
            <li key={entry.id} className="flex items-start gap-2 text-sm leading-snug">
              <span className={`mt-1 size-2.5 shrink-0 rounded-full border ${PIECE_STYLES[entry.color]}`} aria-hidden="true" />
              <p className="min-w-0 break-words text-ink">
                <span className="font-medium">{name}:</span> {entry.text}
              </p>
            </li>
          );
        })}
      </ol>

      <div className="shrink-0 border-t border-player-border px-3 py-2.5">
        {canChat ? (
          <form
            className="relative flex min-w-0 items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-full border border-control-border bg-control-surface px-3 py-1.5 text-sm text-ink outline-none placeholder:text-muted focus:border-control-hover-border"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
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
              <span className={`absolute right-10 -top-4 text-[10px] ${remaining < 0 ? "text-accent-bright" : "text-muted"}`}>
                {remaining}
              </span>
            )}
          </form>
        ) : (
          <p className="text-xs leading-snug text-muted">Only seated players can chat.</p>
        )}
      </div>
    </>
  );
}
