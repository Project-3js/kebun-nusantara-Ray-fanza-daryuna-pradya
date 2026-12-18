import { useLayoutEffect, useRef, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { useT } from './useT';

/**
 * The guided tutorial (v1.3): a glowing ring around whatever the step is about. Buttons on the
 * screen are found by their `data-tour` name; places in the farm are projected onto the screen
 * by the game every frame, and when one is off the screen an arrow on the edge shows which way
 * to turn. v1.12: the words are in one small card that stays at the top of the screen (it used
 * to move next to the ring), short, and the tutorial can't be skipped. The welcome and the
 * closing card have a button; the steps move on by themselves when the player does the thing.
 */

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  round: boolean;
}

/** Space between the ring and a button. */
const PAD = 7;
/** The ring around a place in the farm. */
const WORLD_RING = 88;

function hudBox(key: string): Box | null {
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
  const root = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLButtonElement>(null);
  const target = tutorial?.target ?? null;
  const key = target?.kind === 'hud' ? target.key : null;
  const world = target?.kind === 'world';
  const visible = tutorial !== null && !busy;

  // A layout effect, so the ring is placed before the first paint of each step.
  useLayoutEffect(() => {
    if (!visible) return;
    let frame = 0;
    const tick = (): void => {
      frame = requestAnimationFrame(tick);
      const box = root.current?.getBoundingClientRect();
      if (!box) return;
      const w = box.width;
      const h = box.height;
      let ringBox: Box | null = null;
      let edgeAt: { x: number; y: number; angle: number } | null = null;

      if (key) {
        // Buttons are measured on the page; the overlay may not start at the page's corner.
        const b = hudBox(key);
        ringBox = b ? { ...b, left: b.left - box.left, top: b.top - box.top } : null;
      } else if (world) {
        const a = commands.tutorialAnchor();
        if (a?.onScreen) {
          ringBox = { left: a.x - box.left - WORLD_RING / 2, top: a.y - box.top - WORLD_RING / 2, width: WORLD_RING, height: WORLD_RING, round: true };
        } else if (a) {
          // Towards the place, on a frame inside the screen that keeps clear of the card and
          // bars at the top and of the controls at the bottom.
          const top = Math.min(130, h * 0.3);
          const bottom = h - Math.min(140, h * 0.36);
          const cx = w / 2;
          const cy = (top + bottom) / 2;
          const dx = a.x - box.left - cx;
          const dy = a.y - box.top - cy;
          const s = Math.min((cx - 40) / Math.max(Math.abs(dx), 1e-3), (bottom - top) / 2 / Math.max(Math.abs(dy), 1e-3));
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
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [visible, key, world, tutorial?.id, commands]);

  if (!tutorial || busy) return null;
  return (
    <div className="coach" ref={root}>
      <div className="coach__ring" ref={ring} hidden aria-hidden="true" />
      {/* Off the screen, an arrow shows which way the place is; tapping it turns the camera there. */}
      <button className="coach__edge" ref={edge} hidden aria-label={t('Show me')} title={t('Show me')} onClick={() => commands.showTutorialPlace()}>
        <svg className="coach__edge-arrow" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12h14M12 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  );
}

/**
 * The tutorial's words (v1.12): always in the same place, under the top bar where the quest
 * card is otherwise; short; no way to skip it.
 */
export function TutorialCard(): ReactElement | null {
  const { store, commands } = useGame();
  const tutorial = useUi(store, (s) => s.tutorial);
  const busy = useUi(store, (s) => s.panel !== null || s.backpackOpen || s.placing !== null || s.sleeping !== 'none' || s.screen !== 'playing');
  const t = useT();
  if (!tutorial || busy) return null;
  const first = tutorial.id === 'intro';
  return (
    <section key={tutorial.id} className={`panel coach__card${tutorial.kind === 'info' ? ' coach__card--info' : ''}`} aria-label={t('Tutorial')} aria-live="polite">
      <div className="coach__text">
        <p className="coach__head">
          {tutorial.step > 0 && <span className="coach__step">{t('Step {step} of {total}', { step: tutorial.step, total: tutorial.total })}</span>}
          <b className="coach__title">{tutorial.title}</b>
        </p>
        <p className="coach__body">{tutorial.body}</p>
        {/* The harvest step (v1.7): how long the crop still needs, and a way past the wait. */}
        {tutorial.skip && (
          <p className="coach__wait">
            {tutorial.skip.kind === 'ripen' ? t('Ready in {time}.', { time: clockTime(tutorial.skip.seconds) }) : t('Nothing quick is growing in the field yet.')}
          </p>
        )}
      </div>
      {(tutorial.kind === 'info' || tutorial.skip) && (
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
              {first ? t('Start') : t('Play')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
