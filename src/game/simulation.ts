import { advanceAll } from '../economy/production';
import { refreshOrders } from '../economy/orders';
import { advanceAllHouses } from '../livestock/animals';
import { refreshDaily } from '../quests/quests';
import { runWorkers, type WorkReport } from '../workers/workers';
import type { GameState } from './state';

type CompletedJob = ReturnType<typeof advanceAll>['completed'][number];

/**
 * Brings every timestamp-based system up to `now`, in a fixed order: worker rounds (each in
 * time order), animal houses, production queues, the order board and daily tasks. Crops,
 * weather and daylight need no step because they are computed from the clock.
 *
 * This is the one place the game moves time forward: live play, returning after time away
 * and sleeping all use it. Every step is idempotent, so running it again for the same time
 * changes nothing, and running it in small steps gives the same result as one big step.
 */
export interface SimulationResult {
  state: GameState;
  workers: WorkReport;
  completed: CompletedJob[];
  produced: number;
}

export function advanceSimulation(state: GameState, now: number): SimulationResult {
  const worked = runWorkers(state, now);
  const houses = advanceAllHouses(worked.state, now);
  const advanced = advanceAll(houses.state, now);
  const next = refreshDaily(refreshOrders(advanced.state, now), now);
  return { state: next, workers: worked.report, completed: advanced.completed, produced: houses.produced };
}
