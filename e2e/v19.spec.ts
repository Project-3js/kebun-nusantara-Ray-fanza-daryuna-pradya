import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { xpForLevel } from '../src/config/progression';
import { CROSSINGS, KALI, crossingEnds, levelAt, nearKali } from '../src/world/kali';
import { naturalHeight } from '../src/world/terrain';
import { FACILITY_SITES, facilityFront } from '../src/world/layout';
import { continueFromPreparedSave, enableDiagnostics, openMenuOnLowQuality, readSavedJson, startNewGame, watchErrors } from './helpers';

/**
 * v1.9: for phones first. The season pill explains itself when tapped; skipping the tutorial on
 * a touch screen shows the controls once; the Guide says what the game is for and shows the
 * controls. Each outer region has a workshop to build; the kali runs from the hills into the
 * embung and out again, crossed on stones and a footbridge; farms saved by v1.8 load with
 * anything in the way moved aside.
 */

type Debug = {
  player(): { x: number; y: number; z: number };
  advanceTime(ms: number): number;
  npcs(): Array<{ id: string; x: number; z: number; activity: string }>;
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

async function press(isMobile: boolean, target: Locator): Promise<void> {
  if (isMobile) await target.tap();
  else await target.click();
}

const ALL_REGIONS = ['tropical-lowland', 'highland-plantation', 'spice-garden', 'fruit-orchard'];

test('the season pill explains itself when tapped', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { x: -8.2, z: 3.2, facing: -Math.PI / 2 });
  const pill = page.locator('.env-pill');
  await expect(pill.locator('.env-pill__season-day')).toHaveText(/^day \d+\/10$/);
  await press(isMobile, pill);
  const tip = page.locator('.env-tip');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(/(Rainy|Dry) season, day \d+ of 10/);
  await expect(tip).toContainText('planted now give one more at harvest');
  await expect(tip).toContainText(/(Dry|Rainy) season in /);
  await expect(pill).toHaveAttribute('aria-expanded', 'true');
  await press(isMobile, pill);
  await expect(tip).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('skipping the tutorial on a touch screen shows the controls, once', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await startNewGame(page);
  const card = page.getByLabel('Tutorial');
  await press(isMobile, card.getByRole('button', { name: 'Skip tutorial' }));
  await press(isMobile, card.getByRole('button', { name: 'Skip, keep tips' }));
  const guide = page.getByRole('dialog', { name: 'Guide' });
  if (!isMobile) {
    // With a keyboard and mouse: no card, the note says where the Guide is.
    await expect(page.locator('.toast').filter({ hasText: 'Tips will show the way' })).toBeVisible();
    await expect(guide).toHaveCount(0);
    expect(errors).toEqual([]);
    return;
  }
  await expect(guide).toBeVisible();
  await expect(guide).toContainText('How to play on a touch screen');
  for (const part of ['Joystick', 'The view', 'Tap things', 'Big button', 'Tools', 'Top buttons']) await expect(guide.getByRole('heading', { name: part })).toBeVisible();
  await expect(guide).toContainText('Pinch with two fingers to zoom');
  await guide.getByRole('button', { name: 'Got it, let’s play' }).tap();
  await expect(guide).toHaveCount(0);
  // Replaying and skipping again does not show it a second time.
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Replay the tutorial' }).tap();
  await card.getByRole('button', { name: 'Skip tutorial' }).tap();
  await card.getByRole('button', { name: 'Skip everything' }).tap();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.toast').filter({ hasText: 'Tutorial and tips off' })).toBeVisible();
  await expect(guide).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the Guide says what the game is for, and shows the controls for the device in hand', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { x: -8.2, z: 3.2, facing: -Math.PI / 2 });
  await press(isMobile, page.getByRole('button', { name: 'Guide' }));
  const guide = page.getByRole('dialog', { name: 'Guide' });
  await expect(guide.getByRole('heading', { name: 'Your goal' })).toBeVisible();
  await expect(guide).toContainText('Areas open: 1 of 4');
  await press(isMobile, guide.getByRole('tab', { name: 'Controls' }));
  if (isMobile) await expect(guide.getByRole('heading', { name: 'Joystick' })).toBeVisible();
  else await expect(guide).toContainText('W A S D or arrows');
  expect(errors).toEqual([]);
});

test('a region workshop: build the tea house from its site and make jam in it', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  const site = FACILITY_SITES['tea-house'];
  const front = facilityFront(site, 1.0);
  await continueFromPreparedSave(page, {
    x: front.x,
    z: front.z,
    facing: site.rotY + Math.PI,
    coins: 1000,
    items: [{ itemId: 'strawberry', quantity: 8 }],
    hour: 20,
    data: { regions: ALL_REGIONS, xp: xpForLevel(6), levelRewardsClaimed: 6 },
  });
  // Pak Made is home for the evening, out of the way.
  await expect.poll(async () => (await debug(page, (d) => d.npcs())).find((n) => n.id === 'npc:pak-made')?.activity).toBe('rest');
  const action = isMobile ? page.locator('.action-touch') : page.locator('.prompt');
  await expect(action).toContainText('Look at the building site');
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
  const panel = page.getByRole('dialog', { name: 'Tea house' });
  await expect(panel).toContainText('Recipes here: dried tea, strawberry jam, ground coffee');
  await press(isMobile, panel.getByRole('button', { name: /Build for/ }));
  await expect(page.locator('.toast').filter({ hasText: 'Tea house built!' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'buildings')).toContainEqual(expect.objectContaining({ id: 'tea-house', owned: true }));
  await press(isMobile, panel.getByRole('button', { name: 'Make Strawberry jam' }));
  await expect(panel).toContainText(/In progress\s*Strawberry jam/);
  await expect(panel.getByRole('button', { name: 'Make Strawberry jam' })).toBeEnabled();
  expect(await readSavedJson(page, 'coins')).toBe(700);
  expect(errors).toEqual([]);
});

