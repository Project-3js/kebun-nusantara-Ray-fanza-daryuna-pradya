import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { slotFor } from '../../src/config/gameConfig';
import { BIRDS, birdTargets, createBirdState, peckPlot, stepBirds, type BirdContext, type BirdEvent, type BirdState } from '../../src/farming/birds';
import { MAX_PECKED, harvestPlot, type Plot } from '../../src/farming/farming';
import { countItem, createContainer } from '../../src/inventory/inventory';

/**
 * v1.7: flocks of bondol come down on ripening rice in daylight, never in the rain; left alone
 * for half a minute they eat some grain (at most twice per paddy, never the last sack). Walking
 * up, pulling the tali kaleng or a field worker at work chases them off.
 */
const rice = getCrop('rice')!;
const GROW = rice.growthDurationSec * 1000;
const T0 = 10_000_000;
const NOW = T0 + GROW * 0.8;
const FAR = { x: -30, z: -30 };

const paddy = (id: string, plantedAt = T0, pecked?: number): Plot => ({ id, state: { kind: 'planted', cropId: 'rice', plantedAt, wateredAt: null, fertilized: false, ...(pecked !== undefined ? { pecked } : {}) } });
const ctx = (over: Partial<BirdContext> = {}): BirdContext => ({ now: NOW, hour: 10, raining: false, plots: [paddy('paddy-0')], farmer: FAR, workerInField: false, pulled: false, random: () => 0, ...over });

/** Runs the birds for `seconds` of play in steps of 0.1 s; collects the events. */
function run(state: BirdState, seconds: number, c: BirdContext | ((t: number) => BirdContext)): BirdEvent[] {
  const events: BirdEvent[] = [];
  for (let t = 0; t < seconds; t += 0.1) events.push(...stepBirds(state, 0.1, typeof c === 'function' ? c(t) : c));
  return events;
}

describe('birds at the sawah', () => {
  it('draw only to ripening or ripe rice not eaten from twice already', () => {
    // paddy-1 is a third of its way (not ripening, even flooded by the rains, which speeds it 35%).
    const plots = [paddy('paddy-0'), paddy('paddy-1', NOW - GROW * 0.3), paddy('paddy-2', T0, MAX_PECKED), paddy('paddy-3', NOW - GROW * 2), { id: 'plot-0-0', state: { kind: 'planted' as const, cropId: 'corn', plantedAt: 0, wateredAt: null, fertilized: false } }];
    expect(birdTargets(plots, NOW)).toEqual(['paddy-0', 'paddy-3']);
  });

  it('a flock left alone lands, feeds for half a minute, eats, and flies off; then a quiet spell', () => {
    const s = createBirdState();
    const events = run(s, BIRDS.rollEverySec + 0.05, ctx());
    expect(events).toEqual([{ type: 'arrive', plotId: 'paddy-0' }]);
    expect(s.flock).toMatchObject({ plotId: 'paddy-0', phase: 'landing' });
    run(s, BIRDS.landSec + 0.1, ctx());
    expect(s.flock?.phase).toBe('feeding');
    expect(run(s, BIRDS.staySec, ctx())).toEqual([{ type: 'ate', plotId: 'paddy-0' }]);
    expect(s.flock).toMatchObject({ phase: 'leaving', leftBecause: 'ate' });
    run(s, BIRDS.leaveSec + 0.1, ctx());
    expect(s.flock).toBeNull();
    // No new flock during the cooldown, even with every roll a hit.
    expect(run(s, BIRDS.cooldownSec - 5, ctx())).toEqual([]);
  });

  it('walking up to the paddy chases them off before they eat', () => {
    const s = createBirdState();
    run(s, BIRDS.rollEverySec + 0.05, ctx());
    const at = slotFor('paddy-0')!;
    const events = run(s, 5, (t) => ctx({ farmer: t > 3 ? { x: at.x + 1.5, z: at.z } : FAR }));
    expect(events).toEqual([{ type: 'chased', plotId: 'paddy-0', by: 'farmer' }]);
    expect(run(s, BIRDS.staySec, ctx())).not.toContainEqual({ type: 'ate', plotId: 'paddy-0' });
  });

  it('pulling the tali kaleng chases them off from anywhere', () => {
    const s = createBirdState();
    run(s, BIRDS.rollEverySec + 0.05, ctx());
    const events = run(s, 3, (t) => ctx({ pulled: t > 2 && t < 2.1 }));
    expect(events).toEqual([{ type: 'chased', plotId: 'paddy-0', by: 'rope' }]);
  });

  it('a field worker at work shoos them off after a few seconds', () => {
    const s = createBirdState();
    run(s, BIRDS.rollEverySec + 0.05, ctx());
    const events = run(s, BIRDS.workerShooSec + 0.2, ctx({ workerInField: true }));
    expect(events).toEqual([{ type: 'chased', plotId: 'paddy-0', by: 'worker' }]);
    expect(s.flock?.leftBecause).toBe('worker');
    expect(run(s, BIRDS.staySec, ctx({ workerInField: true }))).toEqual([]);
  });

  it('none at night, in the rain, without ripening rice, near the farmer, or when the roll misses', () => {
    const at = slotFor('paddy-0')!;
    for (const c of [ctx({ hour: 19 }), ctx({ hour: 5 }), ctx({ raining: true }), ctx({ plots: [paddy('paddy-0', NOW)] }), ctx({ farmer: { x: at.x, z: at.z + 2 } }), ctx({ random: () => 0.99 })]) {
      expect(run(createBirdState(), BIRDS.rollEverySec * 3, c)).toEqual([]);
    }
  });

  it('nightfall, a shower or the harvest sends a flock off having eaten nothing', () => {
    for (const later of [ctx({ hour: 18.2 }), ctx({ raining: true }), ctx({ plots: [{ id: 'paddy-0', state: { kind: 'tilled' } }] })]) {
      const s = createBirdState();
      run(s, BIRDS.rollEverySec + 0.05, ctx());
      expect(run(s, BIRDS.staySec + 1, later)).toEqual([]);
      expect(s.flock?.leftBecause ?? 'gone').toBe('gone');
    }
  });

  it('what they eat comes off the harvest: one less each time, at most two, never below one sack', () => {
    const ready = T0 + GROW;
    const plot = paddy('paddy-0');
    const full = harvestPlot(plot, createContainer(20), ready);
    const once = harvestPlot(peckPlot(plot), createContainer(20), ready);
    const thrice = harvestPlot(peckPlot(peckPlot(peckPlot(plot))), createContainer(20), ready);
    if (!full.ok || !once.ok || !thrice.ok) throw new Error('no harvest');
    expect(peckPlot(peckPlot(peckPlot(plot))).state).toMatchObject({ pecked: MAX_PECKED });
    expect(countItem(once.backpack, 'rice')).toBe(countItem(full.backpack, 'rice') - 1);
    expect(once.harvest?.lostToBirds).toBe(1);
    expect(countItem(thrice.backpack, 'rice')).toBe(countItem(full.backpack, 'rice') - MAX_PECKED);
    // Never below one sack.
    const lone = harvestPlot({ id: 'paddy-0', state: { kind: 'planted', cropId: 'rice', plantedAt: T0, wateredAt: null, fertilized: false, pecked: 2 } }, createContainer(20), ready);
    expect(lone.ok && countItem(lone.backpack, 'rice')).toBeGreaterThanOrEqual(1);
    // Seeds back as usual; and the plot is ploughed again, with nothing eaten carried over.
    expect(once.plot.state).toEqual({ kind: 'tilled' });
  });
});
