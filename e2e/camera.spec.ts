import { expect, test, type Page } from '@playwright/test';
import { continueFromPreparedSave, enableDiagnostics, watchErrors } from './helpers';

interface CameraInfo {
  yaw: number;
  pitch: number;
  zoom: number;
  /** Vertical part of the view direction: below 0 looking down, above 0 looking up. */
  lookY: number;
  y: number;
}

async function camera(page: Page): Promise<CameraInfo> {
  return page.evaluate(() => (window as unknown as { __kebunDebug: { camera(): CameraInfo } }).__kebunDebug.camera());
}

/** Open ground east of the farm, facing north. */
const OPEN = { x: 18, z: 8, facing: Math.PI };

test.describe('desktop: camera', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse');

  test('dragging the mouse up tilts the view up to the sky; dragging down looks down again', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, OPEN);
    const start = await camera(page);
    expect(start.lookY).toBeLessThan(-0.3);
    await page.mouse.move(640, 500);
    await page.mouse.down();
    await page.mouse.move(640, 60, { steps: 20 });
    await page.mouse.up();
    await expect.poll(async () => (await camera(page)).lookY).toBeGreaterThan(0.3);
    const up = await camera(page);
    expect(up.pitch).toBeLessThan(0);
    expect(up.y).toBeGreaterThan(0.4);
    // The farmer is still on screen while looking up.
    await page.mouse.move(640, 60);
    await page.mouse.down();
    await page.mouse.move(640, 560, { steps: 20 });
    await page.mouse.up();
    await expect.poll(async () => (await camera(page)).lookY).toBeLessThan(-0.3);
    expect(errors).toEqual([]);
  });
});

test.describe('phone: camera', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch');

  test('swiping up on the right side tilts the view up to the sky', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, OPEN);
    expect((await camera(page)).lookY).toBeLessThan(-0.3);
    const size = page.viewportSize()!;
    const cdp = await page.context().newCDPSession(page);
    // Above the toolbar, right of the joystick area, left of the action button.
    const x = Math.round(size.width * 0.6);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: Math.round(size.height * 0.7) }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(size.height * (0.7 - i * 0.05)) }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await expect.poll(async () => (await camera(page)).lookY).toBeGreaterThan(0.1);
    expect((await camera(page)).pitch).toBeLessThan(0);
    expect(errors).toEqual([]);
  });
});
