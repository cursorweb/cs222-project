/** Small helpers so every server log line has the same shape. */

/** Never put a full seat token in a log; six characters identify a player well enough. */
export function shortToken(token: string): string {
  return token.slice(0, 6);
}

export type LogLevel = "info" | "warn" | "error";

/** Emits `[lobby ABC123] event key=value key=value` on the appropriate console channel. */
export function log(
  level: LogLevel,
  code: string,
  event: string,
  fields: Record<string, string | number | null | undefined> = {},
): void {
  const details = Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}=${value}`)
    .join(" ");
  const line = `[lobby ${code}] ${event}${details ? ` ${details}` : ""}`;
  if (level === "warn") console.warn(line);
  else if (level === "error") console.error(line);
  else console.log(line);
}
