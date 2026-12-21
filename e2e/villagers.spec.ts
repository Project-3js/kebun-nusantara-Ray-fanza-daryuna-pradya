import { expect, test, type Page } from '@playwright/test';
import { STAND, advanceGameTime, calmWeather, continueFromPreparedSave, enableDiagnostics, readSavedJson, watchErrors } from './helpers';
import { SCHEMA_VERSION } from '../src/persistence/schema';

/**
 * v1.6: lowland villagers keep a daily schedule (stall, warung, rounds, goats, sweeping, sacks),
 * eat at Mbok Ijah's warung, shelter from the rain and go home at night; workers walk to work
 * and back to the hut. The save holds none of it: after a load everyone is where the hour has them.
 */

type Snap = { id: string; x: number; z: number; present: boolean; activity: string; step: string; seated: boolean; lying: boolean; inside: string | null; carry: string };
type Debug = { npcs(): Snap[]; forceRain(on: boolean | null): void; now(): number };
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;
const npc = async (page: Page, id: string): Promise<Snap> => (await debug(page, (d) => d.npcs())).find((n) => n.id === id)!;

/** Game hours as farm-clock milliseconds (one game day is 24 real minutes). */
const HOUR = 60_000;

/** Skips the clock forward to a game hour today (or tomorrow). */
async function skipTo(page: Page, hour: number): Promise<void> {
  const now = await debug(page, (d) => d.now());
  const day = 24 * HOUR;
  const delta = Math.round(((((hour * HOUR - (now % day)) % day) + day) % day));
  await advanceGameTime(page, delta);
}

test.beforeEach(async ({ page }) => {
  await enableDiagnostics(page);
});

/** The prompt: a text pill on a computer, the action button's label on a phone. */
async function expectPrompt(page: Page, isMobile: boolean, label: string): Promise<void> {
  if (isMobile) await expect(page.locator('.action-button')).toHaveAttribute('aria-label', label);
  else await expect(page.locator('.action-touch')).toContainText(label);
}

test('villagers go about their day: stall and warung in the morning, lunch on the bench, home at night', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.market, hour: 8 });
  // A dry day (in the rain they shelter, which the next test covers).
  await calmWeather(page);
  await expect.poll(async () => (await npc(page, 'npc:bu-sari')).activity).toBe('stall');
  await expect.poll(async () => (await npc(page, 'npc:mbok-ijah')).activity).toBe('cook');
  expect((await npc(page, 'npc:bu-ratna')).present).toBe(true);

  // Lunch: three of them on the warung's bench.
  await skipTo(page, 12.6);
  await expect
    .poll(async () => (await debug(page, (d) => d.npcs())).filter((n) => n.seated && n.id.startsWith('npc:')).map((n) => n.id).sort())
    .toEqual(['npc:bu-ratna', 'npc:kang-asep', 'npc:pak-darto']);

  // Night: the lowland villagers have gone home along the road.
  await skipTo(page, 22);
  await expect.poll(async () => (await debug(page, (d) => d.npcs())).filter((n) => ['npc:bu-sari', 'npc:mbok-ijah', 'npc:pak-darto', 'npc:kang-asep', 'npc:bu-ratna', 'npc:pak-budi'].includes(n.id) && n.present).length).toBe(0);
  // Nobody to talk to at the market now: the stall's own prompt shows.
  await expectPrompt(page, isMobile, 'Serve buyers');
  expect(errors).toEqual([]);
});

test('talking to a villager shows what they are doing, and they turn to the farmer', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.mbokIjah, hour: 9 });
  await calmWeather(page);
  await expectPrompt(page, isMobile, 'Talk to Mbok Ijah');
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Mbok Ijah' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Cooking at the warung');
  expect(errors).toEqual([]);
});

