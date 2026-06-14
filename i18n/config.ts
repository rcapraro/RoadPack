// Locale configuration shared across server and client. Kept separate from
// the "use server" actions in locale.ts, which may only export async functions.

export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];

// French is the default: the team is French-speaking. English stays available
// through the in-app language switcher.
export const DEFAULT_LOCALE: Locale = "fr";

export const LOCALE_COOKIE = "NEXT_LOCALE";

// Native names shown in the language switcher.
export const LOCALE_LABELS: Record<Locale, string> = {
  fr: "Français",
  en: "English",
};

export function isLocale(value: string | undefined): value is Locale {
  return value != null && (LOCALES as readonly string[]).includes(value);
}
