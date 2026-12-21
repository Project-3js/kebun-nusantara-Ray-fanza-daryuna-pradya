import { expect, test } from '@playwright/test';
import { marketPrice } from '../src/economy/prices';
import { middlemanPrice } from '../src/economy/buyers';
import { STAND, advanceSavedClock, callBuyer, continueFromPreparedSave, enableDiagnostics, readSaved, serveBuyer, watchErrors } from './helpers';

test.skip(({ isMobile }) => isMobile, 'desktop economy flows');

const coinPill = '.coin-pill';

test('market: a buyer walks up to the stall, is served by hand; the rest to the tengkulak; seeds at the kiosk across the square', async ({ page }) => {
  // The walk is on the game's clock, slower where the browser draws few frames (see v114.spec.ts).
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 60, items: [{ itemId: 'corn', quantity: 12 }], hour: 10 });
  // Since v1.4 the price of corn moves from day to day around the usual 6 coins (the farm clock's date).
  const now = await page.evaluate(() => (window as unknown as { __kebunDebug: { now(): number } }).__kebunDebug.now());
  const price = marketPrice('corn', now);
  await expect(page.locator('.action-touch')).toContainText('Serve buyers');
  // The building's card says what it is for (v1.14: selling only; seeds are at the kiosk).
  await expect(page.getByRole('region', { name: 'Building details' })).toContainText('Sell your harvest to buyers');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Market stall' });
  await expect(dialog).toBeVisible();

  // v1.14: nobody is at the counter yet: a buyer sets off from the gapura and walks up (about
  // ten seconds, longer on a slow machine); the stall says who is coming meanwhile.
  const buyer = dialog.getByRole('region', { name: /^Buyer: / });
  await expect(buyer).toHaveCount(0);
  await expect(dialog.locator('.buyer--away')).toContainText(/is on the way to your stall|A buyer is coming|The next one comes by/);
  await expect(buyer).toBeVisible({ timeout: 90_000 });
  // v1.12: they ask for corn, the only thing there is; the offer is a little under the day's
  // price, and the patience bar runs.
  await expect(buyer).toContainText(/I’d like \d+ corn, please\. \d+ each\?/);
  await expect(buyer.getByRole('meter', { name: 'Patience' })).toBeVisible();
  // Handing over waits until the scale holds what was asked for; a wrong pick is told off.
  await expect(dialog.getByRole('button', { name: 'Hand over' })).toBeDisabled();
  const sold = await serveBuyer(page);
  expect(sold.name).toBe('Corn');
  expect(sold.offer).toBeLessThanOrEqual(price);
  // Served quickly, with a tip.
  await expect(page.locator('.toast').filter({ hasText: new RegExp(`bought ${sold.quantity} corn: \\d+ coins, with a \\d+-coin tip\\.`) })).toBeVisible();
  const earned = sold.quantity * sold.offer + Math.max(1, Math.round(sold.quantity * sold.offer * 0.1));
  await expect(page.locator(coinPill)).toContainText(String(60 + earned));
  // v1.14: nobody is at the counter at once: the next buyer (if one has set off meanwhile, 20
  // to 50 seconds after the first) still has to walk up.
  await expect(buyer).toHaveCount(0);
  const line = await page.evaluate(() => (window as unknown as { __kebunDebug: { market(): { today: number; line: Array<{ slot: number; state: string }> } } }).__kebunDebug.market());
  expect(line.today).toBeGreaterThanOrEqual(1);
  expect(line.line.some((q) => q.slot === 0 && q.state === 'waiting')).toBe(false);

  // The tengkulak takes the rest at once, for less; the item of the day is named there.
  await dialog.getByRole('tab', { name: 'Tengkulak' }).click();
  await expect(dialog.locator('.market__today--hot')).toContainText('In demand today:');
  const left = 12 - sold.quantity;
  const cheap = middlemanPrice(price);
  expect(cheap).toBeLessThan(price);
  await dialog.getByRole('button', { name: 'Sell all Corn' }).click();
  await expect(page.locator('.toast').filter({ hasText: `The tengkulak took ${left} corn for ${left * cheap} coins.` })).toBeVisible();
  await expect(page.locator(coinPill)).toContainText(String(60 + earned + left * cheap));
  // With nothing left a buyer would want, the stall says so; it sells nothing else.
  await dialog.getByRole('tab', { name: 'Serve buyers' }).click();
  await expect(dialog).toContainText('Nothing a buyer would want yet.');
  await expect(dialog.getByRole('tab', { name: 'Buy', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // v1.14: seeds at the kiosk across the square, keeping their price.
  await page.evaluate(() => (window as unknown as { __kebunDebug: { open(id: string): void } }).__kebunDebug.open('seed-shop'));
  const kiosk = page.getByRole('dialog', { name: 'Seed kiosk' });
  await expect(kiosk).toBeVisible();
  await kiosk.getByRole('button', { name: 'Buy 1 Corn seeds' }).click();
  await expect(page.locator(coinPill)).toContainText(String(60 + earned + left * cheap - 3));
  await expect.poll(() => readSaved(page, 'coins')).toBe(60 + earned + left * cheap - 3);
  await page.keyboard.press('Escape');
  await expect(kiosk).toHaveCount(0);
  await expect(page.locator(coinPill)).toContainText(String(60 + earned + left * cheap - 3));
  expect(errors).toEqual([]);
});

test('seed kiosk: walk up to it on the square and buy seeds', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.seedShop, coins: 60 });
  await expect(page.locator('.action-touch')).toContainText('Buy seeds');
  await expect(page.getByRole('region', { name: 'Building details' })).toContainText('Seeds and compost');
  await page.keyboard.press('KeyE');
  const kiosk = page.getByRole('dialog', { name: 'Seed kiosk' });
  await expect(kiosk).toBeVisible();
  await expect(kiosk).toContainText('Sell your harvest at Bu Sari’s stall across the road.');
  await kiosk.getByRole('button', { name: 'Buy 5 Corn seeds' }).click();
  await expect.poll(() => readSaved(page, 'coins')).toBe(60 - 15);
  expect(errors).toEqual([]);
});

