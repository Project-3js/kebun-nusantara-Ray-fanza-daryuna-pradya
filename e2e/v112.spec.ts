import { expect, test, type Locator, type Page } from '@playwright/test';
import { plotLayout, slotFor } from '../src/config/gameConfig';
import { getCrop } from '../src/config/crops';
import { SOW, sowHole } from '../src/crafting/minigames';
import { STAND, WORKSHOP_STATES, continueFromPreparedSave, enableDiagnostics, patchSaveAndContinue, readSavedJson, serveBuyer, sowSeeds, watchErrors } from './helpers';

/**
 * v1.12: doing it yourself. Planting is sowing a seed at a time; the stall's buyers are served
 * by hand; workshops make things by hand with a small task each (pounding, turning, grinding,
 * keeping the fire), done at once and with one extra for a great job; messages come one at a
 * time.
 */

type Debug = { now(): number; open(id: string): void; sowAt(ms: number): { filled: number; misses: number } | null };
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

const FIELD = slotFor('plot-0-0')!;
const FIELD_INDEX = plotLayout().findIndex((s) => s.id === 'plot-0-0');
const tilledField = (): Array<{ id: string; state: unknown }> => plotLayout().map((s) => ({ id: s.id, state: s.id === 'plot-0-0' ? { kind: 'tilled' } : { kind: 'wild' } }));

const empty = { capacity: 10, maxItems: 6, stacks: [] };
const KITCHEN_OWNED = [{ id: 'corn-mill', owned: true, level: 1, queue: [], storage: empty }, { id: 'sambal-kitchen', owned: true, level: 1, queue: [], storage: empty }, ...WORKSHOP_STATES];

async function press(isMobile: boolean, target: Locator): Promise<void> {
  if (isMobile) await target.tap();
  else await target.click();
}

