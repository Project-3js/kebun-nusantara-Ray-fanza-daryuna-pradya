import { expect, test, type Locator, type Page } from '@playwright/test';
import { enableDiagnostics, startNewGame, watchErrors } from './helpers';

/**
 * The guided tutorial (v1.3): a glowing ring around the button or place each step is about,
 * with a card next to it saying what it is for.
 */

type Box = { x: number; y: number; width: number; height: number };

const centre = (b: Box): { x: number; y: number } => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const inside = (p: { x: number; y: number }, b: Box): boolean => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function box(l: Locator): Promise<Box> {
  const b = await l.boundingBox();
  if (!b) throw new Error('not on screen');
  return b;
}

/** Jumps to a step through the diagnostics hook (the early steps are played for real). */
async function jumpTo(page: Page, id: string): Promise<void> {
  await page.evaluate((step) => (window as unknown as { __kebunDebug: { tutorial(id: string): unknown } }).__kebunDebug.tutorial(step), id);
}

/** The ring surrounds the element (its centre is inside the ring) and the card does not cover the ring. */
async function expectRingAround(page: Page, target: Locator): Promise<void> {
  const ring = page.locator('.coach__ring');
  await expect(ring).toBeVisible();
  await expect(async () => {
    const r = await box(ring);
    expect(inside(centre(await box(target)), r)).toBe(true);
    expect(overlaps(await box(page.getByLabel('Tutorial')), r)).toBe(false);
  }).toPass({ timeout: 10_000 });
}

test.describe('desktop: the guided tutorial', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard and mouse');

  test('welcome, a ring on the farmer, Next on info steps, and “Show me” turns the camera to a place', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await startNewGame(page);
    const card = page.getByLabel('Tutorial');
    const ring = page.locator('.coach__ring');

    // The welcome sits in the middle of the screen and points at nothing.
    await expect(card).toContainText('Welcome to Kebun Nusantara!');
    await expect(card).toContainText('Step 1 of 18');
    await expect(ring).toBeHidden();
    const c = centre(await box(card));
    expect(Math.abs(c.x - 640)).toBeLessThan(40);
    expect(Math.abs(c.y - 360)).toBeLessThan(60);
    await card.getByRole('button', { name: 'Start' }).click();

    // Walking: the ring is on the farmer, and follows him.
    await expect(card).toContainText('Walk');
    await expect(ring).toBeVisible();
    const farmer = await page.evaluate(() => {
      const d = (window as unknown as { __kebunDebug: { player(): { x: number; z: number }; toScreen(x: number, z: number, lift: number): { x: number; y: number } } }).__kebunDebug;
      const p = d.player();
      return d.toScreen(p.x, p.z, 1);
    });
    await expect(async () => expect(inside(farmer, await box(ring))).toBe(true)).toPass({ timeout: 10_000 });
    await page.keyboard.down('KeyS');
    await expect(card).toContainText('Look around', { timeout: 40_000 });
    await page.keyboard.up('KeyS');
    // Turning the camera with the mouse has no button to ring; the card says how.
    await expect(ring).toBeHidden();
    await page.mouse.move(700, 330);
    await page.mouse.down();
    await page.mouse.move(1000, 300, { steps: 12 });
    await page.mouse.up();
    await expect(card).toContainText('Till the soil', { timeout: 40_000 });
    // A ring on the nearest grassy plot (or on the prompt when standing on one), or the edge arrow when it is off the screen.
    await expect(page.locator('.coach__ring:not([hidden]), .coach__edge:not([hidden])').first()).toBeVisible();

    // An info step: the ring goes round the whole toolbar, and Next moves on.
    await jumpTo(page, 'tools');
    await expect(card).toContainText('Your tools');
    await expectRingAround(page, page.getByRole('toolbar', { name: 'Tools' }));
    await card.getByRole('button', { name: 'Next' }).click();
    await expect(card).toContainText('Water it');

    // A place behind the camera: an arrow on the edge; “Show me” turns the camera to it.
    await jumpTo(page, 'well');
    await expect(card).toContainText('The well');
    await page.evaluate(() => {
      const d = (window as unknown as { __kebunDebug: { player(): { x: number; z: number }; lookToward(x: number, z: number): void } }).__kebunDebug;
      const p = d.player();
      // Look away from the well (at x -7.2, z -4.2).
      d.lookToward(p.x + (p.x + 7.2), p.z + (p.z + 4.2));
    });
    const edge = page.getByRole('button', { name: 'Show me' });
    await expect(edge).toBeVisible();
    await expect(ring).toBeHidden();
    await edge.click();
    await expect(ring).toBeVisible({ timeout: 10_000 });
    await expect(edge).toBeHidden();

    // v1.4: the rice paddies, shown on the map, then a paddy to plant rice in.
    await jumpTo(page, 'sawah');
    await expect(card).toContainText('The rice paddies');
    await expect(page.locator('.coach__ring:not([hidden]), .coach__edge:not([hidden])').first()).toBeVisible();
    await card.getByRole('button', { name: 'Next' }).click();
    await expect(card).toContainText('Plant rice');
    await expect(card).toContainText('Step 11 of 18');

    // The last step: the pause button, and Finish ends the tutorial.
    await jumpTo(page, 'pause');
    await expectRingAround(page, page.getByRole('button', { name: 'Pause' }));
    await expect(card.getByRole('button', { name: 'Skip tutorial' })).toHaveCount(0);
    await card.getByRole('button', { name: 'Finish' }).click();
    await expect(card).toHaveCount(0);
    await expect(page.locator('.toast').filter({ hasText: 'You’ve got the basics' })).toBeVisible();
    await expect(ring).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('phone: the guided tutorial', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch');

  test('rings round the joystick, the action button and the toolbar; the card never covers them', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await startNewGame(page);
    const card = page.getByLabel('Tutorial');
    await expect(card).toContainText('Welcome to Kebun Nusantara!');
    await card.getByRole('button', { name: 'Start' }).tap();

    await expect(card).toContainText('This is the joystick');
    await expectRingAround(page, page.locator('.joystick'));

    // The camera step points at the side of the screen to swipe.
    await jumpTo(page, 'camera');
    await expect(page.locator('.coach__ring--area')).toBeVisible();
    await expect(page.locator('.coach__swipe')).toHaveCount(1);

    // The farmer starts on a grassy plot, so the ring is on the action button: tap it.
    await jumpTo(page, 'till');
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Till soil');
    await expectRingAround(page, action);
    await action.tap();
    await expect(card).toContainText('Plant a seed');
    await expectRingAround(page, action);
    await action.tap();

    // Then the tools, an info step with Next.
    await expect(card).toContainText('Your tools');
    await expectRingAround(page, page.getByRole('toolbar', { name: 'Tools' }));
    await card.getByRole('button', { name: 'Next' }).tap();
    await expect(card).toContainText('Water it');

    // Opening a panel hides the tutorial; closing it brings it back.
    await page.getByRole('button', { name: 'Journal' }).tap();
    await expect(page.getByRole('dialog', { name: 'Journal' })).toBeVisible();
    await expect(card).toHaveCount(0);
    await page.getByRole('button', { name: 'Close' }).tap();
    await expect(card).toContainText('Water it');

    // Skip works at any step (v1.8: it asks whether to keep tips).
    await card.getByRole('button', { name: 'Skip tutorial' }).tap();
    await card.getByRole('button', { name: 'Skip, keep tips' }).tap();
    await expect(card).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
