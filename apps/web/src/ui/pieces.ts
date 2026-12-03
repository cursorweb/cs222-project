import type { DisplayPlayerColor } from "./shared";

/*
 * Piece and marble colors for every board and badge. Each color reads
 * `--piece-<color>-hi` (highlight), `-mid`, `-lo` (shadow side) and `-border`
 * from styles.css, so a theme restyles all pieces by overriding those variables.
 *
 * Tailwind only generates classes it can find written out in full, so every
 * color is spelled out below instead of being built from a template string.
 */

/** Rim and gradient only: Chinese Checkers marbles sit in holes that add their own depth. */
export const PIECE_FILL: Record<DisplayPlayerColor, string> = {
  dark: "border-[color:var(--piece-dark-border)] bg-[radial-gradient(circle_at_34%_28%,var(--piece-dark-hi),var(--piece-dark-mid)_48%,var(--piece-dark-lo)_100%)]",
  light: "border-[color:var(--piece-light-border)] bg-[radial-gradient(circle_at_34%_28%,var(--piece-light-hi),var(--piece-light-mid)_48%,var(--piece-light-lo)_100%)]",
  red: "border-[color:var(--piece-red-border)] bg-[radial-gradient(circle_at_34%_28%,var(--piece-red-hi),var(--piece-red-mid)_48%,var(--piece-red-lo)_100%)]",
  blue: "border-[color:var(--piece-blue-border)] bg-[radial-gradient(circle_at_34%_28%,var(--piece-blue-hi),var(--piece-blue-mid)_48%,var(--piece-blue-lo)_100%)]",
  green: "border-[color:var(--piece-green-border)] bg-[radial-gradient(circle_at_34%_28%,var(--piece-green-hi),var(--piece-green-mid)_48%,var(--piece-green-lo)_100%)]",
  yellow: "border-[color:var(--piece-yellow-border)] bg-[radial-gradient(circle_at_34%_28%,var(--piece-yellow-hi),var(--piece-yellow-mid)_48%,var(--piece-yellow-lo)_100%)]",
};

/** Raised-disc shading: a gloss on top, a shadow underneath, and a drop shadow. */
const PIECE_SHADOW: Record<DisplayPlayerColor, string> = {
  dark: "shadow-[inset_0_3px_5px_rgba(255,255,255,0.16),inset_0_-6px_9px_rgba(0,0,0,0.75),0_6px_12px_rgba(0,0,0,0.5)]",
  light: "shadow-[inset_0_3px_5px_rgba(255,255,255,0.85),inset_0_-6px_9px_color-mix(in_srgb,var(--piece-light-lo)_45%,transparent),0_6px_12px_rgba(0,0,0,0.45)]",
  red: "shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_color-mix(in_srgb,var(--piece-red-lo)_60%,transparent),0_6px_12px_rgba(0,0,0,0.4)]",
  blue: "shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_color-mix(in_srgb,var(--piece-blue-lo)_60%,transparent),0_6px_12px_rgba(0,0,0,0.4)]",
  green: "shadow-[inset_0_3px_5px_rgba(255,255,255,0.3),inset_0_-6px_9px_color-mix(in_srgb,var(--piece-green-lo)_60%,transparent),0_6px_12px_rgba(0,0,0,0.4)]",
  yellow: "shadow-[inset_0_3px_5px_rgba(255,255,255,0.36),inset_0_-6px_9px_color-mix(in_srgb,var(--piece-yellow-lo)_60%,transparent),0_6px_12px_rgba(0,0,0,0.4)]",
};

/** A full raised piece: Western Checkers pieces and the badges on player cards. */
export const PIECE_STYLES: Record<DisplayPlayerColor, string> = {
  dark: `${PIECE_FILL.dark} ${PIECE_SHADOW.dark}`,
  light: `${PIECE_FILL.light} ${PIECE_SHADOW.light}`,
  red: `${PIECE_FILL.red} ${PIECE_SHADOW.red}`,
  blue: `${PIECE_FILL.blue} ${PIECE_SHADOW.blue}`,
  green: `${PIECE_FILL.green} ${PIECE_SHADOW.green}`,
  yellow: `${PIECE_FILL.yellow} ${PIECE_SHADOW.yellow}`,
};

/** The crown drawn on a Western Checkers king, per side. */
export const CROWN_STYLES = {
  dark: "text-[color:var(--piece-dark-crown)]",
  light: "text-[color:var(--piece-light-crown)]",
} as const;