/** Opens a workshop and starts making a recipe by hand. */
async function makeByHand(page: Page, isMobile: boolean, building: string, title: string, recipe: string): Promise<Locator> {
  await page.evaluate((id) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.open(id), building);
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  await expect(dialog).toBeVisible();
  await press(isMobile, dialog.getByRole('button', { name: `Make ${recipe} by hand` }));
  return dialog;
}

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard and mouse');

  test('sowing: each seed dropped over its hole gives the crop a head start; walking off stops it, nothing used', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 3 }], data: { plots: tilledField() } });
    const prompt = page.locator('.action-touch');
    await expect(prompt).toContainText('Plant corn');

    // Walking off in the middle stops the sowing; no seed is used.
    await page.keyboard.press('KeyE');
    const bar = page.getByRole('status', { name: 'Sowing' });
    await expect(bar).toContainText('Press E when the seed is over the glowing hole.');
    await expect(bar).toContainText('Seed 1 of 3');
    await expect(prompt).toContainText('Sow seed 1 of 3');
    // The plot's card makes way for the row while sowing.
    await expect(page.locator('.plot-card')).toHaveCount(0);
    await page.keyboard.down('KeyS');
    await expect(bar).toBeHidden();
    await page.keyboard.up('KeyS');
    await expect(page.locator('.toast').filter({ hasText: 'You stopped sowing. Nothing was used.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Seeds: Corn' })).toContainText('3');

    // Back on the plot: three seeds, each pressed while over its hole (timed exactly through
    // the game's own sowing, as a steady thumb would).
    // Back on the plot (the farm saved and continued with the farmer put back).
    await patchSaveAndContinue(page, { x: FIELD.x, z: FIELD.z, facing: 0 });
    await expect(prompt).toContainText('Plant corn');
    await page.keyboard.press('KeyE');
    await expect(bar).toBeVisible();
    const before = await debug(page, (d) => d.now());
    for (let seed = 0; seed < SOW.seeds; seed += 1) {
      const at = (sowHole(seed) * SOW.periodMs) / 2 + seed * SOW.periodMs;
      const results = await page.evaluate((ms) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.sowAt(ms), at);
      if (seed < SOW.seeds - 1) expect(results).toEqual({ filled: seed + 1, misses: 0 });
    }
    await expect(bar).toBeHidden();
    await expect(page.locator('.toast').filter({ hasText: 'Every seed in its hole! It gets a head start.' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, `plots.${FIELD_INDEX}.state.kind`)).toBe('planted');
    const plantedAt = (await readSavedJson(page, `plots.${FIELD_INDEX}.state.plantedAt`)) as number;
    const growMs = getCrop('corn')!.growthDurationSec * 1000;
    // Planted as if 12% of its growing time ago.
    expect(before - plantedAt).toBeGreaterThan(growMs * 0.12 - 2_000);
    expect(before - plantedAt).toBeLessThan(growMs * 0.12 + 2_000);
    await expect(page.getByRole('button', { name: 'Seeds: Corn' })).toContainText('2');
    expect(errors).toEqual([]);
  });

  test('mill: pound rice in the lesung with E, made at once into the backpack, and counted as made', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...STAND.mill, items: [{ itemId: 'rice', quantity: 10 }] });
    const dialog = await makeByHand(page, false, 'corn-mill', 'Mill', 'Milled rice');
    await expect(dialog).toContainText('Pound it in the lesung');
    await expect(dialog).toContainText('Click, or press E or Space, when the pestle is at the top.');
    await expect(dialog.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuenow', '0');
    // Pressing E every so often: some land at the top and pound, others miss, until it's done.
    const verdict = dialog.locator('.craft__verdict');
    for (let i = 0; i < 60 && !(await verdict.isVisible()); i += 1) {
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(260);
    }
    await expect(verdict).toBeVisible();
    const made = (await dialog.locator('.craft__made').textContent())!;
    expect(made).toMatch(/^\+[34] Milled rice$/);
    const n = Number(/\+(\d)/.exec(made)![1]);
    await expect(page.locator('.toast').filter({ hasText: `made ${n} milled rice` })).toBeVisible();
    // Nothing waits in the mill: it went straight into the backpack, and the ingredients are spent.
    await expect.poll(() => readSavedJson(page, 'backpack.stacks')).toEqual(expect.arrayContaining([{ itemId: 'rice', quantity: 5 }, { itemId: 'rice-grain', quantity: n }]));
    await expect(dialog.getByRole('button', { name: 'Make another' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toContainText('Queue 0 of 2');
    expect(await readSavedJson(page, 'stats.produced')).toBe(1);
    expect(errors).toEqual([]);
  });

  test('mill: turn the millstone with the mouse, steadily', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...STAND.mill, items: [{ itemId: 'corn', quantity: 3 }] });
    const dialog = await makeByHand(page, false, 'corn-mill', 'Mill', 'Corn flour');
    await expect(dialog).toContainText('Turn the millstone');
    const verdict = dialog.locator('.craft__verdict');
    // Round and round at a steady 0.6 turns a second, the pointer's moves timed in the page (an
    // emulated browser drawing the farm in software delivers Playwright's mouse moves too slowly
    // for a steady pace; a real mouse or finger goes through the same handler).
    await page.evaluate(async () => {
      const svg = document.querySelector('.craft__stage--turn svg')!;
      const box = svg.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height * (105 / 200);
      const r = box.height * 0.3;
      const t0 = performance.now();
      while (!document.querySelector('.craft__verdict') && performance.now() - t0 < 30_000) {
        const a = 2 * Math.PI * 0.6 * ((performance.now() - t0) / 1000);
        svg.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: cx + r * Math.cos(a), clientY: cy + r * Math.sin(a), buttons: 1, pointerType: 'mouse' }));
        await new Promise((done) => setTimeout(done, 50));
      }
    });
    await expect(verdict).toBeVisible();
    await expect(verdict).not.toHaveText('A bit rough, but it’s made.');
    await expect(dialog.locator('.craft__made')).toHaveText(/^\+[12] Corn flour$/);
    // Out of corn: no other batch by hand.
    await expect(dialog.getByRole('button', { name: 'Make another' })).toBeDisabled();
    await expect(dialog).toContainText('Not enough ingredients.');
    expect(errors).toEqual([]);
  });

  test('sambal kitchen: grind on the cobek with ← and →, in an easy rhythm, for one extra; racing it splashes', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...STAND.mill, items: [{ itemId: 'chili', quantity: 4 }, { itemId: 'tomato', quantity: 4 }], data: { buildings: KITCHEN_OWNED } });
    const dialog = await makeByHand(page, false, 'sambal-kitchen', 'Sambal kitchen', 'Tomato sambal');
    await expect(dialog).toContainText('Grind it on the cobek');
    for (let i = 0; i <= 8; i += 1) {
      await page.keyboard.press(i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight');
      await page.waitForTimeout(380);
    }
    await expect(dialog.locator('.craft__verdict')).toHaveText('Perfect! One extra.');
    await expect(dialog.locator('.craft__made')).toHaveText('+2 Tomato sambal');
    await expect.poll(() => readSavedJson(page, 'backpack.stacks')).toEqual(expect.arrayContaining([{ itemId: 'sambal', quantity: 2 }]));

    // The same again, as fast as the keys go: the chili splashes, a rough job, one sambal.
    await dialog.getByRole('button', { name: 'Make another' }).click();
    await page.evaluate(() => {
      for (let i = 0; i <= 8; i += 1) window.dispatchEvent(new KeyboardEvent('keydown', { key: i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight' }));
    });
    await expect(dialog.locator('.craft__verdict')).toHaveText('A bit rough, but it’s made.');
    await expect(dialog.locator('.craft__made')).toHaveText('+1 Tomato sambal');
    await expect.poll(() => readSavedJson(page, 'backpack.stacks')).toEqual(expect.arrayContaining([{ itemId: 'sambal', quantity: 3 }]));
    expect(errors).toEqual([]);
  });

  test('sambal kitchen: keep the fire right by holding E, letting go when it gets hot', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...STAND.mill, items: [{ itemId: 'tomato', quantity: 3 }], data: { buildings: KITCHEN_OWNED } });
    const dialog = await makeByHand(page, false, 'sambal-kitchen', 'Sambal kitchen', 'Tomato sauce');
    await expect(dialog).toContainText('Keep the fire right');
    const pan = dialog.getByRole('img', { name: /^Heat \d+%$/ });
    const verdict = dialog.locator('.craft__verdict');
    let held = false;
    for (let i = 0; i < 400 && !(await verdict.isVisible()); i += 1) {
      const label = await pan.getAttribute('aria-label', { timeout: 1_000 }).catch(() => null);
      const heat = Number(/(\d+)%/.exec(label ?? '')?.[1] ?? 100);
      const want = heat < 58;
      if (want !== held) {
        if (want) await page.keyboard.down('KeyE');
        else await page.keyboard.up('KeyE');
        held = want;
      }
      await page.waitForTimeout(60);
    }
    if (held) await page.keyboard.up('KeyE');
    await expect(verdict).toBeVisible();
    await expect(dialog.locator('.craft__made')).toHaveText(/^\+[12] Tomato sauce$/);
    expect(errors).toEqual([]);
  });

  test('messages come one at a time in one place, with how many wait', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...STAND.market, items: [{ itemId: 'corn', quantity: 2 }, { itemId: 'chili', quantity: 2 }, { itemId: 'tomato', quantity: 2 }] });
    await page.keyboard.press('KeyE');
    const dialog = page.getByRole('dialog', { name: 'Market stall' });
    await dialog.getByRole('tab', { name: 'Tengkulak' }).click();
    // Three sales at once (clicked in the page in one go, so none has gone before the next).
    await page.evaluate(() => {
      for (const name of ['Corn', 'Chili', 'Tomato']) document.querySelector<HTMLButtonElement>(`[aria-label="Sell 1 ${name}"]`)!.click();
    });
    const toast = page.locator('.toast');
    await expect(toast).toHaveCount(1);
    await expect(toast).toContainText('The tengkulak took 1 corn');
    await expect(toast).toContainText('+2');
    // Each waits its turn.
    await expect(toast).toContainText('The tengkulak took 1 chili', { timeout: 5_000 });
    await expect(toast).toHaveCount(1);
    await expect(toast).toContainText('The tengkulak took 1 tomato', { timeout: 5_000 });
    await expect(toast).not.toContainText('+');
    // A tap sends one away at once (with the stall closed: a panel lets taps through to it only).
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await toast.click();
    await expect(toast).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch');

  test('sow by tapping, serve a buyer by tapping the crates, pound by tapping the lesung', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 3 }, { itemId: 'rice', quantity: 10 }, { itemId: 'corn', quantity: 4 }], data: { plots: tilledField() } });
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Plant corn');
    await action.tap();
    await expect(page.getByRole('status', { name: 'Sowing' })).toContainText('Tap when the seed is over the glowing hole.');
    await expect(action).toHaveAttribute('aria-label', 'Sow seed 1 of 3');
    await sowSeeds(page);
    await expect.poll(() => readSavedJson(page, `plots.${FIELD_INDEX}.state.kind`)).toBe('planted');

    // The stall, served by taps.
    await debug(page, (d) => d.open('market'));
    const stall = page.getByRole('dialog', { name: 'Market stall' });
    await expect(stall).toBeVisible();
    const sold = await serveBuyer(page);
    expect(['Corn', 'Unhulled rice']).toContain(sold.name);
    await expect(page.locator('.toast').filter({ hasText: /bought \d+/ })).toBeVisible();
    await stall.getByRole('button', { name: 'Close' }).tap();

    // The lesung, pounded by taps (a buyer takes 5 rice at most: 5 are left for it).
    const mill = await makeByHand(page, true, 'corn-mill', 'Mill', 'Milled rice');
    await expect(mill).toContainText('Tap when the pestle is at the top.');
    const stage = mill.getByRole('button', { name: 'Pound' });
    const verdict = mill.locator('.craft__verdict');
    for (let i = 0; i < 60 && !(await verdict.isVisible()); i += 1) {
      await stage.tap().catch(() => undefined);
      await page.waitForTimeout(240);
    }
    await expect(verdict).toBeVisible();
    expect(errors).toEqual([]);
  });
});
