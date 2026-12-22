import { expect, test, type Locator, type Page } from '@playwright/test';
import { STAND, WORKSHOP_STATES, continueFromPreparedSave, readSavedJson, watchErrors, fromMenu } from './helpers';

/*
 * Scrolling inside panels, with real touch gestures (Chrome DevTools Protocol
 * Input.synthesizeScrollGesture, touch source) on the phone profile and the mouse wheel on
 * desktop. Each test forces overflow, scrolls to the end, taps a control at the bottom, and
 * checks the header stays put and the 3D view and farmer do not react.
 */

const FULL_BACKPACK = [
  { itemId: 'corn', quantity: 10 },
  { itemId: 'chili', quantity: 9 },
  { itemId: 'tomato', quantity: 8 },
  { itemId: 'sweet-potato', quantity: 5 },
  { itemId: 'cassava', quantity: 4 },
  { itemId: 'pineapple', quantity: 3 },
  { itemId: 'seed-corn', quantity: 6 },
  { itemId: 'seed-chili', quantity: 4 },
  { itemId: 'seed-tomato', quantity: 4 },
  { itemId: 'fertilizer', quantity: 4 },
  { itemId: 'corn-flour', quantity: 2 },
  { itemId: 'sambal', quantity: 1 },
];

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface WorldState {
  camera: { yaw: number; pitch: number; zoom: number };
  player: { x: number; z: number; facing: number };
}

async function world(page: Page): Promise<WorldState> {
  return page.evaluate(() => {
    const d = (window as unknown as { __kebunDebug: { camera(): WorldState['camera']; player(): WorldState['player'] } }).__kebunDebug;
    return { camera: d.camera(), player: d.player() };
  });
}

function expectSameWorld(before: WorldState, after: WorldState): void {
  expect(after.camera.yaw).toBeCloseTo(before.camera.yaw, 4);
  expect(after.camera.pitch).toBeCloseTo(before.camera.pitch, 4);
  expect(after.camera.zoom).toBeCloseTo(before.camera.zoom, 4);
  expect(after.player.x).toBeCloseTo(before.player.x, 3);
  expect(after.player.z).toBeCloseTo(before.player.z, 3);
}

/**
 * One real one-finger drag upwards inside the element (content scrolls down), sent as raw
 * touchStart / touchMove / touchEnd events, which the browser scrolls natively. (The
 * synthesized scroll-gesture command does not scroll anything in headless Chromium.)
 */
async function touchDrag(page: Page, area: Locator, distance = 180): Promise<void> {
  const box = (await area.boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height * 0.8);
  const steps = 12;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y - (distance * i) / steps) }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(150);
}

/** Waits for opening animations (slide-in, rise) so measurements are of the resting layout. */
async function settle(el: Locator): Promise<void> {
  await el.evaluate((node) => Promise.all(node.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))));
}

const metrics = (area: Locator) => area.evaluate((el) => ({ top: el.scrollTop, height: el.scrollHeight, visible: el.clientHeight }));

/** Scrolls by touch until the end, checking each drag moves the content. */
async function touchScrollToEnd(page: Page, area: Locator): Promise<void> {
  const start = await metrics(area);
  expect(start.height, 'content should overflow for this test').toBeGreaterThan(start.visible + 20);
  expect(start.top).toBe(0);
  for (let i = 0; i < 12; i++) {
    const before = await metrics(area);
    if (before.top + before.visible >= before.height - 2) return;
    await touchDrag(page, area);
    const after = await metrics(area);
    expect(after.top, 'a one-finger drag scrolls the panel').toBeGreaterThan(before.top);
  }
  const end = await metrics(area);
  expect(end.top + end.visible).toBeGreaterThanOrEqual(end.height - 2);
}

/** The panel, its fixed header and close button stay inside the screen. */
async function expectInsideScreen(page: Page, panel: Locator, header: Locator, close: Locator): Promise<void> {
  const view = page.viewportSize()!;
  for (const el of [panel, header, close]) {
    const b = (await el.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(-1);
    expect(b.y).toBeGreaterThanOrEqual(-1);
    expect(b.x + b.width).toBeLessThanOrEqual(view.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(view.height + 1);
  }
}

/** An element is fully visible inside the scroll area (not clipped). */
async function expectFullyVisibleIn(area: Locator, el: Locator): Promise<void> {
  const a = (await area.boundingBox())!;
  const b = (await el.boundingBox())!;
  expect(b.y).toBeGreaterThanOrEqual(a.y - 1);
  expect(b.y + b.height).toBeLessThanOrEqual(a.y + a.height + 1);
}

async function dialogParts(page: Page, name: string) {
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  await settle(dialog);
  return { dialog, header: dialog.locator('.dialog__head'), close: dialog.getByRole('button', { name: 'Close' }), body: dialog.locator('.dialog__body') };
}

/** Runs the same checks for a dialog: scroll to the end by touch, header fixed, world still. */
async function checkDialogTouchScroll(page: Page, name: string): Promise<Awaited<ReturnType<typeof dialogParts>>> {
  const parts = await dialogParts(page, name);
  await expectInsideScreen(page, parts.dialog, parts.header, parts.close);
  const headerBefore = (await parts.header.boundingBox())!;
  const before = await world(page);
  await touchScrollToEnd(page, parts.body);
  const headerAfter = (await parts.header.boundingBox())!;
  expect(headerAfter.y).toBeCloseTo(headerBefore.y, 0);
  await expectInsideScreen(page, parts.dialog, parts.header, parts.close);
  expectSameWorld(before, await world(page));
  return parts;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('kebun-debug', '1'));
});

