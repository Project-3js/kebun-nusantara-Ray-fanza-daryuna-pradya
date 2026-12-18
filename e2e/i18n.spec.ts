import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';

test.describe('desktop: languages', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard and mouse');

  test('a new player gets Bahasa Indonesia; English is one tap away and remembered', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Kebun\s*Nusantara/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.getByRole('button', { name: 'Permainan baru' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Bahasa Indonesia' })).toHaveAttribute('aria-checked', 'true');

    // Switch on the title screen: everything changes at once, and stays after a reload.
    await page.getByRole('radio', { name: 'English' }).click();
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.reload();
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible({ timeout: 30_000 });

    // Back to Bahasa Indonesia from the settings (the heading also says “Language” there).
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog).toContainText('Language');
    await dialog.getByRole('radio', { name: 'Low' }).click();
    await dialog.getByRole('radio', { name: 'Bahasa Indonesia' }).click();
    await expect(page.getByRole('dialog', { name: 'Pengaturan' })).toContainText('Bahasa / Language');
    await page.keyboard.press('Escape');

    // In the game: tools, the action prompt and the plot card are in Indonesian…
    await page.getByRole('button', { name: 'Permainan baru' }).click();
    const tools = page.getByRole('toolbar', { name: 'Alat' });
    await expect(tools).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Cangkul', exact: true })).toBeVisible();
    await expect(page.locator('.action-touch')).toContainText('Cangkul tanah');
    await expect(page.getByRole('region', { name: 'Info petak' })).toContainText('Rumput liar');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.action-touch')).toContainText('Tanam jagung');

    // …and switching in the middle of play changes them straight away.
    await page.getByRole('button', { name: /^Menu/ }).click();
    await page.getByRole('button', { name: 'Pengaturan' }).click();
    await page.getByRole('radio', { name: 'English' }).click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.action-touch')).toContainText('Plant corn');
    await expect(page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Hoe', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Plot details' })).toContainText('Tilled soil');
    expect(errors).toEqual([]);
  });
});

test.describe('phone: languages', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch');

  test('the touch controls speak Bahasa Indonesia by default', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Permainan baru' })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Pengaturan' }).tap();
    await page.getByRole('radio', { name: 'Rendah' }).tap();
    await page.getByRole('button', { name: 'Tutup' }).tap();
    await page.getByRole('button', { name: 'Permainan baru' }).tap();
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Cangkul tanah');
    await expect(page.locator('.action-touch__label')).toHaveText('Cangkul tanah');
    await expect(page.getByLabel('Area gerak: tekan dan geser untuk berjalan')).toBeVisible();
    await action.tap();
    await expect(action).toHaveAttribute('aria-label', 'Tanam jagung');
    expect(errors).toEqual([]);
  });
});
