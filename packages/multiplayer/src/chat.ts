import type { AnyPlayerColor } from "@arcade/games";

/** Quick reactions anyone in a lobby can send. The server rejects anything else. */
export const REACTIONS = ["👍", "😂", "😮", "😢", "😡", "🎉", "🔥", "👏"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Longest chat message, in characters (emoji count as one). */
export const CHAT_MAX_LENGTH = 200;
/** How many chat entries a lobby keeps; older ones drop off. */
export const CHAT_HISTORY_LIMIT = 50;

/** A logged chat line: a seated player's message or reaction. Spectator reactions are never logged. */
export interface ChatEntry {
  id: number;
  at: number;
  seatId: number;
  color: AnyPlayerColor;
  name?: string;
  kind: "text" | "reaction";
  text: string;
}

export function isReaction(value: unknown): value is Reaction {
  return typeof value === "string" && (REACTIONS as readonly string[]).includes(value);
}

/**
 * Cleans up a chat message: control characters and line breaks become spaces,
 * runs of whitespace collapse, and the ends are trimmed. Returns null when
 * nothing is left or the message is longer than CHAT_MAX_LENGTH.
 */
export function normalizeChatText(raw: string): string | null {
  const text = raw.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
  if (text.length === 0) return null;
  if (Array.from(text).length > CHAT_MAX_LENGTH) return null;
  return text;
}

export interface RateLimit {
  /** Most actions allowed inside one window. */
  limit: number;
  windowMs: number;
}

/** Chat messages per connection: 5 every 5 seconds. */
export const CHAT_RATE_LIMIT: RateLimit = { limit: 5, windowMs: 5_000 };
/** Reactions per connection: 6 every 3 seconds. */
export const REACTION_RATE_LIMIT: RateLimit = { limit: 6, windowMs: 3_000 };

/**
 * Sliding-window rate limiter. `times` holds the timestamps of recent allowed
 * actions; returns whether this one is allowed and the timestamps to keep.
 */
export function allowRate(
  times: readonly number[],
  now: number,
  { limit, windowMs }: RateLimit,
): { allowed: boolean; times: number[] } {
  const recent = times.filter((time) => now - time < windowMs);
  if (recent.length >= limit) return { allowed: false, times: recent };
  return { allowed: true, times: [...recent, now] };
}
