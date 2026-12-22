import { describe, expect, it } from 'vitest';
import {
  TUTORIAL_ACTION_STEPS,
  TUTORIAL_STEPS,
  V12_STEP_TO_V13,
  V13_STEP_TO_V14,
  V14_TUTORIAL_EVENTS,
  acknowledgeTutorialStep,
  createTutorialState,
  currentTutorialStep,
  migrateV14Tutorial,
  recordTutorialEvent,
  restartTutorial,
  skipTutorial,
  type TutorialEvent,
  type TutorialState,
} from '../../src/tutorial/tutorial';

const ids = (): string[] => TUTORIAL_STEPS.map((s) => s.id);

/** Plays the tutorial: the button on the welcome and the end, the activity on the steps. */
function playUntil(id: string): TutorialState {
  let s = createTutorialState();
  for (let guard = 0; guard < 40; guard++) {
    const step = currentTutorialStep(s);
    if (!step || step.id === id) return s;
    s = step.kind === 'info' ? acknowledgeTutorialStep(s) : recordTutorialEvent(s, step.event);
  }
  throw new Error(`never reached ${id}`);
}

describe('tutorial (v1.12: the core of farming)', () => {
  it('welcomes, then walks through the core of farming in order: hoe, choose seeds, plant, water, harvest, sell', () => {
    expect(ids()).toEqual(['intro', 'move', 'till', 'seed', 'plant', 'water', 'harvest', 'sell', 'done']);
    expect(TUTORIAL_ACTION_STEPS).toBe(7);
    expect(currentTutorialStep(createTutorialState())?.id).toBe('intro');
    // The seeds are chosen before planting (asked for by the owner's mentor).
    expect(ids().indexOf('seed')).toBeLessThan(ids().indexOf('plant'));
  });

  it('the welcome and the end move on with their button; the steps only when the player does the thing', () => {
    let s = createTutorialState();
    s = acknowledgeTutorialStep(s);
    expect(currentTutorialStep(s)?.id).toBe('move');
    // The button does nothing on a step to do.
    expect(acknowledgeTutorialStep(s)).toBe(s);
    s = recordTutorialEvent(s, 'moved');
    expect(currentTutorialStep(s)?.id).toBe('till');
    s = playUntil('done');
    expect(currentTutorialStep(s)?.kind).toBe('info');
    s = acknowledgeTutorialStep(s);
    expect(s.status).toBe('completed');
  });

  it('remembers activities done early so the player never gets stuck', () => {
    let s = createTutorialState();
    s = recordTutorialEvent(s, 'tilled');
    s = recordTutorialEvent(s, 'seedChosen');
    expect(currentTutorialStep(s)?.id).toBe('intro');
    s = acknowledgeTutorialStep(s);
    s = recordTutorialEvent(s, 'moved');
    // Hoeing and choosing seeds are passed over; planting is next.
    expect(currentTutorialStep(s)?.id).toBe('plant');
  });

  it('completes after every step and then ignores further events; replayed, it starts again', () => {
    let s = createTutorialState();
    for (const step of TUTORIAL_STEPS) s = step.kind === 'info' ? acknowledgeTutorialStep(s) : recordTutorialEvent(s, step.event);
    expect(s.status).toBe('completed');
    expect(currentTutorialStep(s)).toBeNull();
    expect(recordTutorialEvent(s, 'moved')).toBe(s);
    expect(acknowledgeTutorialStep(s)).toBe(s);
    expect(restartTutorial()).toEqual({ status: 'active', stepIndex: 0, seen: [] });
    // A farm that skipped an older tutorial stays skipped (there is no skipping in this one).
    expect(currentTutorialStep(skipTutorial(playUntil('harvest')))).toBeNull();
  });

  it('every step is short, says something for keyboard and for touch, and points at something sensible', () => {
    const events = new Set<TutorialEvent>();
    for (const step of TUTORIAL_STEPS) {
      expect(step.title.length, step.id).toBeGreaterThan(2);
      expect(step.title.length, step.id).toBeLessThanOrEqual(22);
      // Short: one or two lines on a phone.
      expect(step.desktop.length, step.id).toBeLessThanOrEqual(90);
      expect(step.touch.length, step.id).toBeLessThanOrEqual(90);
      expect(step.touch.length, step.id).toBeGreaterThan(20);
      // One step per activity, or a remembered activity would skip two steps at once.
      expect(events.has(step.event), step.id).toBe(false);
      events.add(step.event);
    }
    const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;
    // The welcome and the end point at nothing.
    expect(TUTORIAL_STEPS.filter((s) => !s.target.desktop && !s.target.touch).map((s) => s.id)).toEqual(['intro', 'done']);
    expect(step('move').target).toEqual({ desktop: 'farmer', touch: 'joystick' });
    for (const id of ['till', 'plant', 'water', 'harvest']) expect(step(id).target).toEqual({ desktop: 'plot', touch: 'plot' });
    // The tools are pointed at first: the hoe, the seed list, the watering can.
    expect(step('till').tool).toBe('hoe');
    expect(step('seed').target.touch).toBe('tool-seeds');
    expect(step('water').tool).toBe('can');
    expect(step('sell').target.touch).toBe('market');
    // Touch texts talk about tapping, desktop texts about keys or the mouse.
    for (const s of TUTORIAL_STEPS) expect(s.touch, s.id).not.toMatch(/\bpress E\b|\bclick\b/i);
  });

  it('a farm in the middle of the v1.2 tutorial carries on through v1.3 and v1.4 (schema 7 → 8 → 9)', () => {
    const v12 = ['moved', 'camera', 'tilled', 'planted', 'watered', 'harvested', 'backpack', 'stored', 'sold', 'journal'];
    expect(V12_STEP_TO_V13).toHaveLength(v12.length + 1);
    // Through both migrations, as an old save goes, onto the eighteen steps of v1.4–v1.11.
    const chain = V12_STEP_TO_V13.map((i) => V13_STEP_TO_V14[i]!);
    expect(chain[v12.length]).toBe(V14_TUTORIAL_EVENTS.length);
    v12.forEach((event, i) => {
      const at = chain[i]!;
      const same = V14_TUTORIAL_EVENTS.indexOf(event);
      expect(at, event).toBeLessThanOrEqual(same);
      if (i > 0) expect(at, event).toBeGreaterThan(V14_TUTORIAL_EVENTS.indexOf(v12[i - 1]!));
    });
  });

  it('a farm in the middle of the v1.4–v1.11 tutorial carries on at the first core step it hasn’t done (schema 12 → 13)', () => {
    const at = (id: string): number => V14_TUTORIAL_EVENTS.indexOf(id);
    // Just started: the welcome.
    expect(currentTutorialStep(migrateV14Tutorial({ status: 'active', stepIndex: 0, seen: [] }))?.id).toBe('intro');
    // On the camera step (walked already): hoeing is next.
    expect(currentTutorialStep(migrateV14Tutorial({ status: 'active', stepIndex: at('camera'), seen: ['intro', 'moved'] }))?.id).toBe('till');
    // About to plant: choosing the seeds comes first (it is new).
    expect(currentTutorialStep(migrateV14Tutorial({ status: 'active', stepIndex: at('planted'), seen: [] }))?.id).toBe('seed');
    // On the explanation of the tools, having planted: watering is next (the seeds were chosen).
    expect(currentTutorialStep(migrateV14Tutorial({ status: 'active', stepIndex: at('tools'), seen: [] }))?.id).toBe('water');
    // On the rice steps, not yet harvested: the harvest.
    expect(currentTutorialStep(migrateV14Tutorial({ status: 'active', stepIndex: at('paddy'), seen: [] }))?.id).toBe('harvest');
    // Past the market (the journal, build, pause explanations): the closing card.
    expect(currentTutorialStep(migrateV14Tutorial({ status: 'active', stepIndex: at('build'), seen: [] }))?.id).toBe('done');
    // Sold early, before harvesting: the harvest is still asked for, then straight to the end.
    const early = migrateV14Tutorial({ status: 'active', stepIndex: at('harvested'), seen: ['sold'] });
    expect(currentTutorialStep(early)?.id).toBe('harvest');
    expect(currentTutorialStep(recordTutorialEvent(early, 'harvested'))?.id).toBe('done');
    // Finished or skipped stays so.
    expect(migrateV14Tutorial({ status: 'completed', stepIndex: 18, seen: [] })).toMatchObject({ status: 'completed', stepIndex: TUTORIAL_STEPS.length });
    expect(migrateV14Tutorial({ status: 'skipped', stepIndex: 5, seen: ['moved'] })).toMatchObject({ status: 'skipped', stepIndex: TUTORIAL_STEPS.length });
  });
});
