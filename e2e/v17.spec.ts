import { expect, test, type Page } from '@playwright/test';
import { getCrop } from '../src/config/crops';
import { DAY_MS } from '../src/config/environment';
import { plotLayout, slotFor } from '../src/config/gameConfig';
import { SEASONS_SINCE, SEASON_MS } from '../src/config/seasons';
import { rainedOn } from '../src/environment/environment';
import { POND_COLLIDER, PUMP, ROPE_POST } from '../src/world/sawah';
import { continueFromPreparedSave, enableDiagnostics, readSavedJson, watchErrors, sowSeeds } from './helpers';

/** v1.7: the sawah reworked (water that makes sense, birds, a new look) and a quicker tutorial. */

const FIELD = slotFor('plot-0-0')!;
const FIELD_INDEX = plotLayout().findIndex((s) => s.id === 'plot-0-0');

type Flock = { plotId: string; phase: string; leftBecause: string | null };
type Debug = {
  tutorial(id?: string): { id: string | null; status: string } | null;
  now(): number;
  birds(plotId?: string, t?: number): { flock: Flock | null };
  pump(): { left: number; water: number };
  player(): { x: number; z: number };
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

async function act(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
}

async function expectAction(page: Page, isMobile: boolean, label: string): Promise<void> {
  if (isMobile) await expect(page.locator('.action-button')).toHaveAttribute('aria-label', label);
  else await expect(page.locator('.action-touch')).toContainText(label);
}

async function press(isMobile: boolean, button: ReturnType<Page['getByRole']>): Promise<void> {
  if (isMobile) await button.tap();
  else await button.click();
}

test('the tutorial’s harvest step: skip the wait, the corn ripens at once, harvest it and go on', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  const plots = plotLayout().map((s) => ({ id: s.id, state: s.id === 'plot-0-0' ? { kind: 'tilled' } : { kind: 'wild' } }));
  await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 3 }], data: { plots } });
  await expectAction(page, isMobile, 'Plant corn');
  await act(page, isMobile);
  await sowSeeds(page);
  await expect.poll(() => readSavedJson(page, `plots.${FIELD_INDEX}.state.kind`)).toBe('planted');

  // On the harvest step the corn still has most of its minute to go (v1.8: corn takes a
  // minute): the card says how long, and offers to skip the wait.
  await debug(page, (d) => d.tutorial('harvest'));
  const card = page.getByLabel('Tutorial');
  await expect(card).toContainText('Harvest');
  await expect(card.locator('.coach__wait')).toContainText(/Ready in 0:[0-5]\d\./);
  const skip = card.getByRole('button', { name: 'Skip the wait' });
  await press(isMobile, skip);

  // Ripe at once: the harvest is still the player's to do, and it finishes the step.
  await expect(skip).toHaveCount(0);
  await expectAction(page, isMobile, 'Harvest corn');
  await act(page, isMobile);
  await expect.poll(async () => (await debug(page, (d) => d.tutorial()))?.id).toBe('sell');
  await expect.poll(() => readSavedJson(page, `plots.${FIELD_INDEX}.state.kind`)).toBe('tilled');
  expect(errors).toEqual([]);
});

test('the tutorial’s harvest step with nothing growing: skip the step', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0 });
  await debug(page, (d) => d.tutorial('harvest'));
  const card = page.getByLabel('Tutorial');
  await expect(card.locator('.coach__wait')).toContainText('Nothing quick is growing');
  await press(isMobile, card.getByRole('button', { name: 'Skip this step' }));
  await expect.poll(async () => (await debug(page, (d) => d.tutorial()))?.id).toBe('sell');
  // Remembered: the save carries on from the next step.
  await expect.poll(() => readSavedJson(page, 'tutorial.stepIndex')).toBe(7);
  expect(errors).toEqual([]);
});

const GROW = getCrop('rice')!.growthDurationSec * 1000;
const PADDY0 = plotLayout().findIndex((s) => s.id === 'paddy-0');

/**
 * A farm clock in the given season, at a morning hour on a day when no rain falls on the lowland
 * for the next quarter of an hour (rain would water the rice and flood the paddies by itself).
 */
function seasonClock(id: 'rainy' | 'dry'): { offset: number; at: number } {
  const now = Date.now();
  let k = Math.ceil((now - SEASONS_SINCE) / SEASON_MS) + 1;
  if ((k % 2 === 0) !== (id === 'rainy')) k++;
  for (let day = 1; day < 9; day++) {
    for (const hour of [9, 10, 14, 15]) {
      const at = SEASONS_SINCE + k * SEASON_MS + day * DAY_MS + (hour / 24) * DAY_MS;
      if (id === 'rainy' || !rainedOn('tropical-lowland', at - GROW, at + 15 * 60_000)) return { offset: at - now, at };
    }
  }
  throw new Error('no dry morning found');
}

