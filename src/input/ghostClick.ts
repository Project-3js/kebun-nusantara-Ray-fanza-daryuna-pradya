/**
 * Some controls act the moment they are pressed (pointerdown) and change what is under the
 * finger: the action button opens the market, a tap beside a dialog closes it. When the finger
 * lifts, the browser still sends a click to whatever is there by then, so on a phone a tap on
 * the action button at the market could land on the market's own "Sell all" button and sell a
 * whole stack (v1.6.1). After such a press, this swallows that one click: the first click that
 * comes within a moment of this pointer being lifted, unless a new press has begun. A tap on
 * the game view is acted on when the finger lifts, so that one is armed already lifted.
 * Clicks from the keyboard (Enter or Space, `detail` 0) are never swallowed.
 */

/** How long after the finger lifts its click can still arrive. */
export const GHOST_CLICK_MS = 600;
/** Give up waiting for the lift after this long (a pointer that never reported it). */
const LIFT_TIMEOUT_MS = 30_000;
/** Seen first, on the way down to the page (an options object: some runtimes mishandle a bare `true` on removal). */
const CAPTURE: AddEventListenerOptions = { capture: true };

type PointerLike = Event & { pointerId?: number };

export function swallowGhostClick(pointerId: number, target: EventTarget = window, alreadyLifted = false): void {
  let lifted = alreadyLifted;
  let timer: ReturnType<typeof setTimeout> = setTimeout(done, alreadyLifted ? GHOST_CLICK_MS : LIFT_TIMEOUT_MS);

  function done(): void {
    clearTimeout(timer);
    target.removeEventListener('pointerup', onUp, CAPTURE);
    target.removeEventListener('pointercancel', onCancel, CAPTURE);
    target.removeEventListener('pointerdown', onDown, CAPTURE);
    target.removeEventListener('click', onClick, CAPTURE);
  }
  function onUp(e: Event): void {
    if ((e as PointerLike).pointerId !== pointerId || lifted) return;
    lifted = true;
    clearTimeout(timer);
    timer = setTimeout(done, GHOST_CLICK_MS);
  }
  function onCancel(e: Event): void {
    // A cancelled press (a scroll, the system took it) sends no click.
    if ((e as PointerLike).pointerId === pointerId) done();
  }
  function onDown(e: Event): void {
    // A new press: its click is meant.
    if (lifted || (e as PointerLike).pointerId !== pointerId) done();
  }
  function onClick(e: Event): void {
    if ((e as Event & { detail?: number }).detail === 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    done();
  }

  target.addEventListener('pointerup', onUp, CAPTURE);
  target.addEventListener('pointercancel', onCancel, CAPTURE);
  target.addEventListener('pointerdown', onDown, CAPTURE);
  target.addEventListener('click', onClick, CAPTURE);
}
