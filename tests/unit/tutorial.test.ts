import { describe, expect, it } from 'vitest';
import {
  TUTORIAL_STEPS,
  V12_STEP_TO_V13,
  V13_STEP_TO_V14,
  acknowledgeTutorialStep,
  createTutorialState,
  currentTutorialStep,
  recordTutorialEvent,
  restartTutorial,
  skipTutorial,
  type TutorialEvent,
  type TutorialState,
} from '../../src/tutorial/tutorial';

const ids = (): string[] => TUTORIAL_STEPS.map((s) => s.id);

/** Plays the tutorial: Next on info steps, the activity on action steps. */
function playUntil(id: string): TutorialState {
  let s = createTutorialState();
  for (let guard = 0; guard < 40; guard++) {
    const step = currentTutorialStep(s);
    if (!step || step.id === id) return s;
    s = step.kind === 'info' ? acknowledgeTutorialStep(s) : recordTutorialEvent(s, step.event);
  }
  throw new Error(`never reached ${id}`);
}

describe('tutorial', () => {
  it('welcomes first, then walks through buttons and places in a sensible order', () => {
    expect(ids()).toEqual(['intro', 'move', 'camera', 'till', 'plant', 'tools', 'water', 'well', 'status', 'sawah', 'paddy', 'harvest', 'backpack', 'store', 'sell', 'journal', 'build', 'pause']);
    expect(currentTutorialStep(createTutorialState())?.id).toBe('intro');
  });

  it('info steps move on with Next; action steps only when the player does the thing', () => {
    let s = createTutorialState();
    s = acknowledgeTutorialStep(s);
    expect(currentTutorialStep(s)?.id).toBe('move');
    // Next does nothing on an action step.
    expect(acknowledgeTutorialStep(s)).toBe(s);
    s = recordTutorialEvent(s, 'moved');
    expect(currentTutorialStep(s)?.id).toBe('camera');
  });

  it('remembers activities done early so the player never gets stuck', () => {
    let s = createTutorialState();
    s = recordTutorialEvent(s, 'tilled');
    s = recordTutorialEvent(s, 'planted');
    expect(currentTutorialStep(s)?.id).toBe('intro');
    s = acknowledgeTutorialStep(s);
    s = recordTutorialEvent(s, 'moved');
    s = recordTutorialEvent(s, 'camera');
    // Till and plant are passed over; the explanation of the tools is next.
    expect(currentTutorialStep(s)?.id).toBe('tools');
    // Picking a tool early, opening the build menu or pausing counts for those explanations.
    s = recordTutorialEvent(s, 'tools');
    expect(currentTutorialStep(s)?.id).toBe('water');
  });

  it('completes after every step and then ignores further events', () => {
    let s = createTutorialState();
    for (const step of TUTORIAL_STEPS) s = step.kind === 'info' ? acknowledgeTutorialStep(s) : recordTutorialEvent(s, step.event);
    expect(s.status).toBe('completed');
    expect(currentTutorialStep(s)).toBeNull();
    expect(recordTutorialEvent(s, 'moved')).toBe(s);
    expect(acknowledgeTutorialStep(s)).toBe(s);
  });

  it('can be skipped at any step and replayed from the start', () => {
    const skipped = skipTutorial(playUntil('harvest'));
    expect(skipped.status).toBe('skipped');
    expect(currentTutorialStep(skipped)).toBeNull();
    expect(acknowledgeTutorialStep(skipped)).toBe(skipped);
    expect(restartTutorial()).toEqual({ status: 'active', stepIndex: 0, seen: [] });
  });

  it('every step says something for keyboard and for touch, and points at something sensible', () => {
    const events = new Set<TutorialEvent>();
    for (const step of TUTORIAL_STEPS) {
      expect(step.title.length, step.id).toBeGreaterThan(2);
      expect(step.desktop.length, step.id).toBeGreaterThan(20);
      expect(step.touch.length, step.id).toBeGreaterThan(20);
      // One step per activity, or a remembered activity would skip two steps at once.
      expect(events.has(step.event), step.id).toBe(false);
      events.add(step.event);
    }
    const target = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!.target;
    // Only the welcome points at nothing on both devices; it is in the middle of the screen.
    expect(TUTORIAL_STEPS.filter((s) => !s.target.desktop && !s.target.touch).map((s) => s.id)).toEqual(['intro']);
    expect(target('move')).toEqual({ desktop: 'farmer', touch: 'joystick' });
    expect(target('camera')).toEqual({ desktop: null, touch: 'look-area' });
    for (const id of ['till', 'plant', 'water', 'harvest']) expect(target(id)).toEqual({ desktop: 'plot', touch: 'plot' });
    expect(target('store').touch).toBe('barn');
    expect(target('sell').touch).toBe('market');
    expect(target('well').touch).toBe('well');
    // v1.4: the paddies, then a paddy to plant (the action button once standing in it).
    expect(target('sawah')).toEqual({ desktop: 'sawah', touch: 'sawah' });
    expect(target('paddy')).toEqual({ desktop: 'paddy', touch: 'paddy' });
    // Touch texts talk about tapping, desktop texts about keys or the mouse.
    for (const step of TUTORIAL_STEPS) expect(step.touch, step.id).not.toMatch(/\bpress E\b|\bclick\b/i);
  });

  it('a farm in the middle of the v1.2 tutorial carries on at the same place (schema 7 → 8 → 9)', () => {
    const v12: TutorialEvent[] = ['moved', 'camera', 'tilled', 'planted', 'watered', 'harvested', 'backpack', 'stored', 'sold', 'journal'];
    expect(V12_STEP_TO_V13).toHaveLength(v12.length + 1);
    // Through both migrations, as an old save goes.
    const chain = V12_STEP_TO_V13.map((i) => V13_STEP_TO_V14[i]!);
    expect(chain[v12.length]).toBe(TUTORIAL_STEPS.length);
    v12.forEach((event, i) => {
      const at = chain[i]!;
      const same = TUTORIAL_STEPS.findIndex((s) => s.event === event);
      // At the step itself, or at one of the new steps just before it (explanations, and v1.4's rice)…
      expect(at, event).toBeLessThanOrEqual(same);
      expect(TUTORIAL_STEPS.slice(at, same).every((s) => s.kind === 'info' || s.id === 'paddy'), event).toBe(true);
      // …but never before the step the player had already finished.
      if (i > 0) expect(at, event).toBeGreaterThan(TUTORIAL_STEPS.findIndex((s) => s.event === v12[i - 1]));
    });
  });
});