test.describe('phone: touch scrolling inside panels', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch gestures on the phone profile');

  test('backpack scrolls by touch to its last line; header fixed; the world does not react', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...STAND.barn, items: FULL_BACKPACK });
    await page.getByRole('button', { name: /^Backpack/ }).tap();
    const panel = page.getByRole('complementary', { name: 'Backpack' });
    const header = panel.locator('.backpack__head');
    const close = panel.getByRole('button', { name: 'Close backpack' });
    const body = panel.locator('.backpack__body');
    await settle(panel);
    await expectInsideScreen(page, panel, header, close);
    const headerBefore = (await header.boundingBox())!;
    const before = await world(page);
    await touchScrollToEnd(page, body);
    // The closing hint, which used to be cut off, is now fully readable.
    await expectFullyVisibleIn(body, body.locator('> .hint').last());
    expect((await header.boundingBox())!.y).toBeCloseTo(headerBefore.y, 0);
    expectSameWorld(before, await world(page));
    await close.tap();
    await expect(panel).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('journal scrolls through quest cards, and the last card’s Claim works', async ({ page }) => {
    const errors = watchErrors(page);
    const quests = {
      mainIndex: 0,
      mainProgress: 0,
      side: [],
      sideDone: [],
      daily: { day: today(), items: [{ id: 'daily-deliver', progress: 0, claimed: false }, { id: 'daily-harvest', progress: 4, claimed: false }, { id: 'daily-water', progress: 6, claimed: false }] },
    };
    await continueFromPreparedSave(page, { ...STAND.barn, coins: 60, data: { quests } });
    await fromMenu(page, 'Journal');
    const journal = page.getByRole('dialog', { name: 'Journal' });
    await expect(journal).toBeVisible();
    await settle(journal);
    await journal.getByRole('tab', { name: 'Daily' }).tap();
    // When a tap is held up (on GitHub's runner the list was left 6 px down: exactly the tab's
    // offset), Playwright retries it after scrolling the tab to the top of its list. This test
    // is about scrolling by touch from the top, so it starts there.
    await journal.locator('.dialog__body').evaluate((el) => {
      el.scrollTop = 0;
    });
    const { body, close, dialog } = await checkDialogTouchScroll(page, 'Journal');
    const last = body.locator('article[aria-label="Watering round"]');
    await expectFullyVisibleIn(body, last);
    await last.getByRole('button', { name: 'Claim Watering round' }).tap();
    await expect(last.getByText('✓ Claimed')).toBeVisible();
    // The claim's toast stays readable on top, but taps there reach the panel, not the toast.
    const toast = page.locator('.toast').last();
    await expect(toast).toBeVisible();
    const toastTakesTaps = await toast.evaluate((t) => {
      const b = t.getBoundingClientRect();
      return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('.toast') != null;
    });
    expect(toastTakesTaps).toBe(false);
    await expect.poll(() => readSavedJson(page, 'coins')).toBe(80);
    await close.tap();
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('market stall scrolls through many items, and the last row’s Sell works', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...STAND.market, coins: 60, items: FULL_BACKPACK });
    await page.locator('.action-button').tap();
    // v1.12: the long list of everything at once is the tengkulak's.
    await page.getByRole('dialog', { name: 'Market stall' }).getByRole('tab', { name: 'Tengkulak' }).tap();
    const { body } = await checkDialogTouchScroll(page, 'Market stall');
    const lastSell = body.getByRole('button', { name: /^Sell 1 / }).last();
    await expectFullyVisibleIn(body, lastSell);
    const coins = (await readSavedJson(page, 'coins')) as number;
    await lastSell.tap();
    await expect.poll(() => readSavedJson(page, 'coins')).toBeGreaterThan(coins);
    expect(errors).toEqual([]);
  });

  test('mill scrolls through queue, goods, recipes and upgrades, and the upgrade works', async ({ page }) => {
    const errors = watchErrors(page);
    const now = Date.now() - 1000;
    const mill = {
      id: 'corn-mill',
      owned: true,
      level: 2,
      queue: [
        { id: 'job-1', recipeId: 'corn-flour', startedAt: now, blockedAt: null, durationMs: 52174 },
        { id: 'job-2', recipeId: 'chili-powder', startedAt: null, blockedAt: null, durationMs: 69565 },
        { id: 'job-3', recipeId: 'corn-flour', startedAt: null, blockedAt: null, durationMs: 52174 },
      ],
      storage: { capacity: 10, maxItems: 10, stacks: [{ itemId: 'corn-flour', quantity: 4 }, { itemId: 'chili-powder', quantity: 3 }] },
    };
    const kitchen = { id: 'sambal-kitchen', owned: false, level: 1, queue: [], storage: { capacity: 10, maxItems: 6, stacks: [] } };
    await continueFromPreparedSave(page, { ...STAND.mill, coins: 1000, items: [{ itemId: 'corn', quantity: 20 }, { itemId: 'chili', quantity: 10 }], data: { buildings: [mill, kitchen, ...WORKSHOP_STATES], jobSeq: 3 } });
    await page.locator('.action-button').tap();
    const { body } = await checkDialogTouchScroll(page, 'Mill');
    const upgrade = body.getByRole('button', { name: /Upgrade/ });
    await expectFullyVisibleIn(body, upgrade);
    await upgrade.tap();
    await expect(page.locator('.toast').filter({ hasText: /level 3/i })).toBeVisible();
    await expect.poll(() => readSavedJson(page, 'buildings.0.level')).toBe(3);
    expect(errors).toEqual([]);
  });

  test('order board keeps every order reachable', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...STAND.board, coins: 60 });
    await page.locator('.action-button').tap();
    const parts = await dialogParts(page, 'Order board');
    await expectInsideScreen(page, parts.dialog, parts.header, parts.close);
    const m = await metrics(parts.body);
    if (m.height > m.visible + 2) await touchScrollToEnd(page, parts.body);
    const lastAside = parts.body.getByRole('button', { name: 'Set aside' }).last();
    await expectFullyVisibleIn(parts.body, lastAside);
    await lastAside.tap();
    await expect(page.locator('.toast').last()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('desktop: mouse wheel and fitting content', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse wheel on desktop');

  test('the wheel scrolls a long panel without zooming the camera; short panels get no scrollbar', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...STAND.market, coins: 60, items: FULL_BACKPACK });
    await page.setViewportSize({ width: 1280, height: 480 });
    await page.keyboard.press('KeyE');
    // v1.12: the long list of everything at once is the tengkulak's.
    await page.getByRole('dialog', { name: 'Market stall' }).getByRole('tab', { name: 'Tengkulak' }).click();
    const { body, header } = await dialogParts(page, 'Market stall');
    const m = await metrics(body);
    expect(m.height).toBeGreaterThan(m.visible + 20);
    const before = await world(page);
    const headerY = (await header.boundingBox())!.y;
    const box = (await body.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 500);
    await expect.poll(async () => (await metrics(body)).top).toBeGreaterThan(0);
    expectSameWorld(before, await world(page));
    expect((await header.boundingBox())!.y).toBeCloseTo(headerY, 0);
    await page.keyboard.press('Escape');

    // A panel whose content fits shows no scrollbar and cannot scroll.
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('button', { name: /^Menu/ }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    const settings = page.getByRole('dialog', { name: 'Settings' }).locator('.dialog__body');
    const fit = await settings.evaluate((el) => ({ overflow: el.scrollHeight - el.clientHeight, gutter: (el as HTMLElement).offsetWidth - el.clientWidth }));
    if (fit.overflow <= 1) expect(fit.gutter).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('desktop: keyboard with panels', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard on desktop');

  test('keyboard focus stays where the player put it inside a panel that updates live', async ({ page }) => {
    await continueFromPreparedSave(page, { ...STAND.mill, items: [{ itemId: 'corn', quantity: 10 }, { itemId: 'chili', quantity: 6 }] });
    await page.keyboard.press('KeyE');
    const { dialog } = await dialogParts(page, 'Mill');
    // A running job makes the panel update several times a second. (Since v1.4 the first
    // recipe is beras, which needs gabah, so the buttons are picked by name.)
    await dialog.getByRole('button', { name: 'Queue Corn flour' }).click();
    const target = dialog.getByRole('button', { name: 'Queue Chili powder' });
    await target.focus();
    await page.waitForTimeout(1500);
    await expect(target).toBeFocused();
  });

  test('gameplay keys work immediately after closing a panel, every time', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...STAND.barn, items: [{ itemId: 'corn', quantity: 5 }] });
    const backpack = page.getByRole('complementary', { name: 'Backpack' });
    for (let round = 0; round < 5; round++) {
      await page.keyboard.press('KeyJ');
      const journal = page.getByRole('dialog', { name: 'Journal' });
      await expect(journal).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(journal).toBeHidden();
      await page.keyboard.press('KeyB');
      await expect(backpack, `round ${round + 1}`).toBeVisible();
      await page.keyboard.press('KeyB');
      await expect(backpack).toBeHidden();
    }
    await expect(page.getByRole('button', { name: 'Resume' })).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
