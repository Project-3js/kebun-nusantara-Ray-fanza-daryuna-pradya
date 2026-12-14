import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GHOST_CLICK_MS, swallowGhostClick } from '../../src/input/ghostClick';

/**
 * v1.6.1: the action button acts on the press, so the click the browser sends when the finger
 * lifts must not reach whatever opened under it (a phone tap at the market sold a whole stack).
 */

function pointer(type: string, pointerId: number): Event {
  return Object.assign(new Event(type, { cancelable: true }), { pointerId });
}
function click(detail = 1): Event {
  return Object.assign(new Event('click', { cancelable: true }), { detail });
}

describe('the click after a press that acted already', () => {
  let target: EventTarget;
  let pressed: number;
  beforeEach(() => {
    vi.useFakeTimers();
    target = new EventTarget();
    pressed = 0;
  });
  afterEach(() => vi.useRealTimers());
  const listen = (): void => target.addEventListener('click', () => pressed++);

  it('is swallowed when it comes as the finger lifts (the market’s "Sell all" is not pressed)', () => {
    swallowGhostClick(7, target);
    listen();
    target.dispatchEvent(pointer('pointerup', 7));
    const ghost = click();
    target.dispatchEvent(ghost);
    expect(ghost.defaultPrevented).toBe(true);
    expect(pressed).toBe(0);
    // Only that one: the next tap's click goes through.
    target.dispatchEvent(pointer('pointerdown', 8));
    target.dispatchEvent(pointer('pointerup', 8));
    target.dispatchEvent(click());
    expect(pressed).toBe(1);
  });

  it('a new press after the lift is meant: its click goes through', () => {
    swallowGhostClick(7, target);
    listen();
    target.dispatchEvent(pointer('pointerup', 7));
    target.dispatchEvent(pointer('pointerdown', 9));
    target.dispatchEvent(click());
    expect(pressed).toBe(1);
  });

  it('a mouse (the same pointer id) pressing again is a new press too', () => {
    swallowGhostClick(1, target);
    listen();
    target.dispatchEvent(pointer('pointerup', 1));
    target.dispatchEvent(pointer('pointerdown', 1));
    target.dispatchEvent(click());
    expect(pressed).toBe(1);
  });

  it('a held press (chopping) keeps waiting until it is lifted, then only for a moment', () => {
    swallowGhostClick(3, target);
    listen();
    vi.advanceTimersByTime(4000);
    target.dispatchEvent(pointer('pointerup', 3));
    vi.advanceTimersByTime(GHOST_CLICK_MS + 1);
    target.dispatchEvent(click());
    expect(pressed).toBe(1);
  });

  it('a cancelled press sends no click, so nothing is swallowed after it', () => {
    swallowGhostClick(4, target);
    listen();
    target.dispatchEvent(pointer('pointercancel', 4));
    target.dispatchEvent(click());
    expect(pressed).toBe(1);
  });

  it('keyboard clicks (Enter on a button) are never swallowed', () => {
    swallowGhostClick(5, target);
    listen();
    target.dispatchEvent(pointer('pointerup', 5));
    target.dispatchEvent(click(0));
    expect(pressed).toBe(1);
  });

  it('a tap on the game view is armed already lifted', () => {
    swallowGhostClick(6, target, true);
    listen();
    target.dispatchEvent(click());
    expect(pressed).toBe(0);
    target.dispatchEvent(click());
    expect(pressed).toBe(1);
  });
});
