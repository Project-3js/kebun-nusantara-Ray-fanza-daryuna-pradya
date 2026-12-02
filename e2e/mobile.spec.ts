import { expect, test } from '@playwright/test';
import { STAND, continueFromPreparedSave, enableDiagnostics, moveToDryWeather, startNewGame, watchErrors } from './helpers';

test.skip(({ isMobile }) => !isMobile, 'mobile-only flow');

test('touch layout: joystick, action button and touch farming', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await startNewGame(page);
  // Rain would water the crop for us and skip the Water step; make sure it is dry.
  await moveToDryWeather(page);
  const zone = page.getByLabel('Movement area: press and drag to walk');
  await expect(zone).toBeVisible();
  const action = page.locator('.action-button');
  await expect(action).toHaveAttribute('aria-label', 'Till soil');
  await action.tap();
  await expect(action).toHaveAttribute('aria-label', 'Plant corn');
  await action.tap();
  await expect(action).toHaveAttribute('aria-label', 'Water');
  await expect(page.locator('.tool__key')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('touch layout: dragging the joystick walks and advances the tutorial', async ({ page }) => {
  await startNewGame(page);
  const tutorial = page.getByLabel('Tutorial');
  await expect(tutorial).toContainText('Take a walk');
  const zone = page.getByLabel('Movement area: press and drag to walk');
  const box = (await zone.boundingBox())!;
  const x = box.x + box.width * 0.4;
  const y = box.y + box.height * 0.6;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 4 });
  await expect(tutorial).toContainText('Look around', { timeout: 40_000 });
  await page.mouse.up();
});

test('portrait orientation shows the rotate-device message', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 860 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Turn your phone sideways');
});

test('touch layout: open the order board with the action button', async ({ page }) => {
  await continueFromPreparedSave(page, { ...STAND.board, items: [{ itemId: 'corn', quantity: 20 }, { itemId: 'chili', quantity: 12 }, { itemId: 'tomato', quantity: 12 }] });
  const action = page.locator('.action-button');
  await expect(action).toHaveAttribute('aria-label', 'Read the orders');
  await action.tap();
  await expect(page.getByRole('dialog', { name: 'Order board' })).toBeVisible();
  await expect(page.locator('.order')).toHaveCount(3);
});

test('touch layout: the journal opens from the HUD and shows daily tasks', async ({ page }) => {
  await startNewGame(page);
  await page.getByRole('button', { name: 'Journal' }).tap();
  const dialog = page.getByRole('dialog', { name: 'Journal' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('tab', { name: 'Daily' }).tap();
  await expect(dialog.locator('.quest')).toHaveCount(3);
});

test('touch layout: the build menu and placement controls work by tap', async ({ page }) => {
  await startNewGame(page);
  await page.getByRole('button', { name: 'Build' }).tap();
  await page.getByRole('dialog', { name: 'Build' }).getByRole('tab', { name: 'Decor' }).tap();
  await page.getByRole('dialog', { name: 'Build' }).getByRole('button', { name: 'Place Bamboo torch' }).tap();
  const bar = page.getByRole('region', { name: 'Placement' });
  await expect(bar.getByRole('button', { name: 'Rotate' })).toBeVisible();
  await expect(page.locator('.action-button')).toHaveCount(0);
  await bar.getByRole('button', { name: 'Cancel' }).tap();
  await expect(bar).toHaveCount(0);
  await expect(page.locator('.action-button')).toBeVisible();
});
