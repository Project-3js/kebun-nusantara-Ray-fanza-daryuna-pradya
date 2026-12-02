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

test('touch layout: all seven tools fit between the joystick and the action button on small and large phones', async ({ page }) => {
  await startNewGame(page);
  await page.evaluate(() => document.fonts.ready);
  type Box = { x: number; y: number; width: number; height: number };
  const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  // 640×360 small Android, 667×375 iPhone SE, 844×390 iPhone 14, 932×430 large phones.
  for (const size of [
    { width: 640, height: 360 },
    { width: 667, height: 375 },
    { width: 844, height: 390 },
    { width: 932, height: 430 },
  ]) {
    await page.setViewportSize(size);
    const tools = page.getByRole('toolbar', { name: 'Tools' }).getByRole('button');
    await expect(tools).toHaveCount(7);
    const bar = (await page.getByRole('toolbar', { name: 'Tools' }).boundingBox())!;
    const stick = (await page.locator('.joystick').boundingBox())!;
    const action = (await page.locator('.action-touch').boundingBox())!;
    expect(overlaps(bar, stick), `toolbar over joystick at ${size.width}×${size.height}`).toBe(false);
    expect(overlaps(bar, action), `toolbar over action button at ${size.width}×${size.height}`).toBe(false);
    expect(bar.x).toBeGreaterThanOrEqual(0);
    expect(bar.x + bar.width).toBeLessThanOrEqual(size.width);
    for (let i = 0; i < 7; i += 1) {
      const b = (await tools.nth(i).boundingBox())!;
      expect(b.width, `tool ${i + 1} width at ${size.width}`).toBeGreaterThanOrEqual(36);
      expect(b.x).toBeGreaterThanOrEqual(bar.x);
      expect(b.x + b.width).toBeLessThanOrEqual(bar.x + bar.width + 0.5);
    }
    // A tool name is either shown in full or hidden (icon only), never cut to "C…".
    // The seeds tool is left out: it shows the crop name, which may be long by design.
    const cut = await page.locator('.tool__label').evaluateAll((labels) =>
      labels
        .filter((l, i) => {
          if (i === 2 || (l as HTMLElement).offsetParent === null) return false;
          const text = document.createRange();
          text.selectNodeContents(l);
          return text.getBoundingClientRect().width > l.getBoundingClientRect().width + 0.25;
        })
        .map((l) => l.textContent),
    );
    expect(cut, `cut tool names at ${size.width}×${size.height}`).toEqual([]);
  }
  // The tools still work after the resize: picking the axe selects it.
  await page.getByRole('button', { name: 'Axe', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Axe', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('touch layout: a region gate’s preview card stays clear of the action button', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.highlandGate, coins: 120 });
  const card = page.getByRole('region', { name: 'Region details' });
  await expect(card).toContainText('Highland Plantation');
  await expect(card.locator('li.is-missing')).toHaveText(['✗ Level 5 needed (you: 1)', '✗ 500 coins to open']);
  type Box = { x: number; y: number; width: number; height: number };
  const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  for (const size of [
    { width: 640, height: 360 },
    { width: 667, height: 375 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(250);
    const c = (await card.boundingBox())!;
    for (const sel of ['.action-button', '.action-touch__label']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(overlaps(c, { x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16 }), `card over ${sel} at ${size.width}×${size.height}`).toBe(false);
    }
  }
  // The full details are one tap away.
  await page.locator('.action-button').tap();
  const dialog = page.getByRole('dialog', { name: 'Highland Plantation' });
  await expect(dialog).toContainText('Grows here: Strawberry');
  await expect(dialog).toContainText('To gather: wood (Sumatran pine)');
  expect(errors).toEqual([]);
});
