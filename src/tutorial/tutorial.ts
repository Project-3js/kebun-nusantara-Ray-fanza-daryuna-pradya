/**
 * Guided first-time tutorial (v1.3; v1.12: only the core of farming, and it can't be skipped).
 * Each step says in a short line what to do next, in one card that stays at the top of the
 * screen, while a glowing ring points at the button or the place. Action steps finish when the
 * player actually does the thing; the welcome and the closing card when they tap the button.
 * Events are remembered even if they happen early, so a player who tills before walking never
 * gets stuck on an old step. Everything else (the barn, rice, the journal, building, fishing)
 * is the player's to find: the quest card's next step and the Guide are there for it.
 */

export type TutorialEvent = 'intro' | 'moved' | 'tilled' | 'seedChosen' | 'planted' | 'watered' | 'harvested' | 'sold' | 'done';

/**
 * What the ring points at. Buttons on the screen: the joystick, the action button and a tool
 * (by its name). Places in the farm: the farmer, the plot to work on and the market. A place
 * becomes the action button once the farmer is standing at it.
 */
export type TutorialSpot = 'joystick' | 'action' | 'farmer' | 'plot' | 'market' | 'tool-seeds';

/** A tool the step needs in hand: until it is picked (or Auto is), the ring is on its button. */
export type TutorialTool = 'hoe' | 'can';

export interface TutorialStep {
  id: string;
  event: TutorialEvent;
  /** Info steps finish with the card's button; action steps when the player does the thing. */
  kind: 'info' | 'action';
  /** What the glowing ring points at on a computer and on a touch screen (null: nothing). */
  target: { desktop: TutorialSpot | null; touch: TutorialSpot | null };
  /** The tool the step is done with, pointed at first. */
  tool?: TutorialTool;
  title: string;
  desktop: string;
  touch: string;
}

const both = (spot: TutorialSpot | null): { desktop: TutorialSpot | null; touch: TutorialSpot | null } => ({ desktop: spot, touch: spot });

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'intro',
    event: 'intro',
    kind: 'info',
    target: both(null),
    title: 'Welcome to your farm!',
    desktop: 'Seven short steps to your first harvest. Follow the glowing circle.',
    touch: 'Seven short steps to your first harvest. Follow the glowing circle.',
  },
  {
    id: 'move',
    event: 'moved',
    kind: 'action',
    target: { desktop: 'farmer', touch: 'joystick' },
    title: 'Walk',
    desktop: 'Walk with W A S D (or drag the joystick) to the field.',
    touch: 'Drag the joystick to walk to the field.',
  },
  {
    id: 'till',
    event: 'tilled',
    kind: 'action',
    target: both('plot'),
    tool: 'hoe',
    title: 'Hoe the soil',
    desktop: 'Pick the Hoe, then press E on a grassy plot.',
    touch: 'Tap the Hoe, then tap the action button on a grassy plot.',
  },
  {
    id: 'seed',
    event: 'seedChosen',
    kind: 'action',
    target: both('tool-seeds'),
    title: 'Choose your seeds',
    desktop: 'Click Seeds and choose corn from the list.',
    touch: 'Tap Seeds and choose corn from the list.',
  },
  {
    id: 'plant',
    event: 'planted',
    kind: 'action',
    target: both('plot'),
    title: 'Plant',
    desktop: 'Press E on the hoed plot, then press E as each seed swings over its hole.',
    touch: 'Tap the action button on the hoed plot, then tap as each seed is over its hole.',
  },
  {
    id: 'water',
    event: 'watered',
    kind: 'action',
    target: both('plot'),
    tool: 'can',
    title: 'Water',
    desktop: 'Pick Water, then press E on the corn. Watered crops grow faster.',
    touch: 'Tap Water, then tap the action button on the corn. Watered crops grow faster.',
  },
  {
    id: 'harvest',
    event: 'harvested',
    kind: 'action',
    target: both('plot'),
    title: 'Harvest',
    desktop: 'When the corn sparkles (about a minute), press E on it.',
    touch: 'When the corn sparkles (about a minute), tap the action button on it.',
  },
  {
    id: 'sell',
    event: 'sold',
    kind: 'action',
    target: both('market'),
    title: 'Sell',
    desktop: 'At the market stall, put what the buyer asks for on the scale and hand it over.',
    touch: 'At the market stall, put what the buyer asks for on the scale, then tap Hand over.',
  },
  {
    id: 'done',
    event: 'done',
    kind: 'info',
    target: both(null),
    title: 'Your farm now!',
    desktop: 'Grow, make, sell, expand. Your next goal is in the card at the top; the rest is in ☰.',
    touch: 'Grow, make, sell, expand. Your next goal is in the card at the top; the rest is in ☰.',
  },
];

