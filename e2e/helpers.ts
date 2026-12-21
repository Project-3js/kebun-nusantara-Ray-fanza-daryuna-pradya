import { expect, type Locator, type Page } from '@playwright/test';
import { BUILDINGS } from '../src/config/production';
import { createBuildingState } from '../src/game/state';
import { SOW } from '../src/crafting/minigames';

/**
 * The region workshops' states as a new farm has them (v1.9, schema 11: every building is in
 * the save). Tests that set the mill and the sambal kitchen themselves add these after them.
 */
export const WORKSHOP_STATES = BUILDINGS.filter((b) => !['corn-mill', 'sambal-kitchen'].includes(b.id)).map(createBuildingState);

/** Collects console errors and uncaught exceptions so tests can assert a clean run. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/**
 * Opens the title screen. Low graphics quality keeps software-rendered CI browsers
 * responsive; it is a real player-facing setting, chosen through the real UI. The game
 * starts in Bahasa Indonesia; these tests check its English texts, so English is chosen
 * with the language switch on the title screen first (tests/i18n.spec.ts covers Indonesian).
 */
export async function openMenuOnLowQuality(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Kebun\s*Nusantara/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Low' }).click();
  await expect(page.getByRole('radio', { name: 'Low' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function startNewGame(page: Page): Promise<void> {
  await openMenuOnLowQuality(page);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
}

export interface SavePatch {
  x: number;
  z: number;
  facing: number;
  items?: Array<{ itemId: string; quantity: number }>;
  coins?: number;
  /** Any other top-level save fields to overwrite, e.g. xp or regions. */
  data?: Record<string, unknown>;
  /**
   * The farm clock's hour to continue at (v1.6): villagers keep a daily schedule, so tests that
   * meet them pick a time of day when they are out on the farm.
   */
  hour?: number;
}

/** Stand points in front of each facility (see src/world/layout.ts). */
export const STAND = {
  // v1.14: the market is a square of its own by the west gapura: behind Bu Sari's counter,
  // facing the buyers' side (north); the seed kiosk across the square, facing it (south).
  market: { x: -24.6, z: 11.4, facing: Math.PI },
  seedShop: { x: -24.6, z: 4.6, facing: Math.PI },
  barn: { x: -8.2, z: 3.2, facing: -Math.PI / 2 },
  board: { x: -6.15, z: -0.9, facing: -Math.PI / 2 },
  mill: { x: 4.6, z: -4.3, facing: Math.PI },
  highlandGate: { x: 0, z: -53.2, facing: Math.PI },
  // v1.14: south of the field by the fruit trees, its door to the north.
  workerHut: { x: -9.5, z: 12.8, facing: 0 },
  // In front of her warung's bench (v1.6), across the table from where she cooks (v1.14: on the
  // market square).
  mbokIjah: { x: -30.6, z: 8.4, facing: 0 },
  shrine: { x: -32.2, z: -20.4, facing: -2.4 },
  /** South of an open meadow at grid (24, -10): a 3×3 coop placed ahead lands exactly there. */
  meadow: { x: 25.5, z: -11.6, facing: 0 },
} as const;

/**
 * Starts a new game through the UI, then edits the saved farm in IndexedDB (re-computing
 * the integrity checksum in the page, as the game does) and continues it. This places the
 * farmer at a facility with known items, so economy flows can be tested without long walks.
 */
export async function continueFromPreparedSave(page: Page, patch: SavePatch): Promise<void> {
  await startNewGame(page);
  await expect(page.locator('.hud')).toHaveAttribute('data-saving', 'saved');
  await patchSaveAndContinue(page, patch);
}

/**
 * From a farm being played: saves, goes to the title, changes the save as `patch` says (the
 * farmer's place, the backpack…) and continues it (v1.12; before, part of the one above).
 */
export async function patchSaveAndContinue(page: Page, patch: SavePatch): Promise<void> {
  await page.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('button', { name: 'Save and return to title' }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
  await page.evaluate(async (p) => {
    const fnv = (t: string): string => {
      let h = 0x811c9dc5;
      for (let i = 0; i < t.length; i++) {
        h ^= t.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      return (h >>> 0).toString(16).padStart(8, '0');
    };
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kebun-nusantara');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const rec = await new Promise<{ data: Record<string, unknown>; checksum: string }>((res) => {
      const g = db.transaction('saves').objectStore('saves').get('main');
      g.onsuccess = () => res(g.result);
    });
    const data = rec.data as { player: unknown; backpack: { stacks: unknown }; coins: number; tutorial: { status: string } };
    data.player = { x: p.x, z: p.z, facing: p.facing };
    if (p.items) data.backpack.stacks = p.items;
    if (p.coins !== undefined) data.coins = p.coins;
    if (p.data) Object.assign(data, p.data);
    if (p.hour !== undefined) {
      // One game day lasts 24 real minutes (config/environment.ts DAY_MS).
      const DAY = 24 * 60_000;
      const d = data as unknown as { clockOffsetMs?: number };
      const t = Date.now() + (d.clockOffsetMs ?? 0);
      const shift = (((p.hour / 24 - (t % DAY) / DAY) % 1) + 1) % 1;
      d.clockOffsetMs = (d.clockOffsetMs ?? 0) + Math.round(shift * DAY);
    }
    data.tutorial.status = 'skipped';
    rec.checksum = fnv(JSON.stringify(rec.data));
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('saves', 'readwrite');
      tx.objectStore('saves').put(rec);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, patch);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
}

/** Reads a JSON value from the main save straight out of IndexedDB. */
export function readSavedJson(page: Page, path: string): Promise<unknown> {
  return page.evaluate(
    (keyPath) =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open('kebun-nusantara');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('saves', 'readonly').objectStore('saves').get('main');
          get.onsuccess = () => {
            open.result.close();
            let v: unknown = get.result?.data;
            for (const k of keyPath.split('.')) v = (v as Record<string, unknown> | undefined)?.[k];
            resolve(v);
          };
        };
      }),
    path,
  );
}

/** Reads a number from the main save straight out of IndexedDB. */
export function readSaved(page: Page, field: 'coins' | 'warehouseItems'): Promise<number> {
  return page.evaluate(
    (f) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('kebun-nusantara');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('saves', 'readonly').objectStore('saves').get('main');
          get.onsuccess = () => {
            const d = get.result?.data;
            open.result.close();
            if (f === 'coins') resolve(d?.coins ?? -1);
            else resolve(((d?.warehouse?.storage?.stacks ?? []) as Array<{ quantity: number }>).reduce((n, s) => n + s.quantity, 0));
          };
        };
      }),
    field,
  );
}

