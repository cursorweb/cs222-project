import { GraduationCap, Moon, Sparkles, Sun, type LucideIcon } from "lucide-react";

/** Each theme is a `:root[data-theme="…"]` block of color variables in styles.css. */
export type ThemeId = "dark" | "light" | "glass" | "uiuc";

export const THEMES: readonly { id: ThemeId; label: string; icon: LucideIcon }[] = [
  { id: "dark", label: "Dark", icon: Moon },
  { id: "light", label: "Light", icon: Sun },
  { id: "glass", label: "Glass", icon: Sparkles },
  { id: "uiuc", label: "UIUC", icon: GraduationCap },
];

const STORAGE_KEY = "arcade-theme";

function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

/** The saved theme, or dark. Storage can be blocked (private mode), so never throw. */
export function readStoredTheme(): ThemeId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isThemeId(stored) ? stored : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The theme still applies for this visit.
  }
}
