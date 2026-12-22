import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { DAY_MS } from '../../src/config/environment';
import { INTERACTION, plotLayout } from '../../src/config/gameConfig';
import { InteractionSystem, type InteractionTarget } from '../../src/interaction/InteractionSystem';
import { FACILITY_SITES, facilityFront } from '../../src/world/layout';
import { World } from '../../src/world/World';

/** v1.6: villagers gone home can't be focused; a villager beside a building doesn't take its prompt. */
describe('villagers and the prompt', () => {
  const market: InteractionTarget = { id: 'market', kind: 'facility', x: 0, z: -1, reach: 2.2 };

  it('a villager gone home for the night can’t be focused or reached', () => {
    const sari: InteractionTarget = { id: 'npc:bu-sari', kind: 'npc', x: 0, z: -1.5, reach: 2.6, hidden: true };
    const ix = new InteractionSystem([sari], []);
    expect(ix.updateFocus(0, 0, Math.PI)).toBeNull();
    expect(ix.inReach(sari, 0, 0)).toBe(false);
    sari.hidden = false;
    expect(ix.updateFocus(0, 0, Math.PI)).toBe('npc:bu-sari');
  });

  it('standing beside the stall, the stall keeps the prompt; a villager alone still gets it', () => {
    // The farmer faces the stall; a customer stands just to the side, a little nearer.
    const customer: InteractionTarget = { id: 'npc:bu-ratna', kind: 'npc', x: 0.7, z: -0.6, reach: 2.6, bias: 0.3 };
    const ix = new InteractionSystem([market, customer], []);
    expect(ix.updateFocus(0, 0, Math.PI)).toBe('market');
    // Walking past (bias 0.8) even right in front: the stall still.
    customer.x = 0;
    customer.z = -0.9;
    customer.bias = 0.8;
    expect(ix.updateFocus(0, 0, Math.PI)).toBe('market');
    // With nothing else about, the villager.
    const alone = new InteractionSystem([{ ...customer, bias: 0.3 }], []);
    expect(alone.updateFocus(0, 0, Math.PI)).toBe('npc:bu-ratna');
  });
});

/**
 * v1.6.1: over a whole day (with a shower mid-morning), a villager never takes a building's prompt
 * from a farmer standing at it for more than a moment (someone crossing right in front of them).
 * The villagers' targets follow them as Game.updateVillagers has them: walking past, a weaker claim.
 */
describe('a farmer standing at a building all day keeps its prompt', () => {
  const STANDS = {
    // v1.14: behind the stall's counter, where the farmer serves.
    market: { x: -24.6, z: 11.15, facing: Math.PI },
    barn: { x: -8.2, z: 3.2, facing: -Math.PI / 2 },
    'order-board': { x: -6.15, z: -0.9, facing: -Math.PI / 2 },
    'corn-mill': { x: 4.6, z: -4.3, facing: Math.PI },
    'worker-hut': { x: -9.5, z: 12.8, facing: 0 },
  } as const;

  for (const [id, at] of Object.entries(STANDS)) {
    it(`at the ${id}`, () => {
      const world = new World(new AssetCache(), 1);
      const npcs: InteractionTarget[] = world.npcs.snapshot().filter((s) => s.id.startsWith('npc:')).map((s) => ({ id: s.id, kind: 'npc' as const, x: s.x, z: s.z, reach: 2.6 }));
      const targets: InteractionTarget[] = [
        // As Game has them (v1.14: the stall by its middle, from either side).
        ...Object.values(FACILITY_SITES).map((site) => (site.id === 'market' ? { id: site.id, kind: 'facility' as const, x: site.x, z: site.z, reach: 2.6 } : { id: site.id, kind: 'facility' as const, ...facilityFront(site, 0), reach: INTERACTION.facilityReach })),
        ...plotLayout().map((s) => ({ id: s.id, kind: 'plot' as const, x: s.x, z: s.z, reach: INTERACTION.plotReach })),
        ...npcs,
      ];
      const ix = new InteractionSystem(targets, []);
      expect(ix.updateFocus(at.x, at.z, at.facing)).toBe(id);
      const dt = 0.1;
      let now = 3 * DAY_MS;
      let held = 0;
      let longest = { s: 0, who: '', hour: 0 };
      while (now < 4 * DAY_MS) {
        const hour = ((now % DAY_MS) / DAY_MS) * 24;
        world.npcs.update(dt, { now, player: { x: at.x, z: at.z }, colliders: world.npcColliders, bounds: world.bounds, raining: hour > 9 && hour < 10.5, visible: () => true });
        now += dt * 1000;
        for (const t of npcs) {
          const p = world.npcs.positionOf(t.id)!;
          t.x = p.x;
          t.z = p.z;
          t.hidden = !world.npcs.isPresent(t.id);
          t.bias = world.npcs.isWalking(t.id) ? 0.8 : 0.3;
        }
        const focus = ix.updateFocus(at.x, at.z, at.facing);
        held = focus !== id ? held + dt : 0;
        if (held > longest.s) longest = { s: held, who: String(focus), hour };
      }
      expect(longest.s, `${longest.who} at ${longest.hour.toFixed(2)}h`).toBeLessThan(0.35);
    });
  }
});