/**
 * Moves the farm’s time forward while playing, through the game’s own time advancement
 * (the same routine sleeping uses). Needs the debug flag; see enableDiagnostics.
 */
export async function advanceGameTime(page: Page, ms: number): Promise<void> {
  await page.evaluate((delta) => (window as unknown as { __kebunDebug: { advanceTime(ms: number): number } }).__kebunDebug.advanceTime(delta), ms);
}

/**
 * Keeps the farm dry (v1.6): villagers take shelter when it rains, on the warung's bench among
 * other places, so tests that meet them at a set hour also set the weather. Needs the debug flag.
 */
export async function calmWeather(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { __kebunDebug: { forceRain(on: boolean | null): void } }).__kebunDebug.forceRain(false));
}

/** Turns on the read-only diagnostics and the test time skip for every page load. */
export async function enableDiagnostics(page: Page): Promise<void> {
  await page.addInitScript(() => window.localStorage.setItem('kebun-debug', '1'));
}

/**
 * Simulates time passing while the game is closed: raises the farm clock offset stored in
 * the save (with its checksum), so the next Continue processes the elapsed time through the
 * normal load-time catch-up. Call it from the title screen.
 */
export async function advanceSavedClock(page: Page, ms: number): Promise<void> {
  await page.evaluate(async (delta) => {
    const fnv = (t: string): string => {
      let h = 0x811c9dc5;
      for (let i = 0; i < t.length; i++) {
        h ^= t.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      return (h >>> 0).toString(16).padStart(8, '0');
    };
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kebun-nusantara');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const rec = await new Promise<{ data: { clockOffsetMs: number }; checksum: string }>((res) => {
      const g = db.transaction('saves').objectStore('saves').get('main');
      g.onsuccess = () => res(g.result);
    });
    rec.data.clockOffsetMs += delta;
    rec.checksum = fnv(JSON.stringify(rec.data));
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('saves', 'readwrite');
      tx.objectStore('saves').put(rec);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, ms);
}

