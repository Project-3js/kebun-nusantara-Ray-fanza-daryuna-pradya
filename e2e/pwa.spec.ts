import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openMenuOnLowQuality, readSavedJson } from './helpers';

test.skip(({ isMobile }) => isMobile, 'service worker flows run once, on desktop');

async function waitForServiceWorkerControl(page: Page): Promise<void> {
  await expect(page.getByText('Ready to play offline')).toBeVisible({ timeout: 60_000 });
  // The first visit installs the worker; the next load is controlled by it.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30_000 }).toBe(true);
}

test('offline: after one visit the game opens, plays and saves with no connection', async ({ page, context }) => {
  await openMenuOnLowQuality(page);
  await waitForServiceWorkerControl(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Kebun\s*Nusantara/ })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
  const prompt = page.locator('.action-touch');
  await expect(prompt).toContainText('Till soil');
  await page.keyboard.press('KeyE');
  await expect(prompt).toContainText('Plant corn');
  await expect.poll(() => readSavedJson(page, 'plots.0.state.kind')).toBe('tilled');
  // Fully offline, nothing came from the network.
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await context.setOffline(false);
});

test('update: a new version is offered, the game saves, and it switches on request', async ({ page }) => {
  const swPath = 'dist/sw.js';
  const original = readFileSync(swPath, 'utf8');
  try {
    await openMenuOnLowQuality(page);
    await waitForServiceWorkerControl(page);
    await page.getByRole('button', { name: 'New game' }).click();
    await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
    await page.keyboard.press('KeyE');
    await expect(page.locator('.action-touch')).toContainText('Plant corn');

    // Simulate a deploy: the service worker file changes on the server.
    appendFileSync(swPath, `\n// deploy ${Date.now()}\n`);
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });
    const banner = page.getByRole('status').filter({ hasText: 'A new version of the game is ready.' });
    await expect(banner).toBeVisible({ timeout: 60_000 });
    await banner.getByRole('button', { name: 'Update now' }).click();

    // The page reloads under the new worker; the farm was saved first.
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled({ timeout: 60_000 });
    await expect.poll(() => readSavedJson(page, 'plots.0.state.kind')).toBe('tilled');
  } finally {
    writeFileSync(swPath, original);
  }
});