/** The steps the player does (the welcome and the closing card aside), for "Step 2 of 7". */
export const TUTORIAL_ACTION_STEPS = TUTORIAL_STEPS.filter((s) => s.kind === 'action').length;

/**
 * The tutorial of v1.4 to v1.11 (eighteen steps), by the event each step waited for, for saves
 * made then (schema 12 → 13). Older saves are moved onto this list first (V12_STEP_TO_V13,
 * V13_STEP_TO_V14), then onto the v1.12 list by migrateV14Tutorial.
 */
export const V14_TUTORIAL_EVENTS: readonly string[] = ['intro', 'moved', 'camera', 'tilled', 'planted', 'tools', 'watered', 'well', 'status', 'sawah', 'paddy', 'harvested', 'backpack', 'stored', 'sold', 'journal', 'build', 'pause'];

/**
 * Where a farm that was in the middle of the v1.3 tutorial (sixteen steps) carries on in the
 * v1.4 one (schema 8 → 9): the rice steps come after the status bar, so the steps after it move
 * two places on. A farm that was about to harvest is shown the rice steps first. The last entry
 * is "finished".
 */
export const V13_STEP_TO_V14: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, V14_TUTORIAL_EVENTS.length];

/**
 * Where a farm that was in the middle of the v1.2 tutorial (ten action steps: moved, camera,
 * tilled, planted, watered, harvested, backpack, stored, sold, journal) carries on in the v1.3
 * one, for saves made before v1.3 (schema 7 → 8). Each v1.2 step maps to the step right after
 * the one before it, so the new explanations in between (tools, the well, the status bar) are
 * not skipped; steps whose activity the save has already seen are passed over as usual. The
 * last entry is "finished". These are v1.3 step numbers; schema 9 then moves them on
 * (V13_STEP_TO_V14).
 */
export const V12_STEP_TO_V13: readonly number[] = [0, 2, 3, 4, 5, 7, 10, 11, 12, 13, 16];

export interface TutorialState {
  status: 'active' | 'completed' | 'skipped';
  stepIndex: number;
  seen: TutorialEvent[];
}

export function createTutorialState(): TutorialState {
  return { status: 'active', stepIndex: 0, seen: [] };
}

function settle(state: TutorialState): TutorialState {
  let index = state.stepIndex;
  while (index < TUTORIAL_STEPS.length) {
    const step = TUTORIAL_STEPS[index];
    if (!step || !state.seen.includes(step.event)) break;
    index++;
  }
  if (index >= TUTORIAL_STEPS.length) return { ...state, stepIndex: TUTORIAL_STEPS.length, status: 'completed' };
  return { ...state, stepIndex: index };
}

export function recordTutorialEvent(state: TutorialState, event: TutorialEvent): TutorialState {
  if (state.status !== 'active') return state;
  const seen = state.seen.includes(event) ? state.seen : [...state.seen, event];
  return settle({ ...state, seen });
}

/** The Next button of an info step. Does nothing on an action step: those need the action. */
export function acknowledgeTutorialStep(state: TutorialState): TutorialState {
  const step = currentTutorialStep(state);
  if (!step || step.kind !== 'info') return state;
  return recordTutorialEvent(state, step.event);
}

export function skipTutorial(state: TutorialState): TutorialState {
  return { ...state, status: 'skipped' };
}

export function restartTutorial(): TutorialState {
  return createTutorialState();
}

export function currentTutorialStep(state: TutorialState): TutorialStep | null {
  if (state.status !== 'active') return null;
  return TUTORIAL_STEPS[state.stepIndex] ?? null;
}

/**
 * A farm's tutorial from v1.4–v1.11 (eighteen steps, by index) on the v1.12 one (schema 12 →
 * 13). Finished or skipped stays so. In the middle of it: every old step before the one it was
 * on counts as done, with the activities it has seen; those that are steps now carry over (a
 * farm that has planted has chosen its seeds), and it carries on at the first step left, which
 * for a farm past the market is the closing card.
 */
export function migrateV14Tutorial(old: { status: string; stepIndex: number; seen: readonly string[] }): TutorialState {
  const events = TUTORIAL_STEPS.map((s) => s.event);
  if (old.status === 'completed' || old.status === 'skipped') return { status: old.status, stepIndex: TUTORIAL_STEPS.length, seen: events.filter((e) => old.seen.includes(e)) };
  const done = new Set<string>([...old.seen, ...V14_TUTORIAL_EVENTS.slice(0, Math.max(0, old.stepIndex))]);
  if (done.has('planted')) done.add('seedChosen');
  return settle({ status: 'active', stepIndex: 0, seen: events.filter((e) => done.has(e)) });
}
