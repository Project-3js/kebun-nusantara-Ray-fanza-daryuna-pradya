import { expect, test, type Page } from '@playwright/test';
import { advanceGameTime, continueFromPreparedSave, enableDiagnostics, readSavedJson, watchErrors } from './helpers';

/** Inside the farmhouse, between the door and the bed, facing the bed (−x). */
const NEAR_BED = { x: -13.6, z: -9.6, facing: -Math.PI / 2 };
/** In front of the farmhouse steps, facing the door (−z). */
const IN_FRONT = { x: -13, z: -1.8, facing: Math.PI };
/** On the ground just west of the house: near the bed as the crow flies, but outside. */
const OUTSIDE_WEST = { x: -16.6, z: -9.9, facing: Math.PI / 2 };
/** Where the farmer gets up: beside the bed's open side (see bedSideSpot). */
const BESIDE_BED = { x: -13.9, z: -10.15 };
/** The bed's footprint (x −15.47…−14.43, z −10.97…−8.93). */
const BED_MAX_X = -14.43;
const FLOOR_Y = 1.26;
const MORNING = /^0[6-7]:\d\d/;
const DAY_MS = 24 * 60_000;

interface DebugPlayer {
  x: number;
  y: number;
  z: number;
  facing: number;
  pose: { x: number; y: number; z: number; pitch: number; lying: boolean };
}

async function player(page: Page): Promise<DebugPlayer> {
  return page.evaluate(() => (window as unknown as { __kebunDebug: { player(): DebugPlayer } }).__kebunDebug.player());
}

async function house(page: Page): Promise<{ open: boolean; level: string }> {
  return page.evaluate(() => (window as unknown as { __kebunDebug: { house(): { open: boolean; level: string } } }).__kebunDebug.house());
}

/** Moves the farm’s time forward to the next `hour`:00 through the game’s own clock. */
async function goToHour(page: Page, hour: number): Promise<void> {
  const now = await page.evaluate(() => (window as unknown as { __kebunDebug: { advanceTime(ms: number): number } }).__kebunDebug.advanceTime(0));
  const into = now % DAY_MS;
  await advanceGameTime(page, (hour * 60_000 - into + DAY_MS) % DAY_MS || DAY_MS);
}

const goToEvening = (page: Page): Promise<void> => goToHour(page, 22);

async function gameTimeLabel(page: Page): Promise<string> {
  return (await page.locator('.env-pill__time').innerText()).trim();
}