/** A farm in a season with rice on the first paddy (planted `ago` ms before), standing somewhere. */
async function sawahFarm(page: Page, season: 'rainy' | 'dry', where: { x: number; z: number; facing: number; items?: Array<{ itemId: string; quantity: number }> }, ago: number, extra: Record<string, unknown> = {}): Promise<void> {
  const { offset, at } = seasonClock(season);
  const plots = plotLayout().map((slot) => ({
    id: slot.id,
    state: slot.id === 'paddy-0' ? { kind: 'planted', cropId: 'rice', plantedAt: at - ago, wateredAt: null, fertilized: false } : slot.id === 'paddy-2' ? { kind: 'tilled' } : { kind: 'wild' },
  }));
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...where, data: { plots, clockOffsetMs: offset, lastSeenAt: at, workers: { list: [], seq: 0 }, ...extra } });
}

test('dry season: the watering can is no use on a paddy; the rice waits for the pump', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  const paddy = slotFor('paddy-0')!;
  // (No compost in the backpack: with some, compost is offered first.)
  await sawahFarm(page, 'dry', { x: paddy.x, z: paddy.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 2 }] }, 60_000);
  await expectAction(page, isMobile, 'Needs water');
  if (!isMobile) await expect(page.locator('.action-touch')).toContainText('pump by the embung');
  // Picking the can by hand changes nothing.
  if (isMobile) await page.getByRole('button', { name: /^Water:/ }).tap();
  else await page.keyboard.press('Digit4');
  await expectAction(page, isMobile, 'Needs water');
  // Pressing does nothing (on a phone the action button can't be pressed at all).
  if (isMobile) await expect(page.locator('.action-button')).toBeDisabled();
  else await act(page, isMobile);
  await page.waitForTimeout(500);
  expect(await readSavedJson(page, `plots.${PADDY0}.state.wateredAt`)).toBeNull();
  expect(errors).toEqual([]);
});

test('dry season: the pump by the embung floods the rice; then it has nothing to do', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await sawahFarm(page, 'dry', { x: PUMP.stand.x, z: PUMP.stand.z, facing: Math.atan2(PUMP.x - PUMP.stand.x, PUMP.z - PUMP.stand.z) }, 60_000);
  await expectAction(page, isMobile, 'Start the water pump (1 paddy)');
  const water = (await debug(page, (d) => d.pump())).water;
  expect(water).toBeLessThan(-0.85);
  await act(page, isMobile);
  await expect(page.locator('.toast').filter({ hasText: 'The pump floods 1 paddy.' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, `plots.${PADDY0}.state.wateredAt`)).not.toBeNull();
  expect((await debug(page, (d) => d.pump())).left).toBeGreaterThan(5);
  await expectAction(page, isMobile, 'Water pump');
  if (!isMobile) await expect(page.locator('.action-touch')).toContainText('No rice in the paddies needs water now.');
  expect(errors).toEqual([]);
});

test('rainy season: the rains keep the paddies flooded; the pump is for the dry season', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await sawahFarm(page, 'rainy', { x: PUMP.stand.x, z: PUMP.stand.z, facing: Math.atan2(PUMP.x - PUMP.stand.x, PUMP.z - PUMP.stand.z) }, 60_000);
  await expectAction(page, isMobile, 'Water pump');
  if (!isMobile) await expect(page.locator('.action-touch')).toContainText('The rains keep the paddies flooded now');
  // The embung is full.
  expect((await debug(page, (d) => d.pump())).water).toBeGreaterThan(-0.7);
  expect(errors).toEqual([]);
});

test('birds: the tali kaleng chases a flock off; one left alone eats, and that is saved', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  // At the post, facing it; rice on the first paddy well on its way to ripe.
  await sawahFarm(page, 'dry', { x: ROPE_POST.stand.x, z: ROPE_POST.stand.z, facing: 0 }, GROW * 0.85);
  await expectAction(page, isMobile, 'Pull the tali kaleng');
  await debug(page, (d) => d.birds('paddy-0'));
  await expectAction(page, isMobile, 'Pull the tali kaleng: birds on the rice!');
  await act(page, isMobile);
  // Off they go (still flying off, or gone already).
  await expect.poll(async () => {
    const f = (await debug(page, (d) => d.birds())).flock;
    return f === null ? 'gone' : f.leftBecause;
  }).toMatch(/rope|gone/);
  // Another flock, left alone: it eats from the paddy. (It comes down as if it had been feeding
  // for 29 of its 30 seconds already: on a slow machine play time runs behind the clock, as a
  // frame counts for 0.1 s at most. The 30 seconds themselves are unit-tested.)
  await debug(page, (d) => d.birds('paddy-0', 29));
  await expect(page.locator('.toast').filter({ hasText: 'The bondol ate some of the rice' })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => readSavedJson(page, `plots.${PADDY0}.state.pecked`)).toBe(1);
  expect(errors).toEqual([]);
});

test('the farmer can no longer walk into the embung', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard walk');
  const errors = watchErrors(page);
  // North-east of the embung, facing it.
  await sawahFarm(page, 'rainy', { x: POND_COLLIDER.x + 0.6, z: POND_COLLIDER.z - 4.3, facing: -0.14 }, 60_000);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3500);
  await page.keyboard.up('KeyW');
  const p = await debug(page, (d) => d.player());
  const r = Math.hypot(p.x - POND_COLLIDER.x, p.z - POND_COLLIDER.z);
  // Walked up to the edge, and no further.
  expect(r).toBeGreaterThan(POND_COLLIDER.r + 0.3);
  expect(r).toBeLessThan(POND_COLLIDER.r + 0.7);
  expect(errors).toEqual([]);
});
