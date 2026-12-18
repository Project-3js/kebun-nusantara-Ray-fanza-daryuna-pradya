import { expect, test, type Locator, type Page } from '@playwright/test';
import { enableDiagnostics, moveToDryWeather, serveBuyer, startNewGame, watchErrors, sowSeeds } from './helpers';

/**
 * The guided tutorial (v1.3; v1.12: only the core of farming, and it can't be skipped). A
 * glowing ring around the button or place each step is about; the words in one short card that
 * stays under the top bar. A step done with a tool points at the tool first, and the seeds are
 * chosen before planting.
 */

type Box = { x: number; y: number; width: number; height: number };

const centre = (b: Box): { x: number; y: number } => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const inside = (p: { x: number; y: number }, b: Box): boolean => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

async function box(l: Locator): Promise<Box> {
  const b = await l.boundingBox();
  if (!b) throw new Error('not on screen');
  return b;
}

/** Jumps to a step through the diagnostics hook. */
async function jumpTo(page: Page, id: string): Promise<void> {
  await page.evaluate((step) => (window as unknown as { __kebunDebug: { tutorial(id: string): unknown } }).__kebunDebug.tutorial(step), id);
}

/** The ring surrounds the element (its centre is inside the ring). */
async function expectRingAround(page: Page, target: Locator): Promise<void> {
  const ring = page.locator('.coach__ring');
  await expect(async () => {
    await expect(ring).toBeVisible();
    expect(inside(centre(await box(target)), await box(ring))).toBe(true);
  }).toPass({ timeout: 10_000 });
}

async function press(isMobile: boolean, target: Locator): Promise<void> {
  if (isMobile) await target.tap();
  else await target.click();
}

async function act(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
}

test('the core tutorial: one card that stays under the top bar, short, no skipping; the tool first, then the place', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await startNewGame(page);
  const card = page.getByLabel('Tutorial');

  // The welcome: under the top bar, and nothing on the page skips the tutorial.
  await expect(card).toContainText('Welcome to your farm!');
  await expect(card).toContainText('Seven short steps to your first harvest.');
  await expect(page.getByRole('button', { name: /skip/i })).toHaveCount(0);
  const bar = await box(page.locator('.topbar'));
  const at = await box(card);
  expect(at.y).toBeGreaterThan(bar.y + bar.height - 2);
  expect(at.y).toBeLessThan(bar.y + bar.height + 60);
  await press(isMobile, card.getByRole('button', { name: 'Start' }));

  // Walking: on a phone the ring is on the joystick. The card stays where it was.
  await expect(card).toContainText('Step 1 of 7');
  await expect(card).toContainText('Walk');
  if (isMobile) await expectRingAround(page, page.locator('.joystick'));
  const still = async (): Promise<void> => {
    const now = await box(card);
    expect(Math.abs(now.y - at.y)).toBeLessThan(3);
    expect(Math.abs(now.x - at.x)).toBeLessThan(3);
  };
  await still();

  // Hoeing: the ring is on the Hoe until it is picked (Auto is in hand at first).
  await jumpTo(page, 'till');
  await expect(card).toContainText('Step 2 of 7');
  await expect(card).toContainText('Hoe the soil');
  const hoe = page.getByRole('button', { name: 'Hoe', exact: true });
  await expectRingAround(page, hoe);
  await press(isMobile, hoe);
  await expect(hoe).toHaveAttribute('aria-pressed', 'true');
  await expect(async () => expect(inside(centre(await box(hoe)), await box(page.locator('.coach__ring')))).toBe(false)).toPass({ timeout: 10_000 });
  await still();

  // Choosing the seeds: the ring on Seeds; the words are short.
  await jumpTo(page, 'seed');
  await expect(card).toContainText('Choose your seeds');
  await expectRingAround(page, page.getByRole('button', { name: /^Seeds: / }));
  expect(((await card.locator('.coach__body').textContent()) ?? '').length).toBeLessThan(90);
  await still();

  // Watering: the ring on the watering can.
  await jumpTo(page, 'water');
  await expectRingAround(page, page.getByRole('button', { name: /^Water: / }));
  await still();

  // The end: the Menu is where the rest is; Play closes the tutorial for good.
  await jumpTo(page, 'done');
  await expect(card).toContainText('Your farm now!');
  await expect(card).toContainText('the rest is in ☰');
  await still();
  await press(isMobile, card.getByRole('button', { name: 'Play' }));
  await expect(card).toHaveCount(0);
  await expect(page.locator('.toast').filter({ hasText: 'You’ve got the basics' })).toBeVisible();

  // Replayed from the Menu, it starts again at the welcome.
  await press(isMobile, page.getByRole('button', { name: /^Menu/ }));
  await press(isMobile, page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Replay the tutorial' }));
  await expect(card).toContainText('Welcome to your farm!');
  expect(errors).toEqual([]);
});