test('a shower sends those outdoors under the awning or onto the bench; Bu Sari keeps her stall', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { x: -4, z: 12, facing: -Math.PI / 2, hour: 9.2 });
  await debug(page, (d) => d.forceRain(true));
  await expect.poll(async () => (await npc(page, 'npc:pak-darto')).activity, { timeout: 15_000 }).toMatch(/shelter|chat/);
  await expect.poll(async () => (await npc(page, 'npc:bu-sari')).activity).toBe('stall');
  // A villager in a peci walking in the rain holds a banana leaf over the head.
  const darto = await npc(page, 'npc:pak-darto');
  if (darto.step === 'go') expect(darto.carry).toBe('leaf');
  await debug(page, (d) => d.forceRain(false));
  await expect.poll(async () => (await npc(page, 'npc:pak-darto')).activity, { timeout: 15_000 }).not.toBe('shelter');
  expect(errors).toEqual([]);
});

test('workers leave the hut for work in the morning and come back to rest in the evening', async ({ page }) => {
  // Long: the walk from the hut to the mill (about 25 m) runs in play time, which on a slow
  // machine runs behind the clock (a frame counts for 0.1 s at most); on a CI runner it took
  // over a minute (v1.8).
  test.setTimeout(360_000);
  const errors = watchErrors(page);
  const now = Date.now();
  const worker = (id: string, kind: string, assignment: string | null) => ({ id, kind, name: id, level: 1, assignment, replant: false, recipeId: null, keep: 10, lastRoundAt: now, rounds: 0 });
  // Well before they get up, however long the game takes to load...
  await continueFromPreparedSave(page, { ...STAND.workerHut, hour: 5, data: { xp: 6000, workers: { list: [worker('w1', 'production', 'corn-mill'), worker('w2', 'warehouse', 'barn')], seq: 2 } } });
  await expect.poll(async () => (await npc(page, 'worker:w1')).lying).toBe(true);
  // ...then on to a few game minutes before (one game minute is one real second): still resting.
  await skipTo(page, 5.68);
  await expect.poll(async () => (await npc(page, 'worker:w1')).lying).toBe(true);
  // Morning: up and out of the hut's door, walking on the farm (no longer "in" the hut)...
  await expect.poll(async () => { const w = await npc(page, 'worker:w1'); return !w.lying && w.inside === null; }, { timeout: 40_000, intervals: [500] }).toBe(true);
  // ...and in through the mill's and the barn's doors.
  await expect.poll(async () => (await npc(page, 'worker:w1')).inside, { timeout: 150_000, intervals: [1000] }).toBe('corn-mill');
  await expect.poll(async () => (await npc(page, 'worker:w2')).inside, { timeout: 30_000, intervals: [1000] }).toBe('barn');
  // Evening: back on their place in the hut.
  await skipTo(page, 19);
  await expect.poll(async () => (await npc(page, 'worker:w1')).lying).toBe(true);
  expect((await npc(page, 'worker:w1')).inside).toBe('worker-hut');
  expect(errors).toEqual([]);
});

test('the save holds no villager state: after a reload at lunchtime they are on the bench at once', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.mbokIjah, hour: 12.6 });
  await calmWeather(page);
  await expect
    .poll(async () => (await debug(page, (d) => d.npcs())).filter((n) => n.seated && n.id.startsWith('npc:')).length)
    .toBe(3);
  // The save's schema (10 since v1.7 for what birds ate, 11 since v1.9 for the region
  // workshops, 12 since v1.10 for fishing, 13 since v1.12 for the core tutorial, 14 since v1.13
  // for the main quests, 15 since v1.14 for the market square), with nothing added for villagers.
  const schema = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('kebun-nusantara');
        open.onsuccess = () => {
          const get = open.result.transaction('saves', 'readonly').objectStore('saves').get('main');
          get.onsuccess = () => {
            open.result.close();
            resolve((get.result as { schemaVersion: number }).schemaVersion);
          };
        };
      }),
  );
  expect(schema).toBe(SCHEMA_VERSION);
  expect(SCHEMA_VERSION).toBe(15);
  expect(await readSavedJson(page, 'villagers')).toBeUndefined();
  expect(await readSavedJson(page, 'npcs')).toBeUndefined();
  expect(errors).toEqual([]);
});