/**
 * Rain waters crops, and the weather follows the clock, so a test that expects a “Water”
 * step needs dry weather. This moves the farm’s time (through the game clock; needs
 * enableDiagnostics) to the next stretch with no rain in the lowland for `dryMs`.
 */
export async function moveToDryWeather(page: Page, dryMs = 12 * 60_000): Promise<void> {
  const { rainedOn } = await import('../src/environment/environment');
  const { WEATHER_SLOT_MS } = await import('../src/config/environment');
  const now = await page.evaluate(() => Date.now());
  // The game clock may already run slightly ahead of this reading; allow a margin.
  const margin = 5_000;
  // A sowing's head start (v1.12) counts a crop as planted up to 12% of its growing time
  // earlier, so the dry spell must reach back a minute too: landing one second into a dry slot
  // after rain, a crop sown at once counted as watered by that rain (v1.14).
  const back = 60_000;
  if (!rainedOn('tropical-lowland', now - back, now + margin + dryMs)) return;
  let t = (Math.floor(now / WEATHER_SLOT_MS) + 1) * WEATHER_SLOT_MS;
  while (rainedOn('tropical-lowland', t, t + back + margin + dryMs)) t += WEATHER_SLOT_MS;
  await advanceGameTime(page, t + back - now);
}

/**
 * Presses and holds the action control (v1.11, reeling a fish in): E on a keyboard, a finger on
 * the action button on a phone. Returns how to let go.
 */
export async function holdAction(page: Page, isMobile: boolean): Promise<() => Promise<void>> {
  if (!isMobile) {
    await page.keyboard.down('KeyE');
    return () => page.keyboard.up('KeyE');
  }
  const box = (await page.locator('.action-button').boundingBox())!;
  const point = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  return async () => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  };
}

/** Whether the page is a touch screen (the phone project), to tap rather than click. */
async function isTouch(page: Page): Promise<boolean> {
  return page.evaluate(() => matchMedia('(pointer: coarse)').matches);
}

/**
 * v1.12: the Guide, the Journal and Build are in the Menu (☰) at the top right, which pauses
 * the game while it is open. Opens the Menu and picks one; the Menu closes and it opens.
 */
export async function fromMenu(page: Page, name: 'Guide' | 'Journal' | 'Build'): Promise<void> {
  const touch = await isTouch(page);
  const go = (l: Locator): Promise<void> => (touch ? l.tap() : l.click());
  await go(page.getByRole('button', { name: /^Menu/ }));
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await go(menu.getByRole('button', { name: name === 'Journal' ? /^Journal/ : name }));
  await expect(menu).toHaveCount(0);
}

/**
 * Sows a plot's three seeds (the sowing row must be showing). v1.13: a seed that misses its
 * hole is lost, so each press is timed in the page against the swing (the row carries the time
 * it started): a key press or a tap on the row, sent while the seed is over its hole. A press the
 * page couldn't send in time is not sent at all, and the next pass over the hole is used.
 */