test('market: asking a buyer for more works while their face says so; asked too much twice, they leave', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 60, items: [{ itemId: 'chili', quantity: 5 }] });
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Market stall' });
  const buyer = dialog.getByRole('region', { name: /^Buyer: / });
  await callBuyer(page);
  const name = (await buyer.getAttribute('aria-label'))!.replace('Buyer: ', '');
  // Ask until the buyer looks unsure: each ask while pleased is agreed.
  for (let i = 0; i < 6 && (await buyer.getAttribute('class'))!.includes('buyer--happy'); i += 1) {
    await dialog.getByRole('button', { name: 'Ask for more' }).click();
    await expect(buyer).toContainText(/Alright, \d+ each\./);
  }
  await expect(buyer).toHaveClass(/buyer--unsure/);
  // Once more is too much: refused, and the buyer is cross; once more again and they walk off.
  await dialog.getByRole('button', { name: 'Ask for more' }).click();
  await expect(buyer).toContainText(/Too pricey! \d+ each, no more\./);
  await expect(buyer).toHaveClass(/buyer--cross/);
  await dialog.getByRole('button', { name: 'Ask for more' }).click();
  await expect(dialog).toContainText(`“Too dear for me.” ${name} walked off.`);
  await expect(page.locator(coinPill)).toContainText('60');
  expect(errors).toEqual([]);
});

test('mill: production continues while the game is closed, then collect', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.mill, coins: 60, items: [{ itemId: 'corn', quantity: 6 }] });
  await expect(page.locator('.action-touch')).toContainText('Use the mill');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Mill', exact: true });
  // v1.12: queued rather than made by hand.
  await dialog.getByRole('button', { name: 'Queue Corn flour' }).click();
  await dialog.getByRole('button', { name: 'Queue Corn flour' }).click();
  await expect(dialog).toContainText('Queue 2 of 2');
  await expect(dialog.getByRole('button', { name: 'Queue Corn flour' })).toBeDisabled();

  // Close the game and come back three minutes later.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Menu/ }).click();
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
  await expect(page.locator('.action-touch')).toContainText('Open the barn');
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
  await expect(page.locator('.action-touch')).toContainText('Read the orders');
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