test('played for real: hoe, choose corn from the list, plant, water, harvest, then off to the market', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await startNewGame(page);
  // Rain would water the corn for us and skip the watering step.
  await moveToDryWeather(page);
  const card = page.getByLabel('Tutorial');
  await press(isMobile, card.getByRole('button', { name: 'Start' }));
  // The farmer starts at a plot; walking is tried in the other tests.
  await jumpTo(page, 'till');
  const action = page.locator('.action-button');

  // Hoe.
  await press(isMobile, page.getByRole('button', { name: 'Hoe', exact: true }));
  await expect(action).toHaveAttribute('aria-label', 'Till soil');
  await act(page, isMobile);
  await expect(card).toContainText('Choose your seeds');

  // The seeds, from the list.
  await press(isMobile, page.getByRole('button', { name: /^Seeds: / }));
  const list = page.getByRole('menu', { name: 'Choose seeds' });
  await expect(list).toContainText('Which seeds to plant?');
  await press(isMobile, list.getByRole('menuitemradio', { name: /^Corn/ }));
  await expect(card).toContainText('Step 4 of 7');
  await expect(card).toContainText('Plant');

  // Plant, then water with the can.
  await expect(action).toHaveAttribute('aria-label', 'Plant corn');
  await act(page, isMobile);
  // v1.12: the seeds are sown one at a time.
  await sowSeeds(page);
  await expect(card).toContainText('Water');
  await press(isMobile, page.getByRole('button', { name: /^Water: / }));
  await expect(action).toHaveAttribute('aria-label', 'Water');
  await act(page, isMobile);

  // Harvest: no need to wait a minute in a test.
  await expect(card).toContainText('Harvest');
  await press(isMobile, card.getByRole('button', { name: 'Skip the wait' }));
  await expect(action).toHaveAttribute('aria-label', 'Harvest corn');
  await act(page, isMobile);

  // Then the market: the ring (or the arrow at the edge) shows the way.
  await expect(card).toContainText('Step 7 of 7');
  await expect(card).toContainText('Sell');
  await expect(page.locator('.coach__ring:not([hidden]), .coach__edge:not([hidden])').first()).toBeVisible();
  // v1.12: at the stall (opened here without the walk), the first buyer wants the corn; serving
  // them by hand ends the tutorial, and the last card says how the game goes on.
  await page.evaluate(() => (window as unknown as { __kebunDebug: { open(id: string): void } }).__kebunDebug.open('market'));
  const sold = await serveBuyer(page);
  expect(sold.name).toBe('Corn');
  await press(isMobile, page.getByRole('dialog', { name: 'Market stall' }).getByRole('button', { name: 'Close' }));
  await expect(card).toContainText('Your farm now!');
  await expect(card).toContainText('Grow, make, sell, expand.');
  expect(errors).toEqual([]);
});

test.describe('phone: walking with the joystick', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch');

  test('dragging the joystick walks the farmer and moves the tutorial on to hoeing', async ({ page }) => {
    await startNewGame(page);
    const card = page.getByLabel('Tutorial');
    await card.getByRole('button', { name: 'Start' }).tap();
    await expect(card).toContainText('Walk');
    const zone = page.getByLabel('Movement area: press and drag to walk');
    const b = (await zone.boundingBox())!;
    const x = b.x + b.width * 0.4;
    const y = b.y + b.height * 0.6;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 60, { steps: 4 });
    await expect(card).toContainText('Hoe the soil', { timeout: 40_000 });
    await page.mouse.up();
  });
});

test.describe('computer: walking with the keys', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard');

  test('W walks the farmer and moves the tutorial on to hoeing', async ({ page }) => {
    await startNewGame(page);
    const card = page.getByLabel('Tutorial');
    await card.getByRole('button', { name: 'Start' }).click();
    await page.keyboard.down('KeyW');
    await expect(card).toContainText('Hoe the soil', { timeout: 40_000 });
    await page.keyboard.up('KeyW');
  });
});