test.describe('desktop: the farmhouse and its bed', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard flow');

  test('walk up the steps and through the door: the floor carries the farmer and the roof opens', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...IN_FRONT, items: [] });
    expect(await house(page)).toEqual({ open: false, level: 'ground' });
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await player(page)).z, { timeout: 20_000 }).toBeLessThan(-8.2);
    await page.keyboard.up('KeyW');
    const p = await player(page);
    expect(p.y).toBeCloseTo(FLOOR_Y, 2);
    expect(Math.abs(p.x - IN_FRONT.x)).toBeLessThan(0.3);
    expect(await house(page)).toEqual({ open: true, level: 'house' });
    // Out again: down the steps, the roof closes and the farmer is on the ground.
    await page.keyboard.down('KeyS');
    await expect.poll(async () => (await player(page)).z, { timeout: 20_000 }).toBeGreaterThan(-3);
    await page.keyboard.up('KeyS');
    expect((await player(page)).y).toBeLessThan(0.05);
    await expect.poll(() => house(page)).toEqual({ open: false, level: 'ground' });
    expect(errors).toEqual([]);
  });

  test('the bed can’t be used from outside the house, even standing right beside it', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...OUTSIDE_WEST, items: [] });
    await goToEvening(page);
    await expect(page.locator('.toolbar')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator('.action-touch').filter({ hasText: /bed/i })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('sleep in bed: walk to it, lie down, wake beside it at 06:00; control returns and it survives a reload', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...NEAR_BED, items: [] });
    // By day the bed explains when it can be used.
    await goToHour(page, 12);
    await expect(page.locator('.action-touch')).toContainText('Too early for bed');
    await goToEvening(page);
    await expect(page.locator('.action-touch')).toContainText('Sleep in bed');
    const offsetBefore = (await readSavedJson(page, 'clockOffsetMs')) as number;

    // Cancelling changes nothing.
    await page.keyboard.press('KeyE');
    const dialog = page.getByRole('dialog', { name: 'Sleep until morning?' });
    await expect(dialog).toContainText('You’ll wake at 06:00');
    await dialog.getByRole('button', { name: 'Stay up' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => readSavedJson(page, 'clockOffsetMs')).toBe(offsetBefore);
    expect((await player(page)).pose.lying).toBe(false);

    // Sleep: the farmer lies down on the mattress, and stays there through the night.
    await page.keyboard.press('KeyE');
    await dialog.getByRole('button', { name: 'Sleep' }).click();
    await expect(page.locator('.hud--asleep')).toHaveCount(1);
    await expect.poll(async () => (await player(page)).pose.lying, { timeout: 15_000 }).toBe(true);
    const lying = (await player(page)).pose;
    expect(lying.pitch).toBeCloseTo(-Math.PI / 2, 3);
    expect(lying.x).toBeLessThan(BED_MAX_X);
    expect(lying.y).toBeGreaterThan(FLOOR_Y + 0.5);
    const wake = page.getByRole('button', { name: /Good morning/ });
    await expect(wake).toBeVisible({ timeout: 20_000 });
    await expect(wake).toContainText('06:00');
    expect((await player(page)).pose.lying).toBe(true);
    await expect.poll(() => readSavedJson(page, 'clockOffsetMs')).toBeGreaterThan(offsetBefore);
    // The save never has the farmer in bed: it holds the spot beside it.
    // Exactly the spot (v1.6.1: the farmer used to stop up to 8 cm short of it).
    expect(await readSavedJson(page, 'player.x')).toBeCloseTo(BESIDE_BED.x, 2);

    // Waking: up beside the bed, clear of it, and control returns. v1.8: the card says how,
    // and Enter does it.
    await expect(wake.locator('.wake__cue')).toHaveText(/Click or press Enter to start the day/);
    await page.keyboard.press('Enter');
    await expect(wake).toHaveCount(0);
    await expect.poll(async () => (await player(page)).pose.pitch, { timeout: 10_000 }).toBe(0);
    await expect(page.locator('.hud--asleep')).toHaveCount(0);
    const up = await player(page);
    expect(up.x).toBeCloseTo(BESIDE_BED.x, 2);
    expect(up.z).toBeCloseTo(BESIDE_BED.z, 2);
    expect(up.x - 0.35).toBeGreaterThan(BED_MAX_X);
    expect(up.y).toBeCloseTo(FLOOR_Y, 2);
    expect(await gameTimeLabel(page)).toMatch(MORNING);
    await page.keyboard.press('KeyB');
    await expect(page.getByRole('complementary', { name: 'Backpack' })).toBeVisible();
    await page.keyboard.press('KeyB');
    // Right after waking it is too early for bed again: no repeated sleeping.
    await expect(page.locator('.action-touch')).toContainText('Too early for bed');

    // After a reload: still morning, standing beside the bed (never restored lying down).
    const offset = (await readSavedJson(page, 'clockOffsetMs')) as number;
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
    expect(await gameTimeLabel(page)).toMatch(MORNING);
    expect(await readSavedJson(page, 'clockOffsetMs')).toBeGreaterThanOrEqual(offset);
    const reloaded = await player(page);
    expect(reloaded.pose.lying).toBe(false);
    expect(reloaded.pose.pitch).toBe(0);
    expect(reloaded.y).toBeCloseTo(FLOOR_Y, 2);
    expect(reloaded.x).toBeCloseTo(BESIDE_BED.x, 2);
    expect(errors).toEqual([]);
  });
});

test.describe('phone: sleeping by touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('tap the bed’s action, confirm Sleep, lie down, and tap through the morning to get up', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...NEAR_BED, items: [] });
    await goToEvening(page);
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Sleep in bed');
    await action.tap();
    const dialog = page.getByRole('dialog', { name: 'Sleep until morning?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Sleep' }).tap();
    await expect.poll(async () => (await player(page)).pose.lying, { timeout: 15_000 }).toBe(true);
    const wake = page.getByRole('button', { name: /Good morning/ });
    await expect(wake).toContainText('06:00', { timeout: 20_000 });
    await expect(wake.locator('.wake__cue')).toHaveText(/Tap anywhere to start the day/);
    await wake.tap();
    await expect(wake).toHaveCount(0);
    await expect.poll(async () => (await player(page)).pose.pitch, { timeout: 10_000 }).toBe(0);
    expect(await gameTimeLabel(page)).toMatch(MORNING);
    await expect.poll(() => readSavedJson(page, 'clockOffsetMs')).toBeGreaterThan(0);
    // The action button works again after getting up.
    await expect(action).toHaveAttribute('aria-label', /Bed|Nothing/);
    expect(errors).toEqual([]);
  });
});
