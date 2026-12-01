import { expect, test, type Page } from '@playwright/test';
import { continueFromPreparedSave, readSavedJson, watchErrors } from './helpers';

// Reported on a phone in dark mode, so check exactly that, on both projects.
test.use({ colorScheme: 'dark' });

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const QUESTS = {
  mainIndex: 0,
  mainProgress: 0,
  side: [],
  sideDone: [],
  daily: {
    day: today(),
    items: [
      { id: 'daily-harvest', progress: 4, claimed: false }, // Busy harvest 4/8
      { id: 'daily-deliver', progress: 0, claimed: false }, // Neighbourly 0/1
      { id: 'daily-water', progress: 6, claimed: false }, // Watering round 6/6, 20 coins
    ],
  },
};

async function openDaily(page: Page) {
  await page.getByRole('button', { name: /^Journal/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Journal' });
  await dialog.getByRole('tab', { name: 'Daily' }).click();
  return dialog;
}

test('journal: unfinished tasks can’t be claimed, a finished one pays once and stays claimed after reload', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { x: -8.2, z: 3.2, facing: -Math.PI / 2, coins: 60, data: { quests: QUESTS } });
  const dialog = await openDaily(page);
  const card = (title: string) => dialog.locator(`article[aria-label="${title}"]`);

  // Unfinished: disabled, and visibly different from an active Claim button.
  for (const title of ['Busy harvest', 'Neighbourly']) {
    const button = card(title).locator('button.btn');
    await expect(button).toBeDisabled();
    await expect(button).toHaveClass(/btn--locked/);
  }
  await expect(card('Busy harvest')).toContainText('4/8');
  await expect(card('Neighbourly')).toContainText('0/1');
  const style = (title: string) => card(title).locator('button.btn').evaluate((b) => getComputedStyle(b).backgroundColor);
  const lockedBg = await style('Busy harvest');
  const activeBg = await style('Watering round');
  expect(lockedBg).toBe('rgba(0, 0, 0, 0)');
  expect(activeBg).not.toBe(lockedBg);

  // Forcing taps on unfinished tasks pays nothing. On a phone the dialog scrolls, so bring
  // each card into view first.
  for (const title of ['Busy harvest', 'Neighbourly']) {
    const button = card(title).locator('button.btn');
    await button.scrollIntoViewIfNeeded();
    await button.click({ force: true });
  }
  await expect.poll(() => readSavedJson(page, 'coins')).toBe(60);

  // Five instant taps on the finished task: exactly one reward.
  await card('Watering round').scrollIntoViewIfNeeded();
  await card('Watering round')
    .locator('button.btn')
    .evaluate((b) => {
      for (let i = 0; i < 5; i++) (b as HTMLButtonElement).click();
    });
  await expect(card('Watering round').getByText('✓ Claimed')).toBeVisible();
  await expect(page.locator('.toast').filter({ hasText: 'Daily task done: Watering round' })).toHaveCount(1);
  await expect(page.locator('.toast').filter({ hasText: 'Already claimed' })).toHaveCount(0);
  await expect.poll(() => readSavedJson(page, 'coins')).toBe(80);
  await expect.poll(() => readSavedJson(page, 'quests.daily.items.2.claimed')).toBe(true);
  await expect.poll(() => readSavedJson(page, 'stats.questsClaimed')).toBe(1);

  // Reload: still claimed, no Claim button, no extra coins.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
  const again = await openDaily(page);
  await expect(again.locator('article[aria-label="Watering round"]').getByText('✓ Claimed')).toBeVisible();
  await expect(again.locator('article[aria-label="Watering round"] button.btn')).toHaveCount(0);
  await expect(again.locator('article[aria-label="Busy harvest"] button.btn')).toBeDisabled();
  await expect.poll(() => readSavedJson(page, 'coins')).toBe(80);
  expect(errors).toEqual([]);
});
