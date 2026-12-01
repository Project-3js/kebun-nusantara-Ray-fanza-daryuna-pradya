/**
 * Interactive first-time tutorial. Each step completes when the player actually does the
 * thing it teaches. Events are remembered even if they happen early, so a player who
 * tills before walking never gets stuck on an old step.
 */

export type TutorialEvent = 'moved' | 'camera' | 'tilled' | 'planted' | 'watered' | 'harvested' | 'backpack' | 'stored' | 'sold' | 'journal';

export interface TutorialStep {
  id: string;
  event: TutorialEvent;
  title: string;
  desktop: string;
  touch: string;
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  { id: 'move', event: 'moved', title: 'Take a walk', desktop: 'Use W A S D to walk. Hold Shift to run.', touch: 'Press and drag anywhere on the left side of the screen to walk.' },
  { id: 'camera', event: 'camera', title: 'Look around', desktop: 'Drag with the mouse to turn the camera. Scroll to zoom.', touch: 'Swipe on the right side to turn the camera. Pinch to zoom.' },
  { id: 'till', event: 'tilled', title: 'Prepare the soil', desktop: 'Stand next to a grassy plot and press E to till it with your hoe.', touch: 'Stand next to a grassy plot and tap the action button to till it.' },
  { id: 'plant', event: 'planted', title: 'Plant corn', desktop: 'Press E again on the tilled soil to plant a seed. Corn grows fastest.', touch: 'Tap the action button again to plant a seed. Corn grows fastest.' },
  { id: 'water', event: 'watered', title: 'Water it', desktop: 'Watering is optional, but it adds extra produce. Press E to water.', touch: 'Watering is optional, but it adds extra produce. Tap the action button.' },
  { id: 'harvest', event: 'harvested', title: 'Harvest when it sparkles', desktop: 'Corn takes about a minute and a half. Crops keep growing even when the game is closed.', touch: 'Corn takes about a minute and a half. Crops keep growing even when the game is closed.' },
  { id: 'backpack', event: 'backpack', title: 'Check your backpack', desktop: 'Press B or the backpack button to see your harvest and seeds.', touch: 'Tap the backpack button to see your harvest and seeds.' },
  { id: 'store', event: 'stored', title: 'Store it in the barn', desktop: 'The lumbung (rice barn) is west of the field. Walk up to it, press E, and move some harvest into the barn.', touch: 'The lumbung (rice barn) is west of the field. Tap it, then tap the action button and move some harvest inside.' },
  { id: 'sell', event: 'sold', title: 'Sell at the market', desktop: 'The market stall stands beside the barn. Press E there and sell something for coins.', touch: 'The market stall stands beside the barn. Open it and sell something for coins.' },
  { id: 'journal', event: 'journal', title: 'Your journal', desktop: 'Press J or the book button to see quests, daily tasks and what your next level unlocks.', touch: 'Tap the book button to see quests, daily tasks and what your next level unlocks.' },
];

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
