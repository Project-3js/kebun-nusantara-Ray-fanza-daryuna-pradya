import { expect, test, type Locator, type Page } from '@playwright/test';
import { plotLayout } from '../src/config/gameConfig';
import { DAY_MS } from '../src/config/environment';
import { weatherAt } from '../src/environment/environment';
import { STAND, advanceGameTime, calmWeather, continueFromPreparedSave, enableDiagnostics, readSavedJson, startNewGame, watchErrors } from './helpers';

/**
 * v1.8: a player who skips the tutorial still finds the way. Places carry their names and
 * explain themselves the first time; trees and villagers too; the game suggests what to do
 * next; the Guide (?) lists every place and everything to do. The morning card says how to
 * get up. Crops grow faster, more so with water and compost.
 */

type Hint = { id: string; kind: 'first' | 'suggest'; text: string; placeId: string | null } | null;
type Debug = {
  labels(): string[];
  hint(): Hint;
  idle(): void;
  wakeCard(lines?: string[]): void;
  camera(): { yaw: number };
  advanceTime(ms: number): number;
  startWeather(): { rain: boolean; at: number } | null;
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

async function press(isMobile: boolean, target: Locator): Promise<void> {
  if (isMobile) await target.tap();
  else await target.click();
}

/** The settings record, straight out of IndexedDB (settings are kept apart from the save). */
function readSettings(page: Page): Promise<{ placeLabels: boolean; hints: boolean; hintsSeen: string[] }> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('kebun-nusantara');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('settings').objectStore('settings').get('settings');
          get.onsuccess = () => {
            resolve(get.result.value);
            open.result.close();
          };
          get.onerror = () => reject(get.error);
        };
      }),
  );
}

const tip = (page: Page): Locator => page.getByRole('complementary', { name: 'Tip' });

/** Moves the farm clock on to 10:00, so no suggestion to go to bed comes first (a new farm starts at the device's time). */
async function toMorning(page: Page): Promise<void> {
  const now = await debug(page, (d) => d.advanceTime(0));
  const hour = DAY_MS / 24;
  await advanceGameTime(page, (10 * hour - (now % DAY_MS) + DAY_MS) % DAY_MS || DAY_MS);
}

test('a place explains itself the first time only, and Show lights its name', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.barn });
  await expect(tip(page)).toContainText('Barn: Store your harvest here so your backpack never fills up.');
  // Remembered with the settings on this device (not in the save: its schema is unchanged).
  await expect.poll(async () => (await readSettings(page)).hintsSeen).toContain('place:barn');
  expect(await readSavedJson(page, 'hintsSeen')).toBeUndefined();

  // Show: the barn's name is lit up on the screen.
  await press(isMobile, tip(page).getByRole('button', { name: 'Show it' }));
  await expect(tip(page)).toHaveCount(0);
  await expect(page.locator('.place-label.is-highlight')).toContainText('Barn');

  // Back after a reload: the barn doesn't explain itself again. A first word comes before any
  // suggestion, so a suggestion showing (forced at once) means the barn had nothing to say.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
  await debug(page, (d) => d.idle());
  await expect.poll(async () => (await debug(page, (d) => d.hint()))?.kind, { timeout: 20_000 }).toBe('suggest');
  expect(errors).toEqual([]);
});

/** Names shown on the screen that overlap a card or button of the HUD (v1.9: none should). */
function labelsUnderHud(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const hud = [...document.querySelectorAll('.hud__left > *, .hud__right > *, .topbar > *, .hud__bottom > *, .joystick, .action-touch, .coach__card')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    return [...document.querySelectorAll<HTMLElement>('.place-label')]
      .filter((e) => e.style.display !== 'none')
      .filter((e) => {
        const a = e.getBoundingClientRect();
        return hud.some((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
      })
      .map((e) => e.dataset.place ?? '?');
  });
}

test('names over the places nearby, and a setting turns them off', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.board });
  // On a phone the plot card covers where the well's name would be, so it is left out (v1.9).
  await expect.poll(() => debug(page, (d) => d.labels())).toEqual(expect.arrayContaining(isMobile ? ['order-board'] : ['order-board', 'well']));
  await expect(page.locator('.place-label').filter({ hasText: isMobile ? 'Order Board' : 'Well' })).toBeVisible();
  // No name sits (even half) under the cards and buttons over the game.
  await expect.poll(() => labelsUnderHud(page)).toEqual([]);
  await page.waitForTimeout(1000);
  expect(await labelsUnderHud(page)).toEqual([]);

  await press(isMobile, page.getByRole('button', { name: 'Pause' }));
  await press(isMobile, page.getByRole('button', { name: 'Settings' }));
  const names = page.getByRole('checkbox', { name: 'Place names over the farm' });
  await expect(names).toBeChecked();
  await press(isMobile, names);
  await expect(names).not.toBeChecked();
  await expect.poll(async () => (await readSettings(page)).placeLabels).toBe(false);
  await page.keyboard.press('Escape');
  await press(isMobile, page.getByRole('button', { name: 'Resume' }));
  await expect.poll(() => debug(page, (d) => d.labels())).toEqual([]);
  expect(errors).toEqual([]);
});