export async function sowSeeds(page: Page): Promise<number> {
  const touch = await isTouch(page);
  const bar = page.getByRole('status', { name: 'Sowing' });
  await expect(bar).toBeVisible();
  for (let i = 1; i <= SOW.seeds; i += 1) {
    await expect(bar).toContainText(`Seed ${i} of ${SOW.seeds}`);
    const sent = await page.evaluate(
      async ({ touch, hole, period }) => {
        const row = document.querySelector<HTMLElement>('.sow');
        if (!row) return false;
        const start = Number(row.dataset.startedAt);
        const since = (): number => performance.now() - start;
        // The seed is over its hole twice a swing: on the way out and on the way back.
        const next = (): number => {
          const now = since();
          const k = Math.floor(now / period);
          return [k, k + 1, k + 2].flatMap((c) => [c * period + (hole / 2) * period, c * period + (1 - hole / 2) * period]).filter((at) => at > now + 450).sort((a, b) => a - b)[0]!;
        };
        for (let tries = 0; tries < 8; tries += 1) {
          const at = next();
          // Woken well before, then the last stretch waited out here: a slow frame of the game
          // can't land in between (a timer fires only between frames).
          await new Promise((r) => setTimeout(r, Math.max(0, at - since() - 400)));
          while (since() < at - 2) {
            /* waiting out the last stretch */
          }
          if (Math.abs(since() - at) > 60) continue;
          if (touch) row.querySelector('.sow__row')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true }));
          else {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true, cancelable: true }));
            window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));
          }
          return true;
        }
        return false;
      },
      { touch, hole: SOW.holes[i - 1]!, period: SOW.periodMs },
    );
    expect(sent, `seed ${i} sent over its hole`).toBe(true);
  }
  await expect(bar).toBeHidden();
  return 0;
}

/**
 * v1.14: buyers walk to the stall from the gapura (ten seconds or more, every 20 to 50 seconds);
 * this calls one straight to the counter, of `kind` if given (the stall must be open).
 */
export async function callBuyer(page: Page, kind?: 'regular' | 'hurried' | 'haggler' | 'bulk'): Promise<void> {
  await page.evaluate((k) => (window as unknown as { __kebunDebug: { summonBuyer(kind?: string): void } }).__kebunDebug.summonBuyer(k), kind);
  await expect(page.getByRole('dialog', { name: 'Market stall' }).getByRole('region', { name: /^Buyer: / })).toBeVisible();
}

/**
 * v1.12: serves the buyer at the open market stall: puts what they ask for on the scale, one
 * at a time from the crates, and hands it over. Returns what was sold and for how much each.
 * v1.14: with nobody at the counter yet, one is called there (callBuyer).
 */
export async function serveBuyer(page: Page): Promise<{ itemId: string; name: string; quantity: number; offer: number }> {
  const touch = await isTouch(page);
  const go = (l: Locator): Promise<void> => (touch ? l.tap() : l.click());
  const stall = page.getByRole('dialog', { name: 'Market stall' });
  const buyer = stall.getByRole('region', { name: /^Buyer: / });
  await expect(stall).toBeVisible();
  if (!(await buyer.isVisible())) await callBuyer(page);
  await expect(buyer).toBeVisible();
  const crate = stall.locator('.crate.is-asked');
  const quantity = await stall.locator('.scale__slot').count();
  const name = (await crate.locator('.crate__name').textContent()) ?? '';
  const offerText = (await stall.locator('.stall__sum').textContent()) ?? '';
  const offer = Number(/×\s*(\d+)/.exec(offerText)?.[1] ?? NaN);
  const itemId = await crate.evaluate((el) => el.closest('li')?.getAttribute('data-item') ?? '');
  for (let i = 0; i < quantity; i += 1) await go(crate);
  await expect(stall.locator('.scale__slot.is-full')).toHaveCount(quantity);
  await go(stall.getByRole('button', { name: 'Hand over' }));
  await expect(buyer).toBeHidden();
  return { itemId, name, quantity, offer };
}
