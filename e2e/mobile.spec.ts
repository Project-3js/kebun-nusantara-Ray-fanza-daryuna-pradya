import { expect, test } from '@playwright/test';
import { STAND, continueFromPreparedSave, enableDiagnostics, moveToDryWeather, readSavedJson, startNewGame, watchErrors, fromMenu, sowSeeds } from './helpers';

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
  // v1.12: the seeds are sown one at a time.
  await sowSeeds(page);
  await expect(action).toHaveAttribute('aria-label', 'Water');
  await expect(page.locator('.tool__key')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('portrait orientation shows the rotate-device message (in Bahasa Indonesia, the default)', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 860 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Miringkan HP-mu untuk bermain.');
});

test('touch layout: open the order board with the action button', async ({ page }) => {
  await continueFromPreparedSave(page, { ...STAND.board, items: [{ itemId: 'corn', quantity: 20 }, { itemId: 'chili', quantity: 12 }, { itemId: 'tomato', quantity: 12 }] });
  const action = page.locator('.action-button');
  await expect(action).toHaveAttribute('aria-label', 'Read the orders');
  await action.tap();
  await expect(page.getByRole('dialog', { name: 'Order board' })).toBeVisible();
  await expect(page.locator('.order')).toHaveCount(3);
});

test('touch layout: the tap that opens the market presses nothing in it, and a tap beside a dialog presses nothing behind it', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.market, coins: 100, items: [{ itemId: 'chili', quantity: 5 }, { itemId: 'rice', quantity: 6 }] });
  const action = page.locator('.action-button');
  await expect(action).toHaveAttribute('aria-label', 'Visit the market');
  // A finger's tap, held for a moment as a real one is: the press opens the stall at once, and
  // when the finger lifts the browser clicks whatever is under it by then (v1.6.1: the second
  // row's "Sell all", which sold the whole stack of rice).
  const box = (await action.boundingBox())!;
  const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
  const dialog = page.getByRole('dialog', { name: 'Market stall' });
  await expect(dialog).toBeVisible();
  // Once it has risen into place (it opens with a 0.2 s rise; on a fast machine the check below
  // came in the middle of it, with a gap between rows under the finger), there is a button of
  // the stall under the finger.
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.getAnimations({ subtree: true }).every((a) => a.playState !== 'running') ?? false);
  // (v1.12: the stall's first tab is the buyer and the crates; the finger is on the stall or on
  // the dim backdrop beside it.)
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.dialog, .scrim') != null, finger), 'the stall or its backdrop is under the finger').toBe(true);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);
  await expect(dialog).toBeVisible();
  await expect(page.locator('.coin-pill')).toHaveText('100');
  // Nothing went on the scale, nothing was sold.
  await expect(dialog.locator('.crate').filter({ hasText: 'Unhulled rice' })).toContainText('6');
  await expect(dialog.locator('.crate').filter({ hasText: 'Chili' })).toContainText('5');
  await expect(dialog.locator('.scale__slot.is-full')).toHaveCount(0);

  // A tap on the dim backdrop closes the dialog at the press; its click must not reach the button
  // behind (the backpack button, or else a tool). v1.12: the stall now spans the screen, so this
  // is tried on the Menu, which leaves the tools uncovered.
  await dialog.getByRole('button', { name: 'Close' }).tap();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: /^Menu/ }).tap();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu).toBeVisible();
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.getAnimations({ subtree: true }).every((a) => a.playState !== 'running') ?? false);
  const spot = await page.evaluate(() => {
    for (const sel of ['[data-tour="backpack"]', '.toolbar button']) {
      for (const el of document.querySelectorAll<HTMLElement>(sel)) {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (document.elementFromPoint(x, y)?.classList.contains('scrim')) return { sel, x, y, pressed: el.getAttribute('aria-pressed') ?? el.getAttribute('aria-checked') };
      }
    }
    return null;
  });
  expect(spot, 'a button behind the backdrop').not.toBeNull();
  await page.touchscreen.tap(spot!.x, spot!.y);
  await expect(menu).toBeHidden();
  await page.waitForTimeout(800);
  await expect(page.getByRole('complementary', { name: 'Backpack' })).toBeHidden();
  const after = await page.evaluate(({ sel, x, y }) => {
    const el = [...document.querySelectorAll<HTMLElement>(sel)].find((e) => {
      const r = e.getBoundingClientRect();
      return Math.abs(r.left + r.width / 2 - x) < 1 && Math.abs(r.top + r.height / 2 - y) < 1;
    });
    return el ? (el.getAttribute('aria-pressed') ?? el.getAttribute('aria-checked')) : 'gone';
  }, spot!);
  expect(after).toBe(spot!.pressed);
  expect(errors).toEqual([]);
});

