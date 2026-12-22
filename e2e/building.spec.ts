import { expect, test } from '@playwright/test';
import { STAND, advanceGameTime, advanceSavedClock, continueFromPreparedSave, enableDiagnostics, readSavedJson, watchErrors, fromMenu } from './helpers';

test.skip(({ isMobile }) => isMobile, 'desktop building flows');

const COOP_WITH_HENS = {
  structures: [{ id: 'structure-1', kind: 'chicken-coop', gx: 24, gz: -10, rot: 0, house: { level: 1, animals: [{ fedAt: null }, { fedAt: null }], storage: { capacity: 6, maxItems: 8, stacks: [] } } }],
  structureSeq: 1,
};

test('building: place a chicken coop where it fits, and it is saved', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.meadow, coins: 1000, data: { xp: 300, levelRewardsClaimed: 4 } });
  await expect(page.locator('.env-pill')).toContainText(/\d\d:\d\d/);
  await fromMenu(page, 'Build');
  await page.getByRole('dialog', { name: 'Build' }).getByRole('button', { name: 'Place Chicken coop' }).click();
  const bar = page.getByRole('region', { name: 'Placement' });
  await expect(bar).toContainText('Ready to place');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.toast').filter({ hasText: 'Chicken coop placed.' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'structures.0.kind')).toBe('chicken-coop');
  await expect.poll(() => readSavedJson(page, 'coins')).toBe(880);
  await expect(page.locator('.action-touch')).toContainText('Open the chicken coop');
  expect(errors).toEqual([]);
});

test('building: a torch placed at night lights its surroundings, and goes dark by day', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.meadow, coins: 500 });
  type Light = { id: string | null; intensity: number; x: number; z: number };
  type Debug = { advanceTime(ms: number): number; lights(): { budget: number; sources: string[]; lights: Light[] } };
  const debug = (): Promise<{ budget: number; sources: string[]; lights: Light[] }> => page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.lights());
  const goToHour = async (hour: number): Promise<void> => {
    const day = 24 * 60_000;
    const now = await page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.advanceTime(0));
    await advanceGameTime(page, (hour * 60_000 - (now % day) + day) % day || day);
  };
  await goToHour(22);
  await expect(page.locator('.env-pill')).toContainText('22:');
  // Low graphics quality (as in all tests) still has one real light. v1.13: the village's street
  // lamps share it, so before the torch it may be on a lamp, never anywhere else.
  expect((await debug()).budget).toBe(1);
  expect((await debug()).lights.every((l) => l.intensity === 0 || (l.id ?? '').startsWith('village:'))).toBe(true);

  await fromMenu(page, 'Build');
  await page.getByRole('dialog', { name: 'Build' }).getByRole('tab', { name: 'Decor' }).click();
  await page.getByRole('dialog', { name: 'Build' }).getByRole('button', { name: 'Place Bamboo torch' }).click();
  await expect(page.getByRole('region', { name: 'Placement' })).toContainText('Ready to place');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.toast').filter({ hasText: 'Bamboo torch placed.' })).toBeVisible();
  const id = (await readSavedJson(page, 'structures.0.id')) as string;
  const gx = (await readSavedJson(page, 'structures.0.gx')) as number;
  const gz = (await readSavedJson(page, 'structures.0.gz')) as number;
  await expect.poll(async () => (await debug()).sources.filter((s) => !s.startsWith('village:'))).toEqual([id]);
  // The light fades in on the new torch's flame, in the middle of its 1×1 cell.
  await expect
    .poll(async () => {
      const l = (await debug()).lights[0]!;
      return l.id === id && l.intensity > 3;
    })
    .toBe(true);
  const light = (await debug()).lights[0]!;
  expect(light.id).toBe(id);
  expect(light.x).toBeCloseTo(gx + 0.5, 3);
  expect(light.z).toBeCloseTo(gz + 0.5, 3);

  await goToHour(12);
  await expect(page.locator('.env-pill')).toContainText('12:');
  await expect.poll(async () => (await debug()).lights[0]!.intensity).toBe(0);
  expect(errors).toEqual([]);
});

