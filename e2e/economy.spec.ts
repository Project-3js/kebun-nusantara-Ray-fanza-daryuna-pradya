import { expect, test } from '@playwright/test';
import { marketPrice } from '../src/economy/prices';
import { STAND, advanceSavedClock, continueFromPreparedSave, enableDiagnostics, readSaved, watchErrors } from './helpers';

test.skip(({ isMobile }) => isMobile, 'desktop economy flows');

const coinPill = '.coin-pill';

test('market: sell harvest for coins and buy seeds, saved immediately', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 60, items: [{ itemId: 'corn', quantity: 12 }] });
  // Since v1.4 the price of corn moves from day to day around the usual 6 coins (the farm clock's date).
  const now = await page.evaluate(() => (window as unknown as { __kebunDebug: { now(): number } }).__kebunDebug.now());
  const total = 12 * marketPrice('corn', now);
  await expect(page.locator('.prompt')).toContainText('Visit the market');
  // The building's card says what it is for.
  await expect(page.getByRole('region', { name: 'Building details' })).toContainText('Sell harvest · buy seeds');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Market stall' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Sell all Corn' }).click();
  await expect(page.locator('.toast').filter({ hasText: `Sold 12 corn for ${total} coins.` })).toBeVisible();
  await expect(page.locator(coinPill)).toContainText(String(60 + total));
  await dialog.getByRole('tab', { name: 'Buy' }).click();
  // Seeds keep their price.
  await dialog.getByRole('button', { name: 'Buy 1 Corn seeds' }).click();
  await expect(page.locator(coinPill)).toContainText(String(60 + total - 3));
  await expect.poll(() => readSaved(page, 'coins')).toBe(60 + total - 3);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('mill: production continues while the game is closed, then collect', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.mill, coins: 60, items: [{ itemId: 'corn', quantity: 6 }] });
  await expect(page.locator('.prompt')).toContainText('Use the mill');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Mill', exact: true });
  await dialog.getByRole('button', { name: 'Make Corn flour' }).click();
  await dialog.getByRole('button', { name: 'Make Corn flour' }).click();
  await expect(dialog).toContainText('Queue 2 of 2');
  await expect(dialog.getByRole('button', { name: 'Make Corn flour' })).toBeDisabled();

  // Close the game and come back three minutes later.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Save and return to title' }).click();
  // Three minutes pass while the game is closed (the save’s farm clock moves ahead).
  await advanceSavedClock(page, 180_000);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'While you were away, the mill finished 2 batches.' })).toBeVisible();

  await page.keyboard.press('KeyE');
  await expect(dialog).toContainText('2 of 6');
  await dialog.getByRole('button', { name: 'Collect to backpack' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Collected 2.' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyB');
  await expect(page.getByRole('complementary', { name: 'Backpack' }).locator('.item', { hasText: 'Corn flour' })).toContainText('2');
  expect(errors).toEqual([]);
});

test('barn: store harvest and take items back', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.barn, items: [{ itemId: 'corn', quantity: 8 }, { itemId: 'tomato', quantity: 3 }, { itemId: 'seed-corn', quantity: 2 }] });
  await expect(page.locator('.prompt')).toContainText('Open the barn');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Barn' });
  await dialog.getByRole('button', { name: 'Store all harvest' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Stored 11 items in the barn.' })).toBeVisible();
  await expect.poll(() => readSaved(page, 'warehouseItems')).toBe(11);
  await dialog.getByRole('button', { name: 'Take 1 Corn' }).click();
  await expect.poll(() => readSaved(page, 'warehouseItems')).toBe(10);
  expect(errors).toEqual([]);
});

test('order board: deliver an order for its reward', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, {
    ...STAND.board,
    coins: 60,
    items: [
      { itemId: 'corn', quantity: 20 },
      { itemId: 'chili', quantity: 12 },
      { itemId: 'tomato', quantity: 12 },
      { itemId: 'corn-flour', quantity: 3 },
      { itemId: 'chili-powder', quantity: 3 },
    ],
  });
  await expect(page.locator('.prompt')).toContainText('Read the orders');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Order board' });
  const ready = dialog.locator('.order.is-ready').first();
  await expect(ready).toBeVisible();
  const reward = Number((await ready.locator('.order__reward').innerText()).replace(/\D/g, ''));
  await ready.getByRole('button', { name: 'Deliver' }).click();
  await expect(page.locator('.toast').filter({ hasText: `paid ${reward} coins` })).toBeVisible();
  await expect.poll(() => readSaved(page, 'coins')).toBe(60 + reward);
  expect(errors).toEqual([]);
});