test('touch layout: the journal opens from the HUD and shows daily tasks', async ({ page }) => {
  await startNewGame(page);
  await fromMenu(page, 'Journal');
  const dialog = page.getByRole('dialog', { name: 'Journal' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('tab', { name: 'Daily' }).tap();
  await expect(dialog.locator('.quest')).toHaveCount(3);
});

test('touch layout: the build menu and placement controls work by tap', async ({ page }) => {
  await startNewGame(page);
  await fromMenu(page, 'Build');
  await page.getByRole('dialog', { name: 'Build' }).getByRole('tab', { name: 'Decor' }).tap();
  await page.getByRole('dialog', { name: 'Build' }).getByRole('button', { name: 'Place Bamboo torch' }).tap();
  const bar = page.getByRole('region', { name: 'Placement' });
  await expect(bar.getByRole('button', { name: 'Rotate' })).toBeVisible();
  await expect(page.locator('.action-button')).toHaveCount(0);
  // The joystick stays while placing, to walk the farmer; the bar stays clear of the middle of
  // the view and of the joystick, on small and large phones.
  await expect(page.locator('.joystick-zone')).toHaveCount(1);
  for (const size of [
    { width: 640, height: 360 },
    { width: 667, height: 375 },
    { width: 844, height: 390 },
    { width: 932, height: 430 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(200);
    const b = (await bar.boundingBox())!;
    const stick = (await page.locator('.joystick').boundingBox())!;
    expect(b.x, `bar clear of the joystick at ${size.width}`).toBeGreaterThan(stick.x + stick.width);
    expect(b.x, `bar clear of the middle at ${size.width}`).toBeGreaterThan(size.width / 2 - 20);
    expect(b.x + b.width).toBeLessThanOrEqual(size.width);
    expect(b.y + b.height).toBeLessThanOrEqual(size.height);
  }
  await bar.getByRole('button', { name: 'Cancel' }).tap();
  await expect(bar).toHaveCount(0);
  await expect(page.locator('.action-button')).toBeVisible();
  // The joystick is still there for walking.
  await expect(page.locator('.joystick-zone')).toHaveCount(1);
});

test('touch layout: tap the ground to put a building there, drag it with a finger, walk with the joystick meanwhile, turn the camera with two, and place it', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.meadow, coins: 500 });
  type Placing = { gx: number; gz: number; valid: boolean; reason: string; anchored: boolean } | null;
  type Debug = { placing(): Placing; toScreen(x: number, z: number): { x: number; y: number }; camera(): { yaw: number }; player(): { x: number; z: number } };
  const placing = (): Promise<Placing> => page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.placing());
  const toScreen = (x: number, z: number): Promise<{ x: number; y: number }> => page.evaluate(([px, pz]) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.toScreen(px!, pz!), [x, z]);
  const yaw = (): Promise<number> => page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.camera().yaw);
  const farmer = (): Promise<{ x: number; z: number }> => page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.player());
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y) }] });
  const twoFingers = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Array<{ x: number; y: number }> = []): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: Math.round(p.x), y: Math.round(p.y), id })) });

  await fromMenu(page, 'Build');
  await page.getByRole('dialog', { name: 'Build' }).getByRole('tab', { name: 'Decor' }).tap();
  await page.getByRole('dialog', { name: 'Build' }).getByRole('button', { name: 'Place Bamboo torch' }).tap();
  const bar = page.getByRole('region', { name: 'Placement' });
  await expect(bar).toContainText('Drag on the screen to move it. The joystick walks; two fingers turn the camera.');
  expect(await placing()).toMatchObject({ anchored: false });
  await page.waitForTimeout(600);
  type Box = { x: number; y: number; width: number; height: number };
  const inside = (p: { x: number; y: number }, b: Box): boolean => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
  const barBox = (await bar.boundingBox())!;
  const zone = (await page.locator('.joystick-zone').boundingBox())!;

  // Tap: the preview jumps to the tapped spot.
  const a = await toScreen(24.5, -7.5);
  expect(inside(a, barBox), 'the spot is not under the placement bar').toBe(false);
  expect(inside(a, zone), 'the spot is not on the joystick').toBe(false);
  await touch('touchStart', a.x, a.y);
  await touch('touchEnd');
  await expect.poll(placing).toMatchObject({ gx: 24, gz: -8, anchored: true, valid: true });
  // The hint has done its job.
  await expect(bar).not.toContainText('Drag on the screen');

  // The joystick is still there and walks the farmer; the building stays where it was put.
  await expect(page.locator('.joystick-zone')).toHaveCount(1);
  const walkedFrom = await farmer();
  const stick = (await page.locator('.joystick').boundingBox())!;
  const knob = { x: stick.x + stick.width / 2, y: stick.y + stick.height / 2 };
  await page.mouse.move(knob.x, knob.y);
  await page.mouse.down();
  await page.mouse.move(knob.x + 4, knob.y + 40, { steps: 6 });
  await page.waitForTimeout(700);
  await page.mouse.up();
  await expect.poll(async () => {
    const now = await farmer();
    return Math.hypot(now.x - walkedFrom.x, now.z - walkedFrom.z);
  }).toBeGreaterThan(0.4);
  expect(await placing()).toMatchObject({ gx: 24, gz: -8, anchored: true });

  // Drag with one finger somewhere else on the screen (not on the building): the building
  // follows the finger's movement, and the camera stays put.
  const before = await yaw();
  const from = await toScreen(24.5, -7.5);
  const to = await toScreen(26.5, -9.5);
  const size = page.viewportSize()!;
  // On the view itself (not on the joystick, which walks the farmer, nor on a card or the bar),
  // as far from the building as possible.
  const candidates = [
    { x: size.width * 0.62, y: size.height * 0.3 },
    { x: size.width * 0.75, y: size.height * 0.45 },
    { x: size.width * 0.5, y: size.height * 0.22 },
    { x: size.width * 0.55, y: size.height * 0.5 },
  ];
  const onView = await page.evaluate((ps) => ps.map((p) => document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS'), candidates);
  const start = candidates
    .filter((_, i) => onView[i])
    .sort((p, q) => Math.hypot(q.x - from.x, q.y - from.y) - Math.hypot(p.x - from.x, p.y - from.y))[0]!;
  expect(inside(start, zone), 'the finger starts off the joystick').toBe(false);
  expect(Math.hypot(start.x - from.x, start.y - from.y), 'the finger starts away from the building').toBeGreaterThan(100);
  await touch('touchStart', start.x, start.y);
  for (let i = 1; i <= 10; i++) await touch('touchMove', start.x + ((to.x - from.x) * i) / 10, start.y + ((to.y - from.y) * i) / 10);
  await touch('touchEnd');
  await expect.poll(placing).toMatchObject({ gx: 26, gz: -10, valid: true });
  expect(Math.abs((await yaw()) - before)).toBeLessThan(1e-6);

  // Two fingers moving together turn the camera; the building stays.
  const pair = (dx: number): Array<{ x: number; y: number }> => [
    { x: size.width * 0.55 + dx, y: size.height * 0.3 },
    { x: size.width * 0.7 + dx, y: size.height * 0.3 },
  ];
  await twoFingers('touchStart', pair(0));
  for (let i = 1; i <= 8; i++) await twoFingers('touchMove', pair(-i * 20));
  await twoFingers('touchEnd');
  await expect.poll(async () => Math.abs((await yaw()) - before)).toBeGreaterThan(0.2);
  expect(await placing()).toMatchObject({ gx: 26, gz: -10 });

  await bar.getByRole('button', { name: 'Place' }).tap();
  await expect(page.locator('.toast').filter({ hasText: 'Bamboo torch placed.' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'structures.0.gx')).toBe(26);
  expect(await readSavedJson(page, 'structures.0.gz')).toBe(-10);
  await cdp.detach();
  expect(errors).toEqual([]);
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
