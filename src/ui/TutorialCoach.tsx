import { useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { useT } from './useT';

/**
 * The guided tutorial (v1.3): a glowing ring around whatever the step is about, and a small
 * card next to it saying what it is for. Buttons on the screen are found by their
 * `data-tour` name; places in the farm are projected onto the screen by the game every frame,
 * and when one is off the screen an arrow on the edge shows which way to turn. Info steps
 * have a Next button; action steps move on by themselves when the player does the thing.
 */

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  round: boolean;
}

/** Space between the ring and a button, the ring and the card, and the card and the edges. */
const PAD = 7;
const GAP = 12;
const EDGE = 10;
/** The ring around a place in the farm. */
const WORLD_RING = 88;

type Side = 'above' | 'below' | 'left' | 'right';

/** How much two boxes overlap, in square pixels. */
function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Where the card goes next to a ring: the side where it covers neither the ring, nor the
 * middle of the view (where the farmer is), nor other controls, preferring above or below.
 */
function besideRing(ring: Box, cw: number, ch: number, w: number, h: number, avoid: readonly Rect[]): { x: number; y: number; side: Side } {
  const cx = ring.left + ring.width / 2;
  const cy = ring.top + ring.height / 2;
  const middle = { left: w * 0.36, top: h * 0.3, width: w * 0.28, height: h * 0.42 };
  const order: Side[] = cy < h / 2 ? ['below', 'above', 'left', 'right'] : ['above', 'below', 'left', 'right'];
  let best: { x: number; y: number; side: Side } | null = null;
  let bestScore = Infinity;
  order.forEach((side, i) => {
    const raw =
      side === 'below' ? { x: cx - cw / 2, y: ring.top + ring.height + GAP }
      : side === 'above' ? { x: cx - cw / 2, y: ring.top - GAP - ch }
      : side === 'left' ? { x: ring.left - GAP - cw, y: cy - ch / 2 }
      : { x: ring.left + ring.width + GAP, y: cy - ch / 2 };
    const x = clamp(raw.x, EDGE, w - cw - EDGE);
    const y = clamp(raw.y, EDGE, h - ch - EDGE);
    const card = { left: x, top: y, width: cw, height: ch };
    // Covering the ring is worst, then other controls, then the middle of the view; a small
    // nudge keeps the preferred order when nothing is in the way.
    const score = overlap(card, ring) * 20 + avoid.reduce((sum, o) => sum + overlap(card, o), 0) * 2 + overlap(card, middle) + i * 400;
    if (score < bestScore) {
      bestScore = score;
      best = { x, y, side };
    }
  });
  return best!;
}

/**
 * The part of the screen to swipe to turn the camera on a touch screen: right of the farmer,
 * clear of the joystick, the toolbar, the action button and the cards at the top.
 */
function lookArea(w: number, h: number): Box {
  return { left: w * 0.56, top: h * 0.46, width: w * 0.22, height: h * 0.25, round: false };
}

/** Controls the card should rather not cover: the bars at the top and bottom and the action button. */
const OBSTACLES = '.topbar__left, .topbar__actions, .toolbar, .action-touch, .prompt, .joystick';

type Rect = { left: number; top: number; width: number; height: number };

function obstacles(origin: DOMRect): Rect[] {
  return [...document.querySelectorAll<HTMLElement>(OBSTACLES)].map((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height };
  });
}

