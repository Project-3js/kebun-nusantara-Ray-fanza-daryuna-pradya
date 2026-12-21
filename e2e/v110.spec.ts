import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { FISHING_SPOTS } from '../src/config/fishing';
import { continueFromPreparedSave, enableDiagnostics, holdAction, openMenuOnLowQuality, readSavedJson, startNewGame, watchErrors, fromMenu } from './helpers';

/**
 * v1.10, from the QA notes: a lighter HUD with the next step in the quest card, each tool
 * explained, brighter nights, the seed list in plain sight, and fishing at the embung and the
 * kali (save schema 12).
 */

type Debug = {
  fishing(): { spot?: string; phase?: string; fish?: string | null; ended?: string } | null;
  fishCaught(): Record<string, number>;
  fishBite(): void;
  fishTug(o: { calm?: number; thrash?: boolean; distance?: number; tension?: number }): boolean;
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

async function press(isMobile: boolean, target: Locator): Promise<void> {
  if (isMobile) await target.tap();
  else await target.click();
}

async function act(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
}

async function expectAction(page: Page, isMobile: boolean, label: string): Promise<void> {
  if (isMobile) await expect(page.locator('.action-button')).toHaveAttribute('aria-label', label);
  else await expect(page.locator('.action-touch')).toContainText(label);
}

const embung = FISHING_SPOTS.find((s) => s.id === 'embung')!;
const facingWater = Math.atan2(embung.bob.x - embung.stand.x, embung.bob.z - embung.stand.z);

test('fishing at the embung: cast, the float bobs, strike, reel in, and the fish is in the Journal', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { x: embung.stand.x, z: embung.stand.z, facing: facingWater, hour: 10 });
  await expectAction(page, isMobile, 'Fish here');
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('wait');
  await expectAction(page, isMobile, 'Reel in');
  await expect(page.locator('.fishing-cue')).toContainText('Wait for the float to bob');

  // A bite: the button asks to strike.
  await debug(page, (d) => d.fishBite());
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('bite');
  await expect(page.locator('.fishing-cue')).toContainText('A bite! Strike now!');
  await act(page, isMobile);
  // v1.11: the tug, reeled in by holding (e2e/v111.spec.ts tries it out; here the fish is put
  // right by the landing, calm, so a moment's hold brings it in).
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('fight');
  await expect(page.getByRole('status', { name: 'Reel it in' })).toBeVisible();
  const fish = (await debug(page, (d) => d.fishing()?.fish))!;
  await page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.fishTug({ calm: 60, distance: 0.01 }));
  const letGo = await holdAction(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('landed');
  await letGo();
  const card = page.getByRole('dialog');
  await expect(card).toContainText('A new fish!');
  await press(isMobile, card.getByRole('button', { name: 'Keep in backpack' }));
  await expect(page.locator('.toast').filter({ hasText: 'is in your backpack' })).toBeVisible();
  await expect.poll(() => debug(page, (d) => d.fishCaught())).toEqual({ [fish]: 1 });
  await expect.poll(async () => JSON.stringify(await readSavedJson(page, 'fishing')), { timeout: 20_000 }).toContain(`"${fish}":1`);
  // The line went out again.
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('wait');

  // The next one gets away: struck, but never reeled in.
  await debug(page, (d) => d.fishBite());
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('bite');
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('fight');
  await page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.fishTug({ calm: 60, distance: 0.999 }));
  await expect(page.locator('.toast').filter({ hasText: 'got away' })).toBeVisible();
  await expectAction(page, isMobile, 'Fish here');

  // The Journal: one of eight fish found.
  await fromMenu(page, 'Journal');
  await press(isMobile, page.getByRole('tab', { name: 'Fish 1/8' }));
  await expect(page.locator('.fish-list__item:not(.is-unknown)')).toHaveCount(1);
  await expect(page.locator('.fish-list__item.is-unknown')).toHaveCount(7);
  await expect(page.locator('.fish-list__count')).toContainText('Caught 1');
  expect(errors).toEqual([]);
});