test('skipping the tutorial: keep tips and the field shows the way; or skip everything', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await startNewGame(page);
  await toMorning(page);
  const card = page.getByLabel('Tutorial');
  await press(isMobile, card.getByRole('button', { name: 'Skip tutorial' }));
  await expect(card).toContainText('Tips can still show you around');
  // Changing one's mind goes back to the step.
  await press(isMobile, card.getByRole('button', { name: 'Back to the tutorial' }));
  await expect(card.getByRole('button', { name: 'Skip tutorial' })).toBeVisible();
  await press(isMobile, card.getByRole('button', { name: 'Skip tutorial' }));
  await press(isMobile, card.getByRole('button', { name: 'Skip, keep tips' }));
  await expect(card).toHaveCount(0);
  // v1.9: on a touch screen the controls are shown first, once (e2e/v19.spec.ts).
  if (isMobile) await press(isMobile, page.getByRole('button', { name: 'Got it, let’s play' }));

  // The farmer starts by the field: it says what it is and how to farm it.
  await expect(tip(page)).toContainText('Field: Your field plots: till, plant, water and harvest here.', { timeout: 15_000 });
  await expect(tip(page)).toContainText(isMobile ? 'the action button always does the right step' : 'Auto tool (1), E always does the right step');
  await press(isMobile, tip(page).getByRole('button', { name: 'Got it' }));
  // Then, with nothing done yet, a suggestion: start farming. (It comes about 8 s of play after
  // skipping; on a slow machine play time runs behind the clock, so the test doesn't wait for it.)
  await debug(page, (d) => d.idle());
  await expect.poll(async () => (await debug(page, (d) => d.hint()))?.id, { timeout: 20_000 }).toBe('start');
  // v1.10: a suggestion is the quest card's next step (it glows), not a tip of its own.
  const next = page.getByLabel('Current quest').locator('.tracker__next');
  await expect(next).toContainText('Start farming: till a plot in the field with the hoe');
  await expect(page.getByLabel('Current quest')).toHaveClass(/is-nudge/);
  await expect(tip(page)).toHaveCount(0);

  // Replay the tutorial and skip everything this time: tips go off (place names stay).
  await press(isMobile, page.getByRole('button', { name: 'Pause' }));
  await press(isMobile, page.getByRole('button', { name: 'Replay the tutorial' }));
  await press(isMobile, card.getByRole('button', { name: 'Skip tutorial' }));
  await press(isMobile, card.getByRole('button', { name: 'Skip everything' }));
  await expect(card).toHaveCount(0);
  await expect.poll(async () => (await readSettings(page)).hints).toBe(false);
  expect((await readSettings(page)).placeLabels).toBe(true);
  await debug(page, (d) => d.idle());
  await page.waitForTimeout(1500);
  await expect(tip(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the Guide lists every place with Show, and what there is to do', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.barn, data: { stats: { tilled: 1, planted: 1, watered: 1, fertilized: 0, harvested: 2, sold: 1, ordersDelivered: 0, produced: 0, foraged: 0, discovered: 0, questsClaimed: 0 } } });
  await press(isMobile, page.getByRole('button', { name: 'Guide' }));
  const guide = page.getByRole('dialog', { name: 'Guide' });
  await expect(guide).toBeVisible();
  for (const name of ['Farmhouse', 'Barn', 'Market Stall', 'Mill', 'Well', 'Sawah', 'Water pump', 'Warung Mbok Ijah', 'Field']) {
    await expect(guide.getByRole('button', { name: `Show ${name}`, exact: true })).toBeVisible();
  }
  await expect(guide).toContainText('Not built yet');

  await press(isMobile, guide.getByRole('tab', { name: 'What to do' }));
  await expect(guide.getByRole('listitem', { name: 'Grow crops (done)' })).toBeVisible();
  await expect(guide.getByRole('listitem', { name: 'Sell and buy (done)' })).toBeVisible();
  await expect(guide.getByRole('listitem', { name: 'Chop trees', exact: true })).toBeVisible();
  await expect(guide).toContainText(isMobile ? 'hold the action button by a tree' : 'hold E by a tree');

  await press(isMobile, guide.getByRole('tab', { name: 'Places' }));
  const yaw = (await debug(page, (d) => d.camera())).yaw;
  await press(isMobile, guide.getByRole('button', { name: 'Show Sawah', exact: true }));
  await expect(guide).toHaveCount(0);
  const lit = page.locator('.place-label.is-highlight');
  await expect(lit).toContainText('Sawah');
  await expect(lit).toContainText(/ m$/);
  await expect.poll(async () => Math.abs((await debug(page, (d) => d.camera())).yaw - yaw)).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});

test('meeting a tree for the first time says how to chop it', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { x: -20, z: -36.3, facing: 0, items: [] });
  await expect(tip(page)).toContainText('Trees give wood for building.');
  await expect(tip(page)).toContainText(isMobile ? 'Pick the axe and hold the action button to chop' : 'Pick the axe (6) and hold E to chop');
  await expect.poll(async () => (await readSettings(page)).hintsSeen).toContain('thing:tree');
  expect(errors).toEqual([]);
});

