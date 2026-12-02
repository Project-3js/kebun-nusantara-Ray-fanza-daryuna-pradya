import { describe, expect, it } from 'vitest';
import { CROPS } from '../../src/config/crops';
import { DISCOVERIES } from '../../src/config/exploration';
import { REGIONS } from '../../src/config/regions';
import { regionPreview } from '../../src/game/worldView';
import { createNewGameState } from '../../src/game/state';

const T0 = 1_700_000_000_000;

describe('region gate preview', () => {
  it('shows the real requirements against the player’s level and coins', () => {
    const s = createNewGameState(T0);
    const p = regionPreview(s, 'highland-plantation');
    expect(p.name).toBe('Highland Plantation');
    expect(p.level).toBe(5);
    expect(p.coins).toBe(500);
    expect(p.playerLevel).toBe(1);
    expect(p).toMatchObject({ unlocked: false, levelMet: false, coinsMet: false });
    expect(regionPreview({ ...s, coins: 600 }, 'highland-plantation').coinsMet).toBe(true);
  });

  it('lists exactly the region’s ordinary crops from the crop catalogue', () => {
    for (const r of REGIONS) {
      const expected = CROPS.filter((c) => !c.rare && c.regions.includes(r.id)).map((c) => c.displayName);
      expect(regionPreview(createNewGameState(T0), r.id).crops).toEqual(expected);
    }
  });

  it('lists resources from the world data and never a hidden discovery', () => {
    const s = createNewGameState(T0);
    expect(regionPreview(s, 'highland-plantation').resources).toEqual(['wood (Sumatran pine)', 'fiber (alang-alang, semak liar)', 'wild strawberries']);
    expect(regionPreview(s, 'spice-garden').resources[0]).toBe('wood (Teak, Sengon)');
    expect(regionPreview(s, 'fruit-orchard').resources).toContain('salak under the palms');
    for (const r of REGIONS) {
      const text = regionPreview(s, r.id).resources.join(' ').toLowerCase();
      for (const d of DISCOVERIES) expect(text).not.toContain(d.name.toLowerCase());
    }
  });
});
