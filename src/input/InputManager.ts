/**
 * Unified input. Keyboard, mouse, touch and the on-screen controls all feed one
 * device-independent InputFrame. Gameplay reads frames and never touches DOM events.
 */

import { swallowGhostClick } from './ghostClick';

export type InputDevice = 'desktop' | 'touch';

export interface InputFrame {
  /** Desired movement relative to the camera: x = right, y = forward. Length ≤ 1. */
  move: { x: number; y: number };
  run: boolean;
  look: { x: number; y: number };
  zoom: number;
  interact: boolean;
  /** When the interact press happened (the event's time stamp), for timed tasks (v1.12). */
  interactAt: number | null;
  /** The interact control is being held down (E key, the action button or the prompt). */
  interactHeld: boolean;
  /** A short tap or click on the game view, in normalized device coordinates. */
  tap: { x: number; y: number } | null;
  /** Where a grabbed object (the building preview) was dragged to this frame, in normalized device coordinates. */
  drag: { x: number; y: number } | null;
  toolSlot: number | null;
  togglePause: boolean;
  toggleBackpack: boolean;
  toggleJournal: boolean;
  rotate: boolean;
}

interface PointerTrack {
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  moved: boolean;
  type: string;
}

const TAP_MAX_MOVE = 8;
const TAP_MAX_MS = 350;
const TOUCH_LOOK_SCALE = 1.35;

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly pointers = new Map<number, PointerTrack>();
  private look = { x: 0, y: 0 };
  private zoom = 0;
  private interact = false;
  private interactAt: number | null = null;
  private tap: { x: number; y: number } | null = null;
  private drag: { x: number; y: number } | null = null;
  /** The pointer that grabbed an object; its movement drags the object instead of turning the camera. */
  private dragPointer: number | null = null;
  private toolSlot: number | null = null;
  private togglePause = false;
  private toggleBackpack = false;
  private toggleJournal = false;
  private rotate = false;
  private stick = { x: 0, y: 0 };
  /** On-screen controls currently held down for interacting (action button, prompt). */
  private readonly heldControls = new Set<string>();
  private pinchDistance: number | null = null;
  private readonly cleanup: Array<() => void> = [];
  device: InputDevice;
  onDeviceChange: ((device: InputDevice) => void) | null = null;
  /** Gameplay input is ignored while menus are open. */
  enabled = false;
  /**
   * Asked when a single finger or the left mouse button goes down on the game view: true
   * grabs it for the building preview, so the drag moves the preview instead of the camera.
   */
  grab: ((ndc: { x: number; y: number }, pointerType: string) => boolean) | null = null;
  /** Where the two fingers' midpoint was, for turning the camera with two fingers. */
  private pairMid: { x: number; y: number } | null = null;
  /** A finger left over from a two-finger gesture: ignored until lifted (no surprise drag or turn). */
  private readonly spent = new Set<number>();

  private readonly element: HTMLElement;

  constructor(element: HTMLElement) {
    this.element = element;
    this.device = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'desktop';
    this.listen(window, 'keydown', (e) => this.onKeyDown(e as KeyboardEvent));
    this.listen(window, 'keyup', (e) => this.keys.delete((e as KeyboardEvent).code));
    this.listen(window, 'blur', () => this.reset());
    this.listen(element, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent));
    this.listen(element, 'pointermove', (e) => this.onPointerMove(e as PointerEvent));
    this.listen(element, 'pointerup', (e) => this.onPointerUp(e as PointerEvent));
    this.listen(element, 'pointercancel', (e) => this.onPointerUp(e as PointerEvent, true));
    this.listen(element, 'wheel', (e) => this.onWheel(e as WheelEvent), { passive: false });
    this.listen(element, 'contextmenu', (e) => e.preventDefault());
  }

  private listen(target: EventTarget, type: string, fn: (e: Event) => void, options?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, options);
    this.cleanup.push(() => target.removeEventListener(type, fn, options));
  }

  private setDevice(device: InputDevice): void {
    if (device === this.device) return;
    this.device = device;
    this.onDeviceChange?.(device);
  }

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('desktop');
    if (e.code === 'Escape') {
      this.togglePause = true;
      return;
    }
    if (!this.enabled) return;
    if (e.repeat && (e.code === 'KeyE' || e.code === 'KeyB' || e.code === 'KeyI' || e.code === 'KeyJ')) return;
    this.keys.add(e.code);
    if (e.code === 'KeyE') {
      this.interact = true;
      this.interactAt = e.timeStamp;
      e.preventDefault();
    }
    if (e.code === 'KeyB' || e.code === 'KeyI') this.toggleBackpack = true;
    if (e.code === 'KeyJ') this.toggleJournal = true;
    if (e.code === 'KeyR') this.rotate = true;
    const digit = /^Digit([1-7])$/.exec(e.code);
    if (digit) this.toolSlot = Number(digit[1]);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }

  private ndc(e: PointerEvent): { x: number; y: number } {
    const rect = this.element.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * 2 - 1, y: -((e.clientY - rect.top) / rect.height) * 2 + 1 };
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.pointerType === 'touch') this.setDevice('touch');
    this.element.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, startTime: performance.now(), moved: false, type: e.pointerType });
    if (this.pointers.size === 2) {
      this.pinchDistance = this.currentPinchDistance();
      this.pairMid = this.currentMidpoint();
      // A second finger means pinch-zoom or a two-finger turn: let go of whatever was grabbed.
      this.dragPointer = null;
    }
    const primary = e.pointerType !== 'mouse' || e.button === 0;
    if (this.enabled && primary && this.pointers.size === 1 && this.grab?.(this.ndc(e), e.pointerType)) this.dragPointer = e.pointerId;
  }

  private onPointerMove(e: PointerEvent): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') this.setDevice('desktop');
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(p.x - p.startX, p.y - p.startY) > TAP_MAX_MOVE) p.moved = true;
    if (!this.enabled) return;
    if (this.pointers.size >= 2) {
      // Spreading or pinching zooms; moving both fingers together turns the camera.
      const d = this.currentPinchDistance();
      if (this.pinchDistance !== null && d !== null) this.zoom -= (d - this.pinchDistance) * 2.2;
      this.pinchDistance = d;
      const mid = this.currentMidpoint();
      if (this.pairMid && mid) {
        this.look.x += (mid.x - this.pairMid.x) * TOUCH_LOOK_SCALE;
        this.look.y += (mid.y - this.pairMid.y) * TOUCH_LOOK_SCALE;
      }
      this.pairMid = mid;
      return;
    }
    if (this.spent.has(e.pointerId)) return;
    if (e.pointerId === this.dragPointer) {
      if (p.moved) this.drag = this.ndc(e);
      return;
    }
    if (p.moved) {
      const scale = p.type === 'touch' ? TOUCH_LOOK_SCALE : 1;
      this.look.x += dx * scale;
      this.look.y += dy * scale;
    }
  }

  private onPointerUp(e: PointerEvent, cancelled = false): void {
    const p = this.pointers.get(e.pointerId);
    const wasPair = this.pointers.size >= 2;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) {
      this.pinchDistance = null;
      this.pairMid = null;
    }
    // The finger still down after a two-finger gesture does nothing until it is lifted too.
    if (wasPair) for (const id of this.pointers.keys()) this.spent.add(id);
    const wasSpent = this.spent.delete(e.pointerId);
    if (e.pointerId === this.dragPointer) this.dragPointer = null;
    if (!p || cancelled || !this.enabled || wasSpent || wasPair) return;
    const isTap = !p.moved && performance.now() - p.startTime < TAP_MAX_MS && (p.type !== 'mouse' || e.button === 0);
    if (isTap && this.pointers.size === 0) {
      this.tap = this.ndc(e);
      // A tap can open a panel over the spot (a building in reach); its click must not land there.
      swallowGhostClick(e.pointerId, window, true);
    }
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    if (!this.enabled) return;
    this.zoom += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
  }

  private currentPinchDistance(): number | null {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
  }

  private currentMidpoint(): { x: number; y: number } | null {
    const [a, b] = [...this.pointers.values()];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
  }

  /** Called by the on-screen joystick. Values are clamped to the unit circle. */
  setStick(x: number, y: number): void {
    const len = Math.hypot(x, y);
    this.stick = len > 1 ? { x: x / len, y: y / len } : { x, y };
    if (len > 0) this.setDevice('touch');
  }

  pressInteract(): void {
    if (!this.enabled) return;
    this.interact = true;
    this.interactAt = performance.now();
  }

  /** On-screen controls report press and release for hold actions such as chopping. */
  setInteractHeld(control: string, held: boolean): void {
    if (held) this.heldControls.add(control);
    else this.heldControls.delete(control);
  }

  reset(): void {
    this.keys.clear();
    this.pointers.clear();
    this.spent.clear();
    this.pinchDistance = null;
    this.pairMid = null;
    this.stick = { x: 0, y: 0 };
    this.heldControls.clear();
    this.look = { x: 0, y: 0 };
    this.zoom = 0;
    this.interact = false;
    this.interactAt = null;
    this.tap = null;
    this.drag = null;
    this.dragPointer = null;
  }

  /** Returns everything that happened since the last call and clears one-shot input. */
  consume(): InputFrame {
    let mx = 0;
    let my = 0;
    if (this.enabled) {
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      if (len === 0) {
        mx = this.stick.x;
        my = this.stick.y;
      }
    }
    const stickRun = Math.hypot(this.stick.x, this.stick.y) > 0.92;
    const frame: InputFrame = {
      move: { x: mx, y: my },
      run: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || stickRun,
      look: this.look,
      zoom: this.zoom,
      interact: this.interact,
      interactAt: this.interactAt,
      interactHeld: this.enabled && (this.keys.has('KeyE') || this.heldControls.size > 0),
      tap: this.tap,
      drag: this.drag,
      toolSlot: this.toolSlot,
      togglePause: this.togglePause,
      toggleBackpack: this.toggleBackpack,
      toggleJournal: this.toggleJournal,
      rotate: this.rotate,
    };
    this.look = { x: 0, y: 0 };
    this.zoom = 0;
    this.interact = false;
    this.interactAt = null;
    this.tap = null;
    this.drag = null;
    this.toolSlot = null;
    this.togglePause = false;
    this.toggleBackpack = false;
    this.toggleJournal = false;
    this.rotate = false;
    return frame;
  }

  dispose(): void {
    for (const fn of this.cleanup) fn();
    this.cleanup.length = 0;
  }
}
