/**
 * Guided first-time tutorial (v1.3). Each step points at one thing with a glowing ring, a
 * button on the screen or a place in the farm, and says in a line or two what it is for.
 * Action steps finish when the player actually does the thing; info steps when they tap
 * Next. Events are remembered even if they happen early, so a player who tills before
 * walking never gets stuck on an old step.
 */

export type TutorialEvent =
  | 'intro'
  | 'moved'
  | 'camera'
  | 'tilled'
  | 'planted'
  | 'tools'
  | 'watered'
  | 'well'
  | 'status'
  | 'sawah'
  | 'paddy'
  | 'harvested'
  | 'backpack'
  | 'stored'
  | 'sold'
  | 'journal'
  | 'build'
  | 'pause';

/**
 * What the ring points at. Buttons on the screen: the joystick, the side of the screen that
 * turns the camera, the action button (or prompt), the tools, the top-left status pills and
 * the top-right buttons. Places in the farm: the farmer, the plot to work on, the rice
 * paddies (v1.4) and a paddy to plant, the barn, the market and the well. A place becomes the action button once the farmer is standing at it.
 */
export type TutorialSpot =
  | 'joystick'
  | 'look-area'
  | 'action'
  | 'toolbar'
  | 'status'
  | 'backpack'
  | 'journal'
  | 'build'
  | 'pause'
  | 'farmer'
  | 'plot'
  | 'sawah'
  | 'paddy'
  | 'barn'
  | 'market'
  | 'well';

