import { expect, test, type Page } from '@playwright/test';
import { plotLayout, slotFor } from '../src/config/gameConfig';
import { getItem } from '../src/config/items';
import { SEASON_DAYS } from '../src/config/seasons';
import { middlemanPrice } from '../src/economy/buyers';
import { hotItemOn, marketPrice } from '../src/economy/prices';
import { seasonAt } from '../src/environment/environment';
import { STAND, advanceGameTime, continueFromPreparedSave, enableDiagnostics, readSavedJson, sowSeeds, watchErrors } from './helpers';

/** v1.4: rice in the paddies, the seasons, and the market's prices of the day. */

const PADDY = slotFor('paddy-0')!;
const PADDY_INDEX = plotLayout().findIndex((s) => s.id === 'paddy-0');

async function farmNow(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __kebunDebug: { now(): number } }).__kebunDebug.now());
}

async function act(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator('.action-button').tap();
  else await page.keyboard.press('KeyE');
}

async function expectAction(page: Page, isMobile: boolean, label: string): Promise<void> {
  if (isMobile) await expect(page.locator('.action-button')).toHaveAttribute('aria-label', label);
  else await expect(page.locator('.action-touch')).toContainText(label);
}

test('rice: plough a paddy and sow rice seedlings (v1.12: left for the player to find, not in the tutorial)', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { x: PADDY.x, z: PADDY.z, facing: 0, items: [{ itemId: 'seed-rice', quantity: 4 }] });

  await expectAction(page, isMobile, 'Plough the paddy');
  await act(page, isMobile);
  await expectAction(page, isMobile, 'Plant rice');
  await act(page, isMobile);
  await sowSeeds(page);
  await expect.poll(() => readSavedJson(page, `plots.${PADDY_INDEX}.state.cropId`), { timeout: 20_000 }).toBe('rice');
  expect(await readSavedJson(page, `plots.${PADDY_INDEX}.id`)).toBe('paddy-0');

  // Planted in the rains, the rain keeps the paddy flooded; in the dry season it waits for the
  // pump (v1.7; it was a bamboo pipe and the can until then).
  const rainy = seasonAt(await farmNow(page)).id === 'rainy';
  const plotCard = page.locator('.plot-card');
  await expect(plotCard).toBeVisible();
  if (rainy) await expect(plotCard).toContainText('Rain-fed');
  else await expect(plotCard).not.toContainText('Rain-fed');
  expect(errors).toEqual([]);
});

test('the season with its day sits beside the weather, and turns with a message', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, items: [] });
  const pill = page.locator('.env-pill');
  const now = await farmNow(page);
  const season = seasonAt(now);
  const name = season.id === 'rainy' ? 'Rainy season' : 'Dry season';
  await expect(pill).toHaveAttribute('aria-label', new RegExp(`^${name}, day ${season.day} of ${SEASON_DAYS}\\.`));
  await expect(pill.locator('.env-pill__season-day')).toHaveText(`day ${season.day}/${SEASON_DAYS}`);
  // Phones show the icon and the day; wider screens the name too.
  await expect(pill.locator('.env-pill__season-name')).toBeVisible({ visible: !isMobile });

  // To one minute into the next season.
  await advanceGameTime(page, season.endsAt - now + 60_000);
  const next = season.id === 'rainy' ? 'Dry season' : 'Rainy season';
  await expect(pill).toHaveAttribute('aria-label', new RegExp(`^${next}, day 1 of ${SEASON_DAYS}\\.`));
  await expect(page.locator('.toast').filter({ hasText: season.id === 'rainy' ? 'The dry season has begun' : 'The rainy season has begun' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the market shows today’s price and the usual one, names the item of the day, and the tengkulak pays less', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 100, items: [{ itemId: 'chili', quantity: 5 }, { itemId: 'rice', quantity: 6 }] });
  await act(page, isMobile);
  const dialog = page.getByRole('dialog', { name: 'Market stall' });
  await expect(dialog).toBeVisible();
  // Opening the stall sold nothing (v1.6.1: on a phone, the tap's click landed on "Sell all").
  await expect(dialog.locator('.crate').filter({ hasText: 'Unhulled rice' })).toContainText('6');
  const now = await farmNow(page);
  const hot = hotItemOn(now)!;

  // v1.12: everything at once goes to the tengkulak, at less than the day's price. v1.14: the
  // item of the day is named there (the serving side is a short panel beside the buyers).
  const tab = dialog.getByRole('tab', { name: 'Tengkulak' });
  if (isMobile) await tab.tap();
  else await tab.click();
  await expect(dialog.locator('.market__today--hot')).toContainText(`In demand today: ${getItem(hot)!.name}`);
  const row = dialog.locator('.row').filter({ hasText: 'Chili' });
  const price = marketPrice('chili', now);
  const usual = getItem('chili')!.sellPrice;
  await expect(row.locator('.today-price')).toHaveAttribute('aria-label', price === usual ? `${price} each` : `${price} each today, usually ${usual}`);
  const cheap = middlemanPrice(price);
  await expect(row.getByRole('button', { name: 'Sell all Chili' })).toContainText(String(5 * cheap));

  const sell = row.getByRole('button', { name: 'Sell all Chili' });
  if (isMobile) await sell.tap();
  else await sell.click();
  await expect(page.locator('.toast').filter({ hasText: `The tengkulak took 5 chili for ${5 * cheap} coins.` })).toBeVisible();
  await expect(page.locator('.coin-pill')).toContainText(String(100 + 5 * cheap));
  expect(errors).toEqual([]);
});