const bridge = CROSSINGS.find((c) => c.kind === 'bridge')!;
const [west, east] = crossingEnds(bridge, 1.0).sort((a, b) => a.x - b.x);
const eastward = Math.atan2(east.x - west.x, east.z - west.z);
const shift = (p: { x: number; z: number }) => ({ x: p.x + bridge.dx * 3, z: p.z + bridge.dz * 3 });
const toWater = (p: { x: number; z: number }) => {
  const k = nearKali(p.x, p.z, naturalHeight);
  return k ? k.d - k.w : Infinity;
};

/** Walks straight on towards `to` (W, or the joystick pushed up), the camera turned that way, until `until`; returns the highest point. */
async function walkUntil(page: Page, isMobile: boolean, to: { x: number; z: number }, until: (p: { x: number; y: number; z: number }) => boolean): Promise<number> {
  await page.evaluate((t) => (window as unknown as { __kebunDebug: { lookToward(x: number, z: number): void } }).__kebunDebug.lookToward(t.x, t.z), to);
  let highest = -Infinity;
  if (isMobile) {
    const zone = page.getByLabel('Movement area: press and drag to walk');
    const box = (await zone.boundingBox())!;
    const x = box.x + box.width * 0.4;
    const y = box.y + box.height * 0.6;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 70, { steps: 4 });
  } else await page.keyboard.down('KeyW');
  await expect
    .poll(
      async () => {
        const p = await debug(page, (d) => d.player());
        highest = Math.max(highest, p.y);
        return until(p);
      },
      { timeout: 30_000, intervals: [100] },
    )
    .toBe(true);
  if (isMobile) await page.mouse.up();
  else await page.keyboard.up('KeyW');
  return highest;
}

test('the kali: the farmer crosses on the footbridge, up on its deck', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { x: west.x, z: west.z, facing: eastward, hour: 10 });
  const highest = await walkUntil(page, isMobile, east, (p) => p.x > east.x - 0.4);
  const level = levelAt(bridge.id, KALI[bridge.id][bridge.i]!.s, naturalHeight);
  expect(highest).toBeGreaterThan(level + 0.3);
  expect(errors).toEqual([]);
});

test('the kali: beside the bridge the water stops the farmer at its edge', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  const from = shift(west);
  await continueFromPreparedSave(page, { x: from.x, z: from.z, facing: eastward, hour: 10 });
  await walkUntil(page, isMobile, shift(east), (p) => toWater(p) < 0.6);
  // Still pushing: he stays on the bank.
  await page.waitForTimeout(500);
  const stopped = await debug(page, (d) => d.player());
  expect(toWater(stopped)).toBeGreaterThan(0);
  expect(stopped.x).toBeLessThan(bridge.x);
  expect(errors).toEqual([]);
});

test('the kali: a farmer saved where a stream now runs stands on its bank when the farm opens', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  // In the middle of the southern stream, well away from the bridge (as an older save could have him).
  const spill = KALI.spill;
  const inWater = spill.find((p) => p.s > spill[bridge.i]!.s + 9)!;
  expect(toWater(inWater)).toBeLessThan(0);
  await continueFromPreparedSave(page, { x: inWater.x, z: inWater.z, facing: 0, hour: 10 });
  const at = await debug(page, (d) => d.player());
  expect(toWater(at)).toBeGreaterThan(0);
  expect(Math.hypot(at.x - inWater.x, at.z - inWater.z)).toBeLessThan(4);
  // And he can walk off along the bank.
  const away = { x: at.x + (at.x - inWater.x) * 3, z: at.z + (at.z - inWater.z) * 3 };
  await walkUntil(page, isMobile, away, (p) => Math.hypot(p.x - at.x, p.z - at.z) > 1.5);
  expect(errors).toEqual([]);
});

test('a farm saved by v1.8 loads: the workshops added, a coop in the way moved with its hens', async ({ page }) => {
  const errors = watchErrors(page);
  const record = JSON.parse(readFileSync(new URL('../tests/fixtures/v1.8-save.json', import.meta.url), 'utf8')) as { data: { structures: Array<{ id: string; gx: number; gz: number; house?: unknown }> } };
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
  await expect(page.locator('.save-dot--saved')).toBeVisible();
  // Saved again in v1.9's shape: the coop moved off the tea house's site, the fence put away.
  await expect.poll(async () => ((await readSavedJson(page, 'buildings')) as unknown[]).length).toBe(5);
  const structures = (await readSavedJson(page, 'structures')) as typeof record.data.structures;
  const coop = structures.find((s) => s.id === 'structure-1')!;
  const was = record.data.structures.find((s) => s.id === 'structure-1')!;
  expect(coop.house).toEqual(was.house);
  expect([coop.gx, coop.gz]).not.toEqual([was.gx, was.gz]);
  expect(structures.map((s) => s.id)).toEqual(['structure-1', 'structure-3']);
  expect(await readSavedJson(page, 'storedStructures')).toEqual({ 'wood-fence': 1 });
  expect(errors).toEqual([]);
});
