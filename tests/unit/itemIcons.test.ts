import { describe, expect, it } from 'vitest';
import { CROPS } from '../../src/config/crops';
import { ITEMS } from '../../src/config/items';
import { hasItemIcon } from '../../src/ui/itemDrawings';

describe('item pictures (v1.4)', () => {
  it('every item in the game has a picture, so no colour dot is left', () => {
    expect(ITEMS.filter((i) => !hasItemIcon(i.id)).map((i) => i.id)).toEqual([]);
  });

  it('every crop has its harvest drawn, and its seeds or sapling', () => {
    for (const c of CROPS) {
      expect(hasItemIcon(c.id), c.id).toBe(true);
      expect(hasItemIcon(c.seed.itemId), c.seed.itemId).toBe(true);
    }
  });
});
