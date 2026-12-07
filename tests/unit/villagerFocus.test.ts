import { describe, expect, it } from 'vitest';
import { InteractionSystem, type InteractionTarget } from '../../src/interaction/InteractionSystem';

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
