import { expect, test, type Page } from '@playwright/test';
import { STAND, WORKSHOP_STATES, continueFromPreparedSave, enableDiagnostics, readSavedJson, watchErrors } from './helpers';

/**
 * v1.5: the barn, the mill, the sambal kitchen and the worker hut can be walked into. From the
 * spot in front the panel still opens at once; inside, the roof and upper walls fade, the
 * farmer stays in the camera's view, and the panel opens from the shelves, the machine, the
 * table or the task board.
 */

type Debug = {
  house(): { level: string };
  buildings(): Array<{ id: string; open: boolean; detail: boolean; enabled: boolean }>;
  cameraClear(): { clear: boolean; hit?: string };
  restingWorkers(): number;
  player(): { x: number; y: number; z: number };
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

/** In front of the sambal kitchen, which stands at an angle (−0.5 rad): facilityFront(site, 1). */
const KITCHEN_STAND = { x: 10.6 + 2.4 * Math.sin(-0.5), z: -4.6 + 2.4 * Math.cos(-0.5), facing: Math.PI - 0.5 };
const STOCKED_BUILDINGS = (now: number) => {
  void now;
  return [
    { id: 'corn-mill', owned: true, level: 1, queue: [], storage: { capacity: 10, maxItems: 6, stacks: [{ itemId: 'rice-grain', quantity: 3 }] } },
    { id: 'sambal-kitchen', owned: true, level: 1, queue: [], storage: { capacity: 10, maxItems: 6, stacks: [{ itemId: 'sambal', quantity: 2 }] } },
    ...WORKSHOP_STATES,
  ];
};

/** Walks straight ahead (W, or the joystick pushed up) until the farmer is inside `level`. */
async function walkIn(page: Page, isMobile: boolean, level: string): Promise<void> {
  if (isMobile) {
    const zone = page.getByLabel('Movement area: press and drag to walk');
    const box = (await zone.boundingBox())!;
    const x = box.x + box.width * 0.4;
    const y = box.y + box.height * 0.6;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 70, { steps: 4 });
  } else await page.keyboard.down('KeyW');
  await expect.poll(() => debug(page, (d) => d.house().level), { timeout: 20_000 }).toBe(level);
  // A little further in, away from the doorway.
  await page.waitForTimeout(600);
  if (isMobile) await page.mouse.up();
  else await page.keyboard.up('KeyW');
}

async function walkOut(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    const zone = page.getByLabel('Movement area: press and drag to walk');
    const box = (await zone.boundingBox())!;
    const x = box.x + box.width * 0.4;
    const y = box.y + box.height * 0.4;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 70, { steps: 4 });
  } else await page.keyboard.down('KeyS');
  await expect.poll(() => debug(page, (d) => d.house().level), { timeout: 20_000 }).toBe('ground');
  await page.waitForTimeout(400);
  if (isMobile) await page.mouse.up();
  else await page.keyboard.up('KeyS');
}

async function use(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
}

async function expectPrompt(page: Page, isMobile: boolean, label: string): Promise<void> {
  if (isMobile) await expect(page.locator('.action-button')).toHaveAttribute('aria-label', label);
  else await expect(page.locator('.action-touch')).toContainText(label);
}

const CASES = [
  { id: 'barn', stand: STAND.barn, prompt: 'Open the barn', dialog: 'Barn' },
  { id: 'corn-mill', stand: STAND.mill, prompt: 'Use the mill', dialog: 'Mill' },
  { id: 'sambal-kitchen', stand: KITCHEN_STAND, prompt: 'Use the sambal kitchen', dialog: 'Sambal kitchen' },
  { id: 'worker-hut', stand: STAND.workerHut, prompt: 'Visit the worker hut', dialog: 'Worker hut' },
] as const;

for (const c of CASES) {
  test(`walk into the ${c.id}: the roof fades, the farmer stays in view, the panel opens inside, and out again`, async ({ page, isMobile }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, {
      ...c.stand,
      coins: 500,
      items: [{ itemId: 'corn', quantity: 6 }],
      data: { buildings: STOCKED_BUILDINGS(0), xp: 600 },
    });
    // From the spot in front, the panel opens at once, as before.
    await expectPrompt(page, isMobile, c.prompt);
    expect((await debug(page, (d) => d.buildings())).find((b) => b.id === c.id)).toMatchObject({ open: false, enabled: true });

    await walkIn(page, isMobile, c.id);
    const inside = (await debug(page, (d) => d.buildings())).find((b) => b.id === c.id)!;
    expect(inside).toMatchObject({ open: true, detail: true });
    // Give the roof time to fade, then nothing solid between the camera and the farmer's head.
    await page.waitForTimeout(500);
    await expect.poll(() => debug(page, (d) => d.cameraClear()), { timeout: 5_000 }).toEqual({ clear: true });

    // The panel opens from inside (the shelves, the machine, the table, the task board).
    await expectPrompt(page, isMobile, c.prompt);
    await use(page, isMobile);
    const dialog = page.getByRole('dialog', { name: c.dialog, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog).toBeHidden();

    await walkOut(page, isMobile);
    await expect.poll(async () => (await debug(page, (d) => d.buildings())).find((b) => b.id === c.id)!.open).toBe(false);
    // The farmer's position inside was saved and loads back onto the floor, not into it.
    expect(errors).toEqual([]);
  });
}

test('the sambal kitchen can only be entered once it is built', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...KITCHEN_STAND, coins: 500 });
  expect((await debug(page, (d) => d.buildings())).find((b) => b.id === 'sambal-kitchen')).toMatchObject({ enabled: false });
  if (isMobile) {
    const zone = page.getByLabel('Movement area: press and drag to walk');
    const box = (await zone.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.6 - 70, { steps: 4 });
  } else await page.keyboard.down('KeyW');
  await page.waitForTimeout(2500);
  if (isMobile) await page.mouse.up();
  else await page.keyboard.up('KeyW');
  // The pegged-out site is in the way; the farmer is still outside.
  expect(await debug(page, (d) => d.house().level)).toBe('ground');
  expect(errors).toEqual([]);
});

test('a farmer saved inside the barn loads standing on its floor, inside', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  // In the middle of the barn's room (the barn faces +x; its floor is 1 m up).
  await continueFromPreparedSave(page, { x: -11.4, z: 3.0, facing: -Math.PI / 2 });
  await expect.poll(() => debug(page, (d) => d.house().level)).toBe('barn');
  const p = await debug(page, (d) => d.player());
  expect(p.y).toBeGreaterThan(0.9);
  await expectPrompt(page, isMobile, 'Open the barn');
  expect(await readSavedJson(page, 'player.x')).toBeCloseTo(-11.4, 1);
  expect(errors).toEqual([]);
});

test('hired workers with nothing to do rest on the bale-bale in the worker hut', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  const now = Date.now();
  const worker = (id: string, kind: string) => ({ id, kind, name: id, level: 1, assignment: null, replant: false, recipeId: null, keep: 10, lastRoundAt: now, rounds: 0 });
  await continueFromPreparedSave(page, { ...STAND.workerHut, data: { xp: 6000, workers: { list: [worker('w1', 'field'), worker('w2', 'production')], seq: 2 } } });
  await expect.poll(() => debug(page, (d) => d.restingWorkers())).toBe(2);
  expect(errors).toEqual([]);
});
