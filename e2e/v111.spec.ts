import { expect, test, type Locator, type Page } from '@playwright/test';
import { FISHING_SPOTS } from '../src/config/fishing';
import { marketPrice } from '../src/economy/prices';
import { continueFromPreparedSave, enableDiagnostics, holdAction, readSavedJson, serveBuyer, STAND, watchErrors } from './helpers';

/**
 * v1.11: reeling a fish in is a tug of war (hold to reel, let go while it thrashes), and the
 * catch is shown, to keep in the backpack or let go. Fish are listed in the backpack, stored
 * with the harvest in the barn and sold at the market.
 */

type Debug = {
  fishing(): { phase?: string; fish?: string | null; distance?: number | null; tension?: number | null; thrashing?: boolean | null; ended?: string } | null;
  fishCaught(): Record<string, number>;
  fishBite(): void;
  fishTug(o: { calm?: number; thrash?: boolean; distance?: number; tension?: number }): boolean;
  now(): number;
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;
const tug = (page: Page, o: Parameters<Debug['fishTug']>[0]): Promise<boolean> => page.evaluate((o) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.fishTug(o), o);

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
const AT_EMBUNG = { x: embung.stand.x, z: embung.stand.z, facing: Math.atan2(embung.bob.x - embung.stand.x, embung.bob.z - embung.stand.z), hour: 10 };

/** Casts, has a fish bite at once and strikes it: the tug is on. */
async function hook(page: Page, isMobile: boolean): Promise<void> {
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('wait');
  await debug(page, (d) => d.fishBite());
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('bite');
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('fight');
}

/** Brings a struck fish in: right by the landing and calm, held for a moment. */
async function land(page: Page, isMobile: boolean): Promise<void> {
  await tug(page, { calm: 60, distance: 0.01 });
  const letGo = await holdAction(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('landed');
  await letGo();
}

test('the tug: hold to reel in; a thrash is shown at once; let go the line eases, held through it snaps', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, AT_EMBUNG);
  await hook(page, isMobile);
  // A calm fish (a slow machine could otherwise see its first thrash before looking).
  await tug(page, { calm: 60, distance: 0.9, tension: 0.25 });
  const bar = page.getByRole('status', { name: 'Reel it in' });
  await expect(bar).toContainText('Hold to reel in');
  await expectAction(page, isMobile, 'Hold to reel in');

  // Held, it comes in.
  const letGo = await holdAction(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.distance ?? 1)).toBeLessThan(0.8);
  await letGo();

  // It thrashes: the bar and the button say let go. Not held, the line eases off.
  await tug(page, { thrash: true, tension: 0.7, distance: 0.4 });
  await expect(page.locator('.fishing-tug')).toHaveAttribute('data-state', 'thrash');
  await expect(bar.locator('.fishing-tug__thrash')).toBeVisible();
  await expect(bar).toContainText('It’s thrashing: let go!');
  await expectAction(page, isMobile, 'Let go: it’s thrashing!');
  await expect.poll(() => debug(page, (d) => d.fishing()?.tension ?? 1)).toBeLessThan(0.5);

  // Held through the thrash, the line snaps and the fish is gone.
  await tug(page, { thrash: true, tension: 0.3, distance: 0.4 });
  const hold = await holdAction(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.ended)).toBe('snapped');
  await hold();
  await expect(page.locator('.toast').filter({ hasText: 'The line broke' })).toBeVisible();
  await expectAction(page, isMobile, 'Fish here');
  expect(await debug(page, (d) => d.fishCaught())).toEqual({});
  expect(errors).toEqual([]);
});

