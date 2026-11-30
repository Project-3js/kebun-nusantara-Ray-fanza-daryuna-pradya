import { describe, expect, it } from 'vitest';
import { CROPS, GROWTH_STAGES, getCrop } from '../../src/config/crops';
import { ITEMS, getItem } from '../../src/config/items';
import { REGIONS } from '../../src/config/regions';

describe('plant catalog', () => {
  it('never includes oil palm', () => {
    const banned = /oil.?palm|kelapa.?sawit|elaeis/i;
    for (const c of CROPS) {
      expect(c.id).not.toMatch(banned);
      expect(c.displayName).not.toMatch(banned);
    }
    for (const i of ITEMS) expect(i.name).not.toMatch(banned);
  });

  it('contains every plant named in the design brief', () => {
    const required = [
      'banana', 'mango', 'durian', 'rambutan', 'mangosteen', 'salak', 'pineapple', 'coconut',
      'coffee', 'cacao', 'tea', 'vanilla',
      'cloves', 'nutmeg', 'ginger', 'turmeric', 'pepper', 'lemongrass',
      'corn', 'cassava', 'chili', 'tomato', 'sweet-potato',
    ];
    for (const id of required) expect(getCrop(id), id).toBeDefined();
  });

  it('has unique ids and valid, positive numbers', () => {
    const ids = new Set(CROPS.map((c) => c.id));
    expect(ids.size).toBe(CROPS.length);
    for (const c of CROPS) {
      expect(c.growthDurationSec).toBeGreaterThan(0);
      expect(c.baseYield).toBeGreaterThan(0);
      expect(c.baseSellPrice).toBeGreaterThan(0);
      expect(c.seedReturn).toBeGreaterThanOrEqual(1);
      expect(c.seed.quantity).toBeGreaterThan(0);
      expect(c.unlockLevel).toBeGreaterThanOrEqual(1);
      const [a, b, d] = c.stageThresholds;
      expect(0 < a && a < b && b < d && d < 1).toBe(true);
    }
  });

  it('references only known regions and has a seed and produce item for every crop', () => {
    const regionIds = new Set(REGIONS.map((r) => r.id));
    for (const c of CROPS) {
      expect(c.regions.length).toBeGreaterThan(0);
      for (const r of c.regions) expect(regionIds.has(r)).toBe(true);
      expect(getItem(c.seed.itemId)?.kind).toBe('seed');
      expect(getItem(c.id)?.kind).toBe('produce');
    }
  });

  it('starts with exactly one unlocked region and configurable unlock costs for the rest', () => {
    expect(REGIONS.filter((r) => r.startUnlocked).map((r) => r.id)).toEqual(['tropical-lowland']);
    for (const r of REGIONS.filter((r) => !r.startUnlocked)) {
      expect(r.unlock.level).toBeGreaterThan(1);
      expect(r.unlock.coins).toBeGreaterThan(0);
    }
  });

  it('defines five growth stages ending in harvest ready', () => {
    expect(GROWTH_STAGES).toEqual(['seed', 'sprout', 'growing', 'mature', 'ready']);
  });
});
