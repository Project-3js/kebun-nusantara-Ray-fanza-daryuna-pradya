import { ID } from './id';

/**
 * Languages (v1.3). Every player-facing text is written in English in the source and looked
 * up in a dictionary for the chosen language, with the English text as the key, so a missing
 * translation shows English rather than nothing. Bahasa Indonesia is the default.
 *
 * Placeholders in braces are filled from `params`: t('{name} placed.', { name }).
 */
export type Language = 'id' | 'en';
export const LANGUAGES: readonly Language[] = ['id', 'en'];
export const DEFAULT_LANGUAGE: Language = 'id';
/** Each language named in itself, for the language switch. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { id: 'Bahasa Indonesia', en: 'English' };

const DICTIONARIES: Readonly<Record<Language, Readonly<Record<string, string>> | null>> = { id: ID, en: null };

let current: Language = DEFAULT_LANGUAGE;
const listeners = new Set<(language: Language) => void>();

export function isLanguage(v: unknown): v is Language {
  return typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);
}

const REMEMBERED = 'kebun-language';

/**
 * The language last chosen on this device, kept in local storage as well as with the other
 * settings, so the loading screen and title appear in it before the settings have loaded.
 */
export function rememberedLanguage(): Language {
  try {
    const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(REMEMBERED);
    return isLanguage(v) ? v : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

function remember(lang: Language): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(REMEMBERED, lang);
  } catch {
    // Storage blocked: the setting is still saved with the others.
  }
}

export function language(): Language {
  return current;
}

export function setLanguage(next: Language): void {
  remember(next);
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  if (next === current) return;
  current = next;
  for (const fn of listeners) fn(next);
}

/** Called whenever the language changes (signs in the 3D world redraw themselves). */
export function onLanguageChange(fn: (language: Language) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type Params = Readonly<Record<string, string | number>>;

/** The text in a given language. */
export function translate(lang: Language, text: string, params?: Params): string {
  const template = DICTIONARIES[lang]?.[text] ?? text;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in params ? String(params[key]) : whole));
}

/** The text in the current language. */
export function t(text: string, params?: Params): string {
  return translate(current, text, params);
}

/** Whether the dictionary has the text (for tests: every text must be translated). */
export function hasTranslation(lang: Language, text: string): boolean {
  const dict = DICTIONARIES[lang];
  return dict === null || text in dict;
}

/**
 * Marks an English text kept in a constant (a table of labels, say) as one the game shows,
 * translated where it is displayed with t(). Returns the text unchanged; the translation test
 * finds the marked texts and checks each has a translation.
 */
export function mark<T extends string>(text: T): T {
  return text;
}