test('the catch is shown: let go, it is in the Journal but not the backpack; kept, it is in the backpack under Fish', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...AT_EMBUNG, items: [] });
  await hook(page, isMobile);
  const first = (await debug(page, (d) => d.fishing()?.fish))!;
  await land(page, isMobile);
  const card = page.getByRole('dialog');
  await expect(card).toContainText('A new fish!');
  await expect(card).toContainText('coins at the market');
  await expect(card).toContainText('Added to your Journal.');
  await expect(card).toContainText('4 more fish bite here today.');
  // Nothing else can be done meanwhile: the action button is out of the way.
  await expect(page.locator(isMobile ? '.action-touch' : '.prompt')).toBeHidden();

  await press(isMobile, card.getByRole('button', { name: 'Let it go' }));
  await expect(page.locator('.toast').filter({ hasText: /^You let the .* go\.$/ })).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect.poll(() => debug(page, (d) => d.fishCaught())).toEqual({ [first]: 1 });
  expect(await readSavedJson(page, 'backpack.stacks')).toEqual([]);
  // The line is out again.
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('wait');

  await debug(page, (d) => d.fishBite());
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('bite');
  await act(page, isMobile);
  await expect.poll(() => debug(page, (d) => d.fishing()?.phase)).toBe('fight');
  const second = (await debug(page, (d) => d.fishing()?.fish))!;
  await land(page, isMobile);
  await expect(card).toContainText('3 more fish bite here today.');
  await press(isMobile, card.getByRole('button', { name: 'Keep in backpack' }));
  await expect(page.locator('.toast').filter({ hasText: 'is in your backpack.' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'backpack.stacks')).toEqual([{ itemId: second, quantity: 1 }]);

  // The backpack lists it, under Fish (v1.10 counted fish but didn't list them).
  await press(isMobile, page.getByRole('button', { name: /^Backpack/ }));
  const backpack = page.getByRole('complementary', { name: 'Backpack' });
  await expect(backpack.getByRole('heading', { name: 'Fish' })).toBeVisible();
  await expect(backpack.locator('.item')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('with a full backpack the catch can only be let go', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  const full = ['corn', 'tomato', 'chili', 'sweet-potato', 'cassava', 'pineapple', 'banana', 'seed-corn', 'seed-chili', 'seed-tomato', 'fertilizer', 'fiber'].map((itemId) => ({ itemId, quantity: 1 }));
  await continueFromPreparedSave(page, { ...AT_EMBUNG, items: full });
  await hook(page, isMobile);
  await land(page, isMobile);
  const card = page.getByRole('dialog');
  await expect(card).toContainText('Your backpack is full, so this one can only go back in the water.');
  await expect(card.getByRole('button', { name: 'Keep in backpack' })).toBeDisabled();
  await press(isMobile, card.getByRole('button', { name: 'Let it go' }));
  await expect(card).toHaveCount(0);
  expect(((await readSavedJson(page, 'backpack.stacks')) as unknown[]).length).toBe(12);
  expect(errors).toEqual([]);
});

test('fish sell at the market stall and go to the barn with the harvest; the seed list’s ▾ follows the name', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 10, items: [{ itemId: 'nila', quantity: 2 }, { itemId: 'seed-corn', quantity: 3 }] });
  // v1.11: the ▾ sits after the seed's name, not alone in the button's corner.
  await expect(page.getByRole('button', { name: /^Seeds: / }).locator('.tool__name .tool__more')).toBeVisible();

  const now = await debug(page, (d) => d.now());
  await act(page, isMobile);
  const market = page.getByRole('dialog', { name: 'Market stall' });
  // v1.12: a buyer at the stall asks for the fish (seeds are not for them).
  const sold = await serveBuyer(page);
  expect(sold.name).toBe('Tilapia');
  expect(sold.offer).toBeLessThanOrEqual(marketPrice('nila', now));
  await expect(page.locator('.toast').filter({ hasText: new RegExp(`bought ${sold.quantity} tilapia`) })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'coins')).toBeGreaterThanOrEqual(10 + sold.quantity * sold.offer);
  await expect(market).toBeVisible();
  expect(errors).toEqual([]);
});

test('Store all harvest takes fish to the barn too', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.barn, items: [{ itemId: 'lele', quantity: 3 }, { itemId: 'seed-corn', quantity: 2 }] });
  await act(page, isMobile);
  const barn = page.getByRole('dialog', { name: 'Barn' });
  const store = barn.getByRole('button', { name: 'Store all harvest' });
  await expect(store).toBeEnabled();
  await press(isMobile, store);
  await expect(page.locator('.toast').filter({ hasText: 'Stored 3 items in the barn.' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'backpack.stacks')).toEqual([{ itemId: 'seed-corn', quantity: 2 }]);
  expect(errors).toEqual([]);
});
