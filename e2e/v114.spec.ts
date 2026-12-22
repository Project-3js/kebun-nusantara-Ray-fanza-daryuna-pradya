import { expect, test, type Page } from '@playwright/test';
import { MARKET } from '../src/npc/places';
import { FACILITY_SITES } from '../src/world/layout';
import { STAND, continueFromPreparedSave, enableDiagnostics, fromMenu, readSaved, readSavedJson, serveBuyer, watchErrors } from './helpers';

/**
 * v1.14, after QA's look at v1.13: the Journal marks the tabs with a reward to claim; buyers are
 * people who walk up to the stall and wait in line, at a sensible pace and only by day; the
 * market has a square of its own by the west gapura, away from the houses, with a seed kiosk
 * apart from the stall where the harvest is sold.
 */

type Line = { line: Array<{ id: number; name: string; slot: number; state: string }>; today: number; nextInMs: number; walkers: Array<{ id: number; x: number; z: number; done: boolean }> };
type Debug = {
  now(): number;
  open(id: string): void;
  market(): Line;
  player(): { x: number; z: number };
  toScreen(x: number, z: number, lift?: number): { x: number; y: number };
  camera(): { drawnAspect: number; canvasAspect: number };
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function press(_page: Page, isMobile: boolean, l: ReturnType<Page['locator']>): Promise<void> {
  if (isMobile) await l.tap();
  else await l.click();
}

async function act(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
}

test('journal: each tab with a reward to claim shows a red badge, and it opens on the first of them', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  const quests = {
    mainIndex: 0,
    mainProgress: 0,
    side: [],
    sideDone: [],
    daily: {
      day: today(),
      items: [
        { id: 'daily-harvest', progress: 4, claimed: false },
        { id: 'daily-deliver', progress: 1, claimed: false },
        { id: 'daily-water', progress: 6, claimed: false },
      ],
    },
  };
  await continueFromPreparedSave(page, { ...STAND.barn, coins: 60, data: { quests } });
  await fromMenu(page, 'Journal');
  const dialog = page.getByRole('dialog', { name: 'Journal' });
  const daily = dialog.getByRole('tab', { name: /^Daily/ });
  // Two daily tasks are done: the Daily tab says so (to screen readers too), and is the one open.
  await expect(daily).toHaveAttribute('aria-selected', 'true');
  await expect(daily.locator('.tab-badge')).toHaveText('2');
  await expect(daily.locator('.tab-badge')).toBeVisible();
  await expect(daily).toHaveAccessibleName('Daily (2 rewards ready)');
  expect(await daily.locator('.tab-badge').evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\((1[6-9]\d|2\d\d), \d{1,2}, \d{1,2}\)$/);
  // The other tabs have nothing waiting, and no badge.
  for (const name of [/^Main/, /^Side/, /^Places/, /^Fish/]) await expect(dialog.getByRole('tab', { name }).locator('.tab-badge')).toHaveCount(0);

  // Claimed, one by one: the badge counts down, then goes.
  const card = (title: string) => dialog.locator(`article[aria-label="${title}"]`);
  for (const [title, left] of [['Watering round', '1'], ['Neighbourly', null]] as const) {
    const claim = card(title).locator('button.btn');
    await claim.scrollIntoViewIfNeeded();
    await press(page, isMobile, claim);
    await expect(card(title).getByText('✓ Claimed')).toBeVisible();
    if (left) await expect(daily.locator('.tab-badge')).toHaveText(left);
  }
  await expect(daily.locator('.tab-badge')).toHaveCount(0);
  await expect(daily).toHaveAccessibleName('Daily');
  await expect.poll(() => readSavedJson(page, 'quests.daily.items.2.claimed')).toBe(true);
  expect(errors).toEqual([]);
});

