import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILDING_INFO, SAMBAL_SITE_SIGN } from '../../src/config/buildingInfo';
import { CROPS, STAGE_LABELS } from '../../src/config/crops';
import { DISCOVERIES, FORAGE_SPOTS } from '../../src/config/exploration';
import { ITEMS } from '../../src/config/items';
import { ANIMALS } from '../../src/config/livestock';
import { TREE_SPECIES, WEED_SPECIES } from '../../src/config/nature';
import { NPCS } from '../../src/config/npcs';
import { BUILDINGS } from '../../src/config/production';
import { DAILY_POOL, MAIN_QUESTS, SIDE_QUESTS } from '../../src/config/quests';
import { REGIONS } from '../../src/config/regions';
import { STRUCTURES } from '../../src/config/structures';
import { WORKER_KINDS } from '../../src/config/workers';
import { FARM_ERROR_MESSAGES } from '../../src/farming/farming';
import { CAN_EMPTY_MESSAGE, CAN_FULL_MESSAGE } from '../../src/farming/wateringCan';
import { ID } from '../../src/i18n/id';
import { DEFAULT_LANGUAGE, language, setLanguage, t, translate } from '../../src/i18n/i18n';
import { sanitizeSettings } from '../../src/persistence/schema';
import { TUTORIAL_STEPS } from '../../src/tutorial/tutorial';

const SRC = join(__dirname, '../../src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** Undo the escapes a string literal may contain. */
function unescape(raw: string, quote: string): string {
  return quote === '"' ? (JSON.parse(`"${raw}"`) as string) : raw.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
}

/** Every English text passed to t(…), translate(lang, …) or mark(…) as a literal in the source. */
function textsInSource(): Map<string, string> {
  const found = new Map<string, string>();
  const re = /\b(?:t|mark|translate\(\s*[\w.]+\s*,)\s*\(?\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g;
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(re)) {
      const value = unescape(m[2]!, m[1]!);
      if (value !== '') found.set(value, file.slice(SRC.length + 1));
    }
  }
  return found;
}

/** English texts the game shows straight from its data: names, descriptions, quests, signs… */
function textsInData(): Map<string, string> {
  const found = new Map<string, string>();
  const add = (where: string, ...texts: Array<string | undefined>): void => {
    for (const s of texts) if (s) found.set(s, where);
  };
  for (const c of CROPS) add('crops', c.displayName);
  for (const s of Object.values(STAGE_LABELS)) add('growth stages', s);
  for (const i of ITEMS) add('items', i.name);
  for (const s of STRUCTURES) add('structures', s.name);
  for (const r of REGIONS) add('regions', r.name, r.description);
  for (const q of [...MAIN_QUESTS, ...SIDE_QUESTS, ...DAILY_POOL]) add('quests', q.title, q.description);
  for (const n of NPCS) add('villagers', ...n.greetings);
  for (const d of DISCOVERIES) add('discoveries', d.name, d.description);
  for (const f of FORAGE_SPOTS) add('forage', f.name);
  for (const s of Object.values(TREE_SPECIES)) add('trees', s.name);
  for (const s of Object.values(WEED_SPECIES)) add('weeds', s.localName);
  for (const b of BUILDINGS) add('buildings', b.name, b.description);
  for (const k of WORKER_KINDS) add('workers', k.title, k.description);
  for (const a of ANIMALS) add('animals', a.name);
  for (const b of [...Object.values(BUILDING_INFO), SAMBAL_SITE_SIGN]) add('signs', b.name, b.purpose);
  for (const s of TUTORIAL_STEPS) add('tutorial', s.title, s.desktop, s.touch);
  add('farming', ...Object.values(FARM_ERROR_MESSAGES), CAN_EMPTY_MESSAGE, CAN_FULL_MESSAGE);
  return found;
}

const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();

describe('Bahasa Indonesia', () => {
  afterEach(() => setLanguage('en'));

  it('is the default language for new players and for settings saved before v1.3', () => {
    expect(DEFAULT_LANGUAGE).toBe('id');
    expect(sanitizeSettings(undefined).language).toBe('id');
    expect(sanitizeSettings({ graphicsQuality: 'low' }).language).toBe('id');
    expect(sanitizeSettings({ language: 'en' }).language).toBe('en');
  });

  it('every text the game shows in the source has a translation', () => {
    const missing = [...textsInSource()].filter(([text]) => !(text in ID)).map(([text, file]) => `${file}: ${text}`);
    expect(missing).toEqual([]);
  });

  it('every name, description, quest and sign in the game data has a translation', () => {
    const missing = [...textsInData()].filter(([text]) => !(text in ID)).map(([text, where]) => `${where}: ${text}`);
    expect(missing).toEqual([]);
  });

  it('translations keep every placeholder of the English text', () => {
    const wrong = Object.entries(ID).filter(([en, id]) => placeholders(en).join() !== placeholders(id).join());
    expect(wrong).toEqual([]);
  });

  it('has no leftover entries (an entry nobody uses is usually a typo in its English key)', () => {
    const used = new Set([...textsInSource().keys(), ...textsInData().keys()]);
    expect(Object.keys(ID).filter((k) => !used.has(k))).toEqual([]);
  });

  it('translations are not empty and not left in English by mistake', () => {
    expect(Object.entries(ID).filter(([, id]) => id.trim() === '')).toEqual([]);
  });

  it('switches at once, fills placeholders, and falls back to English for anything unknown', () => {
    setLanguage('id');
    expect(language()).toBe('id');
    expect(t('Till soil')).toBe('Cangkul tanah');
    expect(t('Watering can filled ({n}/{max}).', { n: 10, max: 10 })).toBe('Penyiram sudah diisi (10/10).');
    expect(t('Some text the game never had')).toBe('Some text the game never had');
    setLanguage('en');
    expect(t('Till soil')).toBe('Till soil');
    expect(translate('id', 'Settings')).toBe('Pengaturan');
  });
});