test('a farm on its own clock has its own weather from the first moment, not the device’s', async ({ page }) => {
  // Found on a CI runner: the title screen shows the device's time, and for up to half a second
  // after Continue the farm kept that weather. With rain on the device clock, a flock forced
  // onto a farm that had slept into a dry morning flew off at once "because of the rain".
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  // A time on the farm's clock, days from now, with the other weather than the device has now,
  // and keeping it for a few minutes either side.
  const now = Date.now();
  const deviceRain = weatherAt('tropical-lowland', now) === 'rain';
  let at = 0;
  for (let t = now + 2 * DAY_MS; t < now + 60 * DAY_MS && at === 0; t += 60_000) {
    let other = true;
    for (let m = -2; m <= 5 && other; m++) other = (weatherAt('tropical-lowland', t + m * 60_000) === 'rain') !== deviceRain;
    if (other) at = t;
  }
  expect(at).toBeGreaterThan(0);
  await continueFromPreparedSave(page, { ...STAND.barn, data: { clockOffsetMs: at - now, lastSeenAt: at } });
  const start = (await debug(page, (d) => d.startWeather()))!;
  // Worked out for the farm's time (not the device's, days away), with the farm's weather.
  expect(start.at).toBeGreaterThanOrEqual(at);
  expect(start.at).toBeLessThan(at + 5 * 60_000);
  expect(start.rain).toBe(!deviceRain);
  expect(errors).toEqual([]);
});

test('the morning card says how to start the day; E, Enter and Space get up', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keys (the tap is checked in sleep.spec.ts)');
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.barn });
  const wake = page.getByRole('button', { name: /Good morning/ });
  for (const key of ['KeyE', 'Enter', 'Space']) {
    await debug(page, (d) => d.wakeCard(['3 crops are ready to harvest.']));
    await expect(wake.locator('.wake__cue')).toHaveText(/Click or press Enter to start the day/);
    await expect(wake.locator('.wake__timer-fill')).toBeVisible();
    await page.keyboard.press(key);
    await expect(wake).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('care makes a crop grow faster, and its card says so', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the compact card on a phone leaves the extra lines out');
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  const slot = plotLayout().find((s) => s.id === 'plot-0-0')!;
  const now = Date.now();
  const plots = plotLayout().map((s) => ({ id: s.id, state: s.id === 'plot-0-0' ? { kind: 'planted', cropId: 'cassava', plantedAt: now - 30_000, wateredAt: now - 20_000, fertilized: true } : { kind: 'wild' } }));
  await continueFromPreparedSave(page, { x: slot.x, z: slot.z - 1.9, facing: 0, items: [], data: { plots } });
  await calmWeather(page);
  const card = page.getByLabel('Plot details');
  await expect(card).toContainText('Cassava');
  await expect(card).toContainText('Grows 50% faster with its care');
  expect(errors).toEqual([]);
});
