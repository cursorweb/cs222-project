import type { ChatEntry } from "@arcade/multiplayer";
import { ChatBox } from "./ChatBox";

interface ChatPanelProps {
  /** Expanded on small screens; always shown on wide screens. */
  open: boolean;
  onMinimize: () => void;
  entries: ChatEntry[];
  youSeatId: number | null;
  canChat: boolean;
  onSend: (text: string) => void;
}

/** Floating in-game chat card. Sits above the emote dock on small screens and can collapse at any size. */
export function ChatPanel({ open, onMinimize, entries, youSeatId, canChat, onSend }: ChatPanelProps) {
  return (
    <aside
      className={`glass-blur fixed inset-x-3 bottom-20 z-40 h-[min(60vh,26rem)] flex-col overflow-hidden rounded-2xl border border-player-border bg-(image:--player-surface) shadow-player min-[900px]:inset-x-auto min-[900px]:top-1/2 min-[900px]:right-4 min-[900px]:bottom-auto min-[900px]:h-[min(65vh,28rem)] min-[900px]:w-80 min-[900px]:max-w-[calc(100vw-2rem)] min-[900px]:-translate-y-1/2 ${open ? "flex" : "hidden"}`}
      aria-label="Chat"
    >
      <ChatBox
        entries={entries}
        youSeatId={youSeatId}
        canChat={canChat}
        onSend={onSend}
        onMinimize={onMinimize}
      />
    </aside>
  );
}