test('market: buyers walk in from the gapura one at a time, take their place in line and are served; the camera keeps them beside the panel', async ({ page, isMobile }) => {
  // Buyers walk on the game's clock: where the browser draws only a few frames a second (as on
  // GitHub's machines, without a graphics card), the game runs slower and the walk of about ten
  // seconds can take half a minute or more.
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 50, items: [{ itemId: 'corn', quantity: 20 }, { itemId: 'tomato', quantity: 10 }], hour: 9 });
  await act(page, isMobile);
  const stall = page.getByRole('dialog', { name: 'Market stall' });
  await expect(stall).toBeVisible();
  const buyer = stall.getByRole('region', { name: /^Buyer: / });

  // Nobody is waiting yet: the first one sets off a moment after the farmer came, walking in
  // along the road from outside the gapura.
  await expect.poll(() => debug(page, (d) => d.market().line.length), { timeout: 10_000 }).toBe(1);
  const first = await debug(page, (d) => d.market());
  expect(first.line[0]).toMatchObject({ slot: 0, state: 'coming' });
  expect(first.walkers[0]!.x).toBeLessThan(-30);
  await expect(stall.locator('.buyer--away')).toContainText(`${first.line[0]!.name} is on the way to your stall…`);
  // The next one comes later, not straight after (20 to 50 seconds).
  expect(first.nextInMs).toBeGreaterThan(12_000);
  expect(first.today).toBe(1);
  // At the counter after a short walk.
  await expect(buyer).toBeVisible({ timeout: 90_000 });
  await expect(buyer).toHaveAttribute('aria-label', `Buyer: ${first.line[0]!.name}`);
  const there = await debug(page, (d) => d.market());
  expect(there.line[0]).toMatchObject({ slot: 0, state: 'waiting' });
  expect(Math.hypot(there.walkers[0]!.x - MARKET.line[0]!.x, there.walkers[0]!.z - MARKET.line[0]!.z)).toBeLessThan(0.4);

  // While serving, the stall's panel is down the left and the camera shows the counter beside it:
  // the buyer is on screen, right of the panel, and the farmer stands behind the counter.
  await page.waitForTimeout(900);
  const panel = (await stall.boundingBox())!;
  const view = page.viewportSize()!;
  const at = await debug(page, (d) => d.toScreen(-24.6, 8.15, 1.2));
  expect(at.x).toBeGreaterThan(panel.x + panel.width + 10);
  expect(at.x).toBeLessThan(view.width - 10);
  expect(at.y).toBeGreaterThan(10);
  expect(at.y).toBeLessThan(view.height - 10);
  const farmer = await debug(page, (d) => d.player());
  expect(Math.hypot(farmer.x - MARKET.seller.x, farmer.z - MARKET.seller.z)).toBeLessThan(0.3);
  // v1.14.1: moved aside, the picture keeps the screen's shape (v1.14 drew it square, squashed).
  const shape = await debug(page, (d) => d.camera());
  expect(shape.drawnAspect).toBeCloseTo(shape.canvasAspect, 2);
  // The bars over the world step aside meanwhile.
  await expect(page.locator('.topbar')).toBeHidden();

  const coins = await readSaved(page, 'coins');
  const sold = await serveBuyer(page);
  await expect.poll(() => readSaved(page, 'coins')).toBeGreaterThanOrEqual(coins + sold.quantity * sold.offer);
  // Served: they walk off back the way they came, and nobody appears at the counter at once
  // (the next buyer, if one has set off meanwhile, still has to walk up).
  await expect(buyer).toHaveCount(0);
  const after = await debug(page, (d) => d.market());
  expect(after.line.find((q) => q.id === first.line[0]!.id)).toMatchObject({ state: 'leaving' });
  expect(after.line.some((q) => q.slot === 0 && q.state === 'waiting')).toBe(false);

  // Closing the stall gives the camera back to the player.
  await press(page, isMobile, stall.getByRole('button', { name: 'Close' }));
  await expect(stall).toHaveCount(0);
  await expect(page.locator('.topbar')).toBeVisible();
  // ...in the screen's shape, with nothing moved aside (v1.14 left it squashed after the stall).
  await expect.poll(async () => {
    const c = await debug(page, (d) => d.camera());
    return Math.abs(c.drawnAspect - c.canvasAspect) < 0.01;
  }).toBe(true);
  expect(errors).toEqual([]);
});

test('market: at night no buyers come; the stall says when they do, and the tengkulak still buys', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 50, items: [{ itemId: 'corn', quantity: 6 }], hour: 21 });
  await act(page, isMobile);
  const stall = page.getByRole('dialog', { name: 'Market stall' });
  await expect(stall.locator('.buyer--away')).toContainText('The market is closed for the night. Buyers come from 06:00 to 18:00');
  await page.waitForTimeout(6_000);
  expect((await debug(page, (d) => d.market())).line).toHaveLength(0);
  await expect(stall.getByRole('region', { name: /^Buyer: / })).toHaveCount(0);
  await press(page, isMobile, stall.getByRole('tab', { name: 'Tengkulak' }));
  await expect(stall.getByRole('button', { name: 'Sell all Corn' })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('seed kiosk: across the square from the stall, it sells seeds; the stall no longer does', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.seedShop, coins: 40 });
  if (isMobile) await expect(page.locator('.action-button')).toHaveAttribute('aria-label', 'Buy seeds');
  else await expect(page.locator('.action-touch')).toContainText('Buy seeds');
  await act(page, isMobile);
  const kiosk = page.getByRole('dialog', { name: 'Seed kiosk' });
  await expect(kiosk).toBeVisible();
  await press(page, isMobile, kiosk.getByRole('button', { name: 'Buy 1 Chili seeds' }));
  await expect.poll(() => readSaved(page, 'coins')).toBeLessThan(40);
  await press(page, isMobile, kiosk.getByRole('button', { name: 'Close' }));
  await expect(kiosk).toHaveCount(0);
  // The two stand a square apart: the kiosk north, Bu Sari's stall south, facing each other.
  const kioskSite = FACILITY_SITES['seed-shop'];
  const stallSite = FACILITY_SITES.market;
  expect(Math.hypot(kioskSite.x - stallSite.x, kioskSite.z - stallSite.z)).toBeGreaterThan(6);
  expect(errors).toEqual([]);
});