test('building: click the ground to put the preview there, drag it, and place it with E', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.meadow, coins: 500 });
  type Placing = { gx: number; gz: number; valid: boolean; reason: string; anchored: boolean } | null;
  type Debug = { placing(): Placing; toScreen(x: number, z: number): { x: number; y: number }; camera(): { yaw: number } };
  const placing = (): Promise<Placing> => page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.placing());
  const toScreen = (x: number, z: number): Promise<{ x: number; y: number }> => page.evaluate(([px, pz]) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.toScreen(px!, pz!), [x, z]);
  const yaw = (): Promise<number> => page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.camera().yaw);
  await fromMenu(page, 'Build');
  await page.getByRole('dialog', { name: 'Build' }).getByRole('tab', { name: 'Decor' }).click();
  await page.getByRole('dialog', { name: 'Build' }).getByRole('button', { name: 'Place Bamboo torch' }).click();
  const bar = page.getByRole('region', { name: 'Placement' });
  await expect(bar).toContainText('Click the ground to put it there, or walk with it.');
  // Without a click it waits in front of the farmer, as before.
  expect(await placing()).toMatchObject({ gx: 25, gz: -10, anchored: false });
  await page.waitForTimeout(600);

  const a = await toScreen(24.5, -7.5);
  await page.mouse.click(a.x, a.y);
  await expect.poll(placing).toMatchObject({ gx: 24, gz: -8, anchored: true, valid: true });
  // Walking away leaves it where it was put.
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyS');
  await page.waitForTimeout(600);
  expect(await placing()).toMatchObject({ gx: 24, gz: -8, anchored: true });

  // Dragging the preview moves it, not the camera.
  const before = await yaw();
  const from = await toScreen(24.5, -7.5);
  const to = await toScreen(26.5, -9.5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await expect.poll(placing).toMatchObject({ gx: 26, gz: -10, valid: true });
  expect(Math.abs((await yaw()) - before)).toBeLessThan(1e-6);

  await page.keyboard.press('KeyE');
  await expect(page.locator('.toast').filter({ hasText: 'Bamboo torch placed.' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'structures.0.gx')).toBe(26);
  expect(await readSavedJson(page, 'structures.0.gz')).toBe(-10);
  expect(errors).toEqual([]);
});

test('building: a placement on the field is refused and nothing is charged', async ({ page }) => {
  const errors = watchErrors(page);
  // Standing at the field gate, facing the plots: the preview lands on the field.
  await continueFromPreparedSave(page, { x: -1.9, z: -0.15, facing: 0, coins: 500 });
  await fromMenu(page, 'Build');
  await page.getByRole('dialog', { name: 'Build' }).getByRole('tab', { name: 'Decor' }).click();
  await page.getByRole('dialog', { name: 'Build' }).getByRole('button', { name: 'Place Bamboo torch' }).click();
  const bar = page.getByRole('region', { name: 'Placement' });
  await expect(bar).toContainText('Something is already there.');
  await expect(bar.getByRole('button', { name: 'Place' })).toBeDisabled();
  await page.keyboard.press('KeyE');
  await expect(page.locator('.toast').filter({ hasText: 'Something is already there.' })).toBeVisible();
  await bar.getByRole('button', { name: 'Cancel' }).click();
  await expect(bar).toHaveCount(0);
  await expect.poll(() => readSavedJson(page, 'structures')).toEqual([]);
  await expect.poll(() => readSavedJson(page, 'coins')).toBe(500);
  expect(errors).toEqual([]);
});

test('livestock: feed the hens, close the game, and collect eggs on return', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.meadow, coins: 500, items: [{ itemId: 'corn', quantity: 5 }], data: { xp: 300, levelRewardsClaimed: 4, ...COOP_WITH_HENS } });
  await expect(page.locator('.action-touch')).toContainText('Open the chicken coop');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Chicken coop' });
  await dialog.getByRole('button', { name: /^Feed/ }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Fed 2 chickens.' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'structures.0.house.animals.0.fedAt')).not.toBeNull();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('button', { name: 'Save and return to title' }).click();
  // Four minutes pass while the game is closed (the save’s farm clock moves ahead).
  await advanceSavedClock(page, 4 * 60_000);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.action-touch')).toContainText('Open the chicken coop');
  await page.keyboard.press('KeyE');
  await expect(dialog).toContainText('2 of 8');
  await dialog.getByRole('button', { name: 'Collect to backpack' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Collected 2.' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // This test is about the eggs; the B key after closing a panel has its own test.
  await page.getByRole('button', { name: /^Backpack/ }).click();
  await expect(page.getByRole('complementary', { name: 'Backpack' }).locator('.item', { hasText: 'Egg' })).toContainText('2');
  expect(errors).toEqual([]);
});