export interface TutorialStep {
  id: string;
  event: TutorialEvent;
  /** Info steps finish with the Next button; action steps when the player does the thing. */
  kind: 'info' | 'action';
  /** What the glowing ring points at on a computer and on a touch screen (null: nothing). */
  target: { desktop: TutorialSpot | null; touch: TutorialSpot | null };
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
    title: 'Welcome to Kebun Nusantara!',
    desktop: 'This short tour shows you the buttons and places you need. Follow the glowing circle. You can skip it at any time.',
    touch: 'This short tour shows you the buttons and places you need. Follow the glowing circle. You can skip it at any time.',
  },
  {
    id: 'move',
    event: 'moved',
    kind: 'action',
    target: { desktop: 'farmer', touch: 'joystick' },
    title: 'Walk',
    desktop: 'This is you, the farmer. Walk with W A S D or the arrow keys; hold Shift to run.',
    touch: 'This is the joystick. Press and drag anywhere on the left side to walk; drag all the way out to run.',
  },
  {
    id: 'camera',
    event: 'camera',
    kind: 'action',
    target: { desktop: null, touch: 'look-area' },
    title: 'Look around',
    desktop: 'Drag with the mouse to turn the camera (drag up to look at the sky), and scroll to zoom.',
    touch: 'Swipe on this side of the screen to turn the camera. Pinch with two fingers to zoom.',
  },
  {
    id: 'till',
    event: 'tilled',
    kind: 'action',
    target: both('plot'),
    title: 'Till the soil',
    desktop: 'Walk to a grassy plot in the field. When the prompt says “Till soil”, press E.',
    touch: 'Walk to a grassy plot in the field. The round action button shows what you can do there: tap it to till.',
  },
  {
    id: 'plant',
    event: 'planted',
    kind: 'action',
    target: both('plot'),
    title: 'Plant a seed',
    desktop: 'Press E again to plant corn. The prompt always shows what E will do where you stand.',
    touch: 'Tap the action button again to plant corn. It always shows what you can do where you stand.',
  },
  {
    id: 'tools',
    event: 'tools',
    kind: 'info',
    target: both('toolbar'),
    title: 'Your tools',
    desktop: 'Auto picks the right step for you. Or choose a tool with 1 to 7: hoe, seeds, watering can (the blue number is the water left), compost, axe for trees and sickle for wild grass.',
    touch: 'Auto picks the right step for you. Or tap a tool: hoe, seeds, watering can (the blue number is the water left), compost, axe for trees and sickle for wild grass.',
  },
  {
    id: 'water',
    event: 'watered',
    kind: 'action',
    target: both('plot'),
    title: 'Water it',
    desktop: 'Press E to water the crop. Watering is optional, but it gives a bigger harvest.',
    touch: 'Tap the action button to water the crop. Watering is optional, but it gives a bigger harvest.',
  },
  {
    id: 'well',
    event: 'well',
    kind: 'info',
    target: both('well'),
    title: 'The well',
    desktop: 'Every watering uses some of the water in your can. When it runs out, come to this well and press E to fill it up.',
    touch: 'Every watering uses some of the water in your can. When it runs out, come to this well and tap the action button to fill it up.',
  },
  {
    id: 'status',
    event: 'status',
    kind: 'info',
    target: both('status'),
    title: 'Level, coins, season and time',
    desktop: 'Your level and XP, the region you are in, your coins, the season, and the time and weather. A day lasts 24 minutes and a season 10 days; crops keep growing while the game is closed.',
    touch: 'Your level and XP, the region you are in, your coins, the season, and the time and weather. A day lasts 24 minutes and a season 10 days; crops keep growing while the game is closed.',
  },
  {
    id: 'sawah',
    event: 'sawah',
    kind: 'info',
    target: both('sawah'),
    title: 'The rice paddies',
    desktop: 'These terraced paddies are for rice. In the rainy season the rain keeps them flooded; in the dry season, start the water pump by the embung. Birds come for ripening rice: chase them off. Rice is harvested as gabah, and the mill turns gabah into beras.',
    touch: 'These terraced paddies are for rice. In the rainy season the rain keeps them flooded; in the dry season, start the water pump by the embung. Birds come for ripening rice: chase them off. Rice is harvested as gabah, and the mill turns gabah into beras.',
  },
  {
    id: 'paddy',
    event: 'paddy',
    kind: 'action',
    target: both('paddy'),
    title: 'Plant rice',
    desktop: 'Walk into a paddy and press E to plough it, then press E again to plant the rice seedlings from your backpack. Rice takes about 7 minutes.',
    touch: 'Walk into a paddy and tap the action button to plough it, then tap it again to plant the rice seedlings from your backpack. Rice takes about 7 minutes.',
  },
  {
    id: 'harvest',
    event: 'harvested',
    kind: 'action',
    target: both('plot'),
    title: 'Harvest',
    desktop: 'Corn takes about a minute, less with water and compost. When it sparkles, stand next to it and press E to harvest.',
    touch: 'Corn takes about a minute, less with water and compost. When it sparkles, stand next to it and tap the action button to harvest.',
  },
  {
    id: 'backpack',
    event: 'backpack',
    kind: 'action',
    target: both('backpack'),
    title: 'Your backpack',
    desktop: 'Your harvest goes into your backpack. Press B or this button to look inside.',
    touch: 'Your harvest goes into your backpack. Tap this button to look inside.',
  },
  {
    id: 'store',
    event: 'stored',
    kind: 'action',
    target: both('barn'),
    title: 'The barn',
    desktop: 'This is the lumbung, the barn. Walk up to it, press E and store some harvest: it holds much more than your backpack.',
    touch: 'This is the lumbung, the barn. Walk up to it, tap the action button and store some harvest: it holds much more than your backpack.',
  },
  {
    id: 'sell',
    event: 'sold',
    kind: 'action',
    target: both('market'),
    title: 'The market',
    desktop: 'Sell your harvest at the market stall for coins, and buy new seeds. Prices change every day. Walk up to it and press E.',
    touch: 'Sell your harvest at the market stall for coins, and buy new seeds. Prices change every day. Walk up to it and tap the action button.',
  },
  {
    id: 'journal',
    event: 'journal',
    kind: 'action',
    target: both('journal'),
    title: 'Your journal',
    desktop: 'Quests, daily tasks and their rewards are in the journal. Press J or this button.',
    touch: 'Quests, daily tasks and their rewards are in the journal. Tap this button.',
  },
  {
    id: 'build',
    event: 'build',
    kind: 'info',
    target: both('build'),
    title: 'Build',
    desktop: 'Build coops, torches and decorations here. Click the ground to put a building there, and drag it to slide it.',
    touch: 'Build coops, torches and decorations here. While placing, drag on the screen to move the building.',
  },
  {
    id: 'pause',
    event: 'pause',
    kind: 'info',
    target: both('pause'),
    title: 'Pause and settings',
    desktop: 'Pause the game here. Settings for language, sound and graphics are inside, and so is this tutorial if you want it again. Happy farming!',
    touch: 'Pause the game here. Settings for language, sound and graphics are inside, and so is this tutorial if you want it again. Happy farming!',
  },
];

/**
 * Where a farm that was in the middle of the v1.3 tutorial (sixteen steps) carries on in this
 * one (schema 8 → 9): the rice steps come after the status bar, so the steps after it move two
 * places on. A farm that was about to harvest is shown the rice steps first. The last entry
 * is "finished".
 */
export const V13_STEP_TO_V14: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, TUTORIAL_STEPS.length];

/**
 * Where a farm that was in the middle of the v1.2 tutorial (ten action steps: moved, camera,
 * tilled, planted, watered, harvested, backpack, stored, sold, journal) carries on in this one,
 * for saves made before v1.3 (schema 7 → 8). Each v1.2 step maps to the step right after the
 * one before it, so the new explanations in between (tools, the well, the status bar) are not
 * skipped; steps whose activity the save has already seen are passed over as usual. The last
 * entry is "finished". These are v1.3 step numbers; schema 9 then moves them on (V13_STEP_TO_V14).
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