test('walking away stops fishing; a cast line is reeled in with the button', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { x: embung.stand.x, z: embung.stand.z, facing: facingWater, hour: 10 });
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('wait');
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.ended)).toBe('reeled-in');
  await expect(page.locator('.toast').filter({ hasText: 'You reel in your line.' })).toBeVisible();
  // Cast again, then walk off.
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('wait');
  if (isMobile) {
    const zone = (await page.getByLabel('Movement area: press and drag to walk').boundingBox())!;
    const cx = zone.x + zone.width * 0.4;
    const cy = zone.y + zone.height * 0.6;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy + 70, { steps: 4 });
    await page.waitForTimeout(800);
    await page.mouse.up();
  } else {
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyS');
  }
  await expect.poll(() => debug(page, (d) => d.fishing()?.ended)).toMatch(/moved|away/);
  await expect(page.locator('.fishing-cue')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the quest card shows the next step with Show it; the seed list opens from Seeds; a tool explains itself once', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, {
    x: -1.9,
    z: -0.15,
    facing: 0,
    hour: 10,
    items: [
      { itemId: 'seed-corn', quantity: 5 },
      { itemId: 'seed-chili', quantity: 3 },
    ],
  });
  // The field's first-meeting tip (v1.8) comes three seconds in, and the quest card steps
  // aside while it shows; on a slow machine that is before the checks below, so the tip is let
  // come and sent away first.
  const tip = page.getByRole('complementary', { name: 'Tip' });
  await expect(tip).toContainText('Field:');
  await press(isMobile, tip.getByRole('button', { name: 'Got it' }));
  await expect(tip).toHaveCount(0);
  const card = page.getByLabel('Current quest');
  await expect(card).toContainText('A first harvest');
  await expect(card.locator('.tracker__next')).toContainText('Start farming');
  await expect(card.getByRole('button', { name: 'Show it' })).toBeVisible();

  // Seeds: the list opens at once, with where to buy more; choosing closes it.
  const seeds = page.getByRole('button', { name: /^Seeds: / });
  await press(isMobile, seeds);
  const menu = page.getByRole('menu', { name: 'Choose seeds' });
  await expect(menu).toContainText('Which seeds to plant?');
  await expect(menu).toContainText('More kinds of seeds are sold at the seed kiosk in the market.');
  await press(isMobile, menu.getByRole('menuitemradio', { name: /Chili/ }));
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Seeds: Chili' })).toBeVisible();
  // Tapping elsewhere closes the list too.
  await press(isMobile, page.getByRole('button', { name: 'Seeds: Chili' }));
  await expect(menu).toBeVisible();
  await press(isMobile, card.locator('.tracker__quest'));
  await expect(menu).toHaveCount(0);

  // The hoe explains itself the first time only.
  await press(isMobile, page.getByRole('button', { name: 'Hoe' }));
  await expect(page.locator('.tool-tip')).toContainText('Tills a grassy plot so it can be planted.');
  await press(isMobile, page.getByRole('button', { name: 'Auto' }));
  await press(isMobile, page.getByRole('button', { name: 'Hoe' }));
  await expect(page.locator('.tool-tip')).toHaveCount(0);

  // The Guide's Controls tab explains every tool.
  await fromMenu(page, 'Guide');
  await press(isMobile, page.getByRole('tab', { name: 'Controls' }));
  await expect(page.getByRole('heading', { name: 'What each tool does' })).toBeVisible();
  await expect(page.locator('.ctl-tools li')).toHaveCount(7);
  await expect(page.locator('.ctl-tools')).toContainText('Clears weeds. Gives fiber.');
  expect(errors).toEqual([]);
});

test('brighter nights are on by default and can be turned off', async ({ page }) => {
  const errors = watchErrors(page);
  await startNewGame(page);
  await page.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  const toggle = page.getByRole('checkbox', { name: 'Brighter nights' });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect.poll(() => page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('kebun-nusantara');
    r.onsuccess = () => {
      const g = r.result.transaction('settings').objectStore('settings').getAll();
      g.onsuccess = () => res(JSON.stringify(g.result));
    };
  }))).toContain('"brightNights":false');
  expect(errors).toEqual([]);
});

test('a farm saved by v1.9.1 loads with nothing caught yet', async ({ page }) => {
  const errors = watchErrors(page);
  const record = JSON.parse(readFileSync(new URL('../tests/fixtures/v1.9.1-save.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  await enableDiagnostics(page);
  await openMenuOnLowQuality(page);
  await page.evaluate(async (rec) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kebun-nusantara');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('saves', 'readwrite');
      tx.objectStore('saves').put({ ...rec, slot: 'main' });
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, record);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
  await fromMenu(page, 'Journal');
  await expect(page.getByRole('tab', { name: 'Fish 0/8' })).toBeVisible();
  expect(await debug(page, (d) => d.fishCaught())).toEqual({});
  expect(errors).toEqual([]);
});
