export const LOCALES = ["ru", "uz"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ru";

export const SESSION_COOKIE = "ks_session";
export const LOCALE_COOKIE = "ks_locale";
export const THEME_COOKIE = "ks_theme";
export const THEMES = ["light", "dark"] as const;
export const SESSION_DAYS = 14;
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // предел bcrypt

export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);
