import { expect, type Page } from '@playwright/test';

/** Collects console errors and uncaught exceptions so tests can assert a clean run. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/**
 * Opens the title screen. Low graphics quality keeps software-rendered CI browsers
 * responsive; it is a real player-facing setting, chosen through the real UI.
 */
export async function openMenuOnLowQuality(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Kebun\s*Nusantara/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Low' }).click();
  await expect(page.getByRole('radio', { name: 'Low' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function startNewGame(page: Page): Promise<void> {
  await openMenuOnLowQuality(page);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
}
