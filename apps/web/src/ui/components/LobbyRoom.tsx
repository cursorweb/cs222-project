import { useState } from "react";
import { Check, Copy, Link2, LogOut, Play, Shield } from "lucide-react";
import { CHINESE_PLAYER_COUNTS, type ChinesePlayerCount } from "@arcade/games";
import type { ChatEntry, LobbyView, SeatView } from "@arcade/multiplayer";
import { lobbyLink } from "../../net/config";
import { playerName } from "../shared";
import { ChatBox } from "./ChatBox";
import { MARBLE_STYLES } from "./PlayerCard";

interface LobbyRoomProps {
  lobby: LobbyView | null;
  you: SeatView | null;
  error?: string | null;
  connecting?: boolean;
  onStart(): void;
  onClaimHost(): void;
  onLeave(): void;
  onTakeSeat(seatId: number): void;
  onSetPlayerCount(playerCount: ChinesePlayerCount): void;
  chat: ChatEntry[];
  canChat: boolean;
  onChat(text: string): void;
}

export function LobbyRoom({
  lobby,
  you,
  error,
  connecting = false,
  onStart,
  onClaimHost,
  onLeave,
  onTakeSeat,
  onSetPlayerCount,
  chat,
  canChat,
  onChat,
}: LobbyRoomProps) {
  const [copied, setCopied] = useState(false);

  if (!lobby) {
    return (
      <section className="mx-auto grid w-full max-w-lg flex-1 place-items-center pb-8">
        <div className="glass-blur grid w-full gap-4 rounded-[22px] border border-player-border bg-(image:--player-surface) p-6 text-center">
          <h2 className="text-lg font-semibold">{connecting ? "Connecting to lobby…" : "Lobby unavailable"}</h2>
          {error && <p className="text-sm text-winner-text">{error}</p>}
          <button
            type="button"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-control-border bg-control-surface px-4 py-2.5 text-xs font-medium"
            onClick={onLeave}
          >
            <LogOut className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
            Back to local play
          </button>
        </div>
      </section>
    );
  }

  const link = lobbyLink(lobby.code);
  const occupiedCount = lobby.seats.filter((seat) => seat.occupied).length;
  const hostSeat = lobby.seats.find((seat) => seat.isHost);
  const hostConnected = Boolean(hostSeat?.connected && hostSeat.occupied);
  const canClaimHost = Boolean(you && !you.isHost && hostSeat && !hostConnected);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-5 pb-8 pt-2">
      <div className="text-center">
        <h1 className="text-xl font-semibold tracking-[-0.02em]">Waiting for players</h1>
        <p className="mt-1 text-sm text-muted">
          Share the invite link. The host starts the game when at least two seats are filled.
        </p>
      </div>

      <div className="glass-blur grid gap-2 rounded-[18px] border border-player-border bg-(image:--player-surface) p-4">
        <span className="flex items-center gap-2 font-mono text-[10px] font-medium tracking-[0.14em] text-muted uppercase">
          <Link2 className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
          Invite link · code {lobby.code}
        </span>
        <div className="flex gap-2">
          <input
            className="min-w-0 flex-1 rounded-full border border-control-border bg-control-surface px-4 py-2.5 font-mono text-[11px] text-muted outline-none"
            readOnly
            value={link}
            aria-label="Invite link"
            onFocus={(event) => event.target.select()}
          />
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-accent-deep bg-accent-deep px-4 py-2.5 text-xs font-medium text-white transition-[transform,filter] hover:-translate-y-px hover:brightness-110 motion-reduce:transition-none"
            onClick={copyLink}
          >
            {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {lobby.game === "chinese-checkers" && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-muted uppercase">
            Seats
          </span>
          {CHINESE_PLAYER_COUNTS.map((count) => (
            <button
              key={count}
              type="button"
              className={`size-8 cursor-pointer rounded-full border font-mono text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${lobby.playerCount === count
                ? "border-accent-deep bg-accent-deep text-white"
                : you?.isHost
                  ? "border-control-border bg-control-surface text-muted hover:text-ink"
                  : "border-control-border bg-control-surface text-muted"
                }`}
              aria-pressed={lobby.playerCount === count}
              title={you?.isHost
                ? `Set ${count} seats`
                : "Only the host can change the seat count"}
              disabled={!you?.isHost}
              onClick={() => onSetPlayerCount(count)}
            >
              {count}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-player-winner-border px-3 py-2 text-center text-xs text-winner-text" role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-2">
        {lobby.seats.map((seat) => (
          <div
            key={seat.id}
            className={`glass-blur flex items-center gap-3 rounded-2xl border bg-(image:--player-surface) px-4 py-3 ${seat.isYou ? "border-player-active-border" : "border-player-border"
              }${seat.occupied && seat.connected ? "" : " opacity-65"}`}
          >
            <span className={`size-8 shrink-0 rounded-full border-2 ${MARBLE_STYLES[seat.color]}${seat.occupied ? "" : " grayscale"}`} aria-hidden="true" />
            <div className="grid min-w-0 gap-0.5">
              <strong className="text-sm font-semibold">
                {seat.occupied ? (seat.name ?? playerName(seat.color)) : `Open seat · ${playerName(seat.color)}`}
              </strong>
              <small className="font-mono text-[9px] font-medium tracking-[0.14em] text-muted uppercase">
                {seat.isYou && "You · "}
                {seat.isHost && "Host · "}
                {!seat.occupied ? "Vacant" : seat.connected ? "Ready" : "Disconnected"}
              </small>
            </div>
            {/* Seated players can switch to a vacant seat; a viewer without a seat can
                also take over one whose player disconnected (e.g. closed their tab). */}
            {(!seat.occupied || (!you && !seat.connected)) && (
              <button
                type="button"
                className="ml-auto shrink-0 cursor-pointer rounded-full border border-control-border bg-control-surface px-3 py-1.5 text-[11px] font-medium text-muted transition-colors hover:border-accent-deep hover:text-ink"
                onClick={() => onTakeSeat(seat.id)}
                aria-label={`${you ? "Switch" : "Take"} the ${seat.color} seat`}
              >
                {you ? "Switch here" : "Take seat"}
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="glass-blur flex h-64 flex-col overflow-hidden rounded-[18px] border border-player-border bg-(image:--player-surface)">
        <ChatBox
          title="Lobby chat"
          entries={chat}
          youSeatId={you?.id ?? null}
          canChat={canChat}
          onSend={onChat}
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {you?.isHost && (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-accent-deep bg-accent-deep px-5 py-2.5 text-xs font-medium text-white transition-[transform,filter] hover:-translate-y-px hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
            onClick={onStart}
            disabled={occupiedCount < 2}
            title={occupiedCount < 2 ? "At least two seats must be filled" : undefined}
          >
            <Play className="size-3.5 fill-current stroke-current" aria-hidden="true" />
            Start game
          </button>
        )}
        {canClaimHost && (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-control-border bg-control-surface px-4 py-2.5 text-xs font-medium"
            onClick={onClaimHost}
          >
            <Shield className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
            Claim host
          </button>
        )}
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-control-border bg-control-surface px-4 py-2.5 text-xs font-medium text-muted transition-colors hover:text-ink"
          onClick={onLeave}
        >
          <LogOut className="size-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden="true" />
          Leave lobby
        </button>
      </div>
    </section>
  );
}