function hudBox(key: string, w: number, h: number): Box | null {
  if (key === 'look-area') return lookArea(w, h);
  const el = document.querySelector<HTMLElement>(`[data-tour="${key}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  if (Math.abs(r.width - r.height) < 14) {
    const d = Math.max(r.width, r.height) + PAD * 2;
    return { left: r.left + r.width / 2 - d / 2, top: r.top + r.height / 2 - d / 2, width: d, height: d, round: true };
  }
  return { left: r.left - PAD, top: r.top - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2, round: false };
}

/** Keeps v within [lo, hi]; lo wins when the room is too small. */
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function place(el: HTMLElement, x: number, y: number): void {
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

function show(el: HTMLElement | null, on: boolean): void {
  if (el) el.hidden = !on;
}

/** Seconds as m:ss. */
function clockTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function TutorialCoach(): ReactElement | null {
  const { store, commands } = useGame();
  const tutorial = useUi(store, (s) => s.tutorial);
  const busy = useUi(store, (s) => s.panel !== null || s.backpackOpen || s.placing !== null || s.sleeping !== 'none' || s.screen !== 'playing');
  const t = useT();
  /** v1.8: Skip asks first, whether to keep tips; remembered for the step it was asked on. */
  const [askingOn, setAskingOn] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const tail = useRef<HTMLSpanElement>(null);
  const target = tutorial?.target ?? null;
  const key = target?.kind === 'hud' ? target.key : null;
  const world = target?.kind === 'world';
  const centred = target === null && tutorial?.kind === 'info';
  const visible = tutorial !== null && !busy;

  // A layout effect, so the card is placed before the first paint of each step.
  useLayoutEffect(() => {
    if (!visible) return;
    let frame = 0;
    const tick = (): void => {
      frame = requestAnimationFrame(tick);
      const box = root.current?.getBoundingClientRect();
      const c = card.current;
      if (!box || !c) return;
      const w = box.width;
      const h = box.height;
      const cw = c.offsetWidth;
      const ch = c.offsetHeight;
      let ringBox: Box | null = null;
      let edgeAt: { x: number; y: number; angle: number } | null = null;

      if (key) {
        // Buttons are measured on the page; the overlay may not start at the page's corner.
        const b = hudBox(key, w, h);
        ringBox = b && key !== 'look-area' ? { ...b, left: b.left - box.left, top: b.top - box.top } : b;
      } else if (world) {
        const a = commands.tutorialAnchor();
        if (a?.onScreen) {
          ringBox = { left: a.x - box.left - WORLD_RING / 2, top: a.y - box.top - WORLD_RING / 2, width: WORLD_RING, height: WORLD_RING, round: true };
        } else if (a) {
          // Towards the place, on a frame inside the screen that keeps clear of the top bar
          // and of the toolbar at the bottom.
          const top = Math.min(96, h * 0.26);
          const bottom = h - Math.min(140, h * 0.36);
          const cx = w / 2;
          const cy = (top + bottom) / 2;
          const dx = a.x - box.left - cx;
          const dy = a.y - box.top - cy;
          const s = Math.min((cx - 56) / Math.max(Math.abs(dx), 1e-3), (bottom - top) / 2 / Math.max(Math.abs(dy), 1e-3));
          edgeAt = { x: cx + dx * s, y: cy + dy * s, angle: Math.atan2(dy, dx) };
        }
      }

      const r = ring.current;
      show(r, ringBox !== null);
      if (r && ringBox) {
        r.style.width = `${Math.round(ringBox.width)}px`;
        r.style.height = `${Math.round(ringBox.height)}px`;
        r.classList.toggle('is-round', ringBox.round);
        place(r, ringBox.left, ringBox.top);
      }
      const e = edge.current;
      show(e, edgeAt !== null);
      if (e && edgeAt) {
        place(e, edgeAt.x - 24, edgeAt.y - 24);
        e.style.setProperty('--angle', `${edgeAt.angle}rad`);
      }

      // The card: next to a button, docked top-left for places in the farm (so it never sits
      // on the farmer), or in the middle when the step is about nothing in particular.
      const tl = tail.current;
      if (key && ringBox) {
        const avoid = obstacles(box).filter((o) => overlap(o, ringBox!) === 0);
        const at = besideRing(ringBox, cw, ch, w, h, avoid);
        place(c, at.x, at.y);
        c.dataset.side = at.side;
        if (tl) {
          const across = at.side === 'above' || at.side === 'below';
          tl.style.left = across ? `${Math.round(clamp(ringBox.left + ringBox.width / 2 - at.x, 22, cw - 22))}px` : '';
          tl.style.top = across ? '' : `${Math.round(clamp(ringBox.top + ringBox.height / 2 - at.y, 22, ch - 22))}px`;
        }
      } else if (centred) {
        place(c, (w - cw) / 2, (h - ch) / 2);
        c.dataset.side = 'none';
      } else {
        const bar = document.querySelector('.topbar')?.getBoundingClientRect();
        place(c, EDGE + 4, (bar ? bar.bottom - box.top : 56) + 8);
        c.dataset.side = 'none';
      }
      c.dataset.ready = 'true';
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [visible, key, world, centred, tutorial?.id, commands]);

  if (!tutorial || busy) return null;
  const last = tutorial.step === tutorial.total;
  const next = tutorial.step === 1 ? t('Start') : last ? t('Finish') : t('Next');
  return (
    <div className="coach" ref={root}>
      <div className={`coach__ring${key === 'look-area' ? ' coach__ring--area' : ''}`} ref={ring} hidden aria-hidden="true">
        {key === 'look-area' && <span className="coach__swipe" />}
      </div>
      {/* Off the screen, an arrow shows which way the place is; tapping it turns the camera there. */}
      <button className="coach__edge" ref={edge} hidden aria-label={t('Show me')} title={t('Show me')} onClick={() => commands.showTutorialPlace()}>
        <svg className="coach__edge-arrow" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12h14M12 5l7 7-7 7" />
        </svg>
      </button>
      <section key={tutorial.id} className={`panel coach__card${tutorial.step === 1 ? ' coach__card--welcome' : ''}`} ref={card} aria-label={t('Tutorial')} aria-live="polite">
        <span className="coach__tail" ref={tail} aria-hidden="true" />
        <p className="coach__step">{t('Step {step} of {total}', { step: tutorial.step, total: tutorial.total })}</p>
        <h2 className="coach__title">{tutorial.title}</h2>
        <p className="coach__body">{tutorial.body}</p>
        {/* The harvest step (v1.7): how long the crop still needs, and a way past the wait. */}
        {tutorial.skip && (
          <p className="coach__wait">
            {tutorial.skip.kind === 'ripen' ? t('Ready in {time}.', { time: clockTime(tutorial.skip.seconds) }) : t('Nothing quick is growing in the field yet.')}
          </p>
        )}
        {askingOn === tutorial.id ? (
          // Not a named group: its name would contain "tutorial" and read as a second tutorial card.
          <div className="coach__skip-choice">
            <p className="coach__skip-q">{t('Skip the tutorial? Tips can still show you around as you play.')}</p>
            <div className="coach__actions">
              {/* The question is answered: forgotten, so a replayed tutorial starts without it. */}
              <button
                className="btn btn--primary btn--small"
                onClick={() => {
                  setAskingOn(null);
                  commands.skipTutorial(true);
                }}
              >
                {t('Skip, keep tips')}
              </button>
              <button
                className="btn btn--secondary btn--small"
                onClick={() => {
                  setAskingOn(null);
                  commands.skipTutorial(false);
                }}
              >
                {t('Skip everything')}
              </button>
              <button className="link-button" onClick={() => setAskingOn(null)}>
                {t('Back to the tutorial')}
              </button>
            </div>
          </div>
        ) : (
        <div className="coach__actions">
          {tutorial.skip && (
            <button
              className="btn btn--secondary btn--small coach__skip-wait"
              onClick={(ev) => {
                ev.currentTarget.blur();
                commands.skipTutorialWait();
              }}
            >
              {tutorial.skip.kind === 'ripen' ? t('Skip the wait') : t('Skip this step')}
            </button>
          )}
          {tutorial.kind === 'info' && (
            <button
              className="btn btn--primary btn--small"
              onClick={(ev) => {
                ev.currentTarget.blur();
                commands.nextTutorialStep();
              }}
            >
              {next}
            </button>
          )}
          {!last && (
            <button className="link-button" onClick={() => setAskingOn(tutorial.id)}>
              {t('Skip tutorial')}
            </button>
          )}
        </div>
        )}
      </section>
    </div>
  );
}
