import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { xpForLevel } from '../../src/config/progression';
import { getStructure } from '../../src/config/structures';
import { createNewGameState, type GameState } from '../../src/game/state';
import { buyAnimal } from '../../src/livestock/animals';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, checksumOf } from '../../src/persistence/schema';
import { centreOf, footprint, placeStructure, validatePlacement } from '../../src/structures/placement';
import { MARKET_SQUARE, insideMarketSquare } from '../../src/world/layout';

const T0 = 1_700_000_000_000;

function must(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

/**
 * A v1.13 farm (schema 14) with things built where v1.14 puts the market square and the
 * workers' hut: a chicken coop with two hens, a bench on the square, a bench where the hut now
 * stands, and a bench out of the way. They are placed where v1.13 allowed them and then moved
 * there, as v1.13's rules allowed (v1.14's no longer do).
 */
function v113Farm(): GameState {
  let s: GameState = { ...createNewGameState(T0), coins: 5000, xp: xpForLevel(4), levelRewardsClaimed: 4 };
  s = must(placeStructure(s, 'chicken-coop', 24, -10, 0));
  s = must(buyAnimal(s, s.structures[0]!.id));
  s = must(buyAnimal(s, s.structures[0]!.id));
  s = must(placeStructure(s, 'bench', 28, -10, 0));
  s = must(placeStructure(s, 'bench', 28, -6, 0));
  s = must(placeStructure(s, 'bench', 28, -3, 0));
  const [coop, square, hut, away] = s.structures as [GameState['structures'][number], ...GameState['structures']];
  const moved = [
    { ...coop, gx: -27, gz: 5 },
    { ...square!, gx: -23, gz: 3 },
    { ...hut!, gx: -10, gz: 14 },
    { ...away!, gx: -12, gz: 20 },
  ];
  return { ...s, structures: moved };
}

describe('v1.13 → v1.14 (schema 15: the market square by the west gapura)', () => {
  it('is schema 15', () => {
    expect(SCHEMA_VERSION).toBe(15);
  });

  it('moves an animal house off the square with its animals, puts away what is in the way, keeps the rest', async () => {
    const old = v113Farm();
    const m = new SaveManager({ factory: new IDBFactory(), dbName: 'v114' });
    await m.writeRecord({ slot: 'main', schemaVersion: 14, appVersion: '1.13.0', savedAt: T0, checksum: checksumOf(old), data: old });
    const loaded = await m.load();
    m.close();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    const s = loaded.state;

    const [coop, square, hut, away] = old.structures;
    const coopNow = s.structures.find((x) => x.id === coop!.id);
    expect(coopNow).toBeDefined();
    expect(coopNow!.house!.animals).toHaveLength(2);
    expect(coopNow!.gx !== coop!.gx || coopNow!.gz !== coop!.gz).toBe(true);
    const c = centreOf(footprint(getStructure('chicken-coop')!, coopNow!.gx, coopNow!.gz, coopNow!.rot));
    expect(insideMarketSquare(c.x, c.z)).toBe(false);
    expect(validatePlacement(s, 'chicken-coop', coopNow!.gx, coopNow!.gz, coopNow!.rot, { ignoreId: coopNow!.id }).ok).toBe(true);

    expect(s.structures.some((x) => x.id === square!.id)).toBe(false);
    expect(s.structures.some((x) => x.id === hut!.id)).toBe(false);
    expect(s.storedStructures.bench).toBe(2);
    expect(s.structures.find((x) => x.id === away!.id)).toEqual(away);

    // The coins, the animals and everything else are untouched.
    expect(s.coins).toBe(old.coins);
    expect(s.xp).toBe(old.xp);
  });

  it('nothing new can be built on the square', () => {
    const s: GameState = { ...createNewGameState(T0), coins: 5000, xp: xpForLevel(4), levelRewardsClaimed: 4 };
    for (let x = Math.ceil(MARKET_SQUARE.minX); x < MARKET_SQUARE.maxX - 1; x += 3) {
      for (let z = Math.ceil(MARKET_SQUARE.minZ); z < MARKET_SQUARE.maxZ - 1; z += 3) {
        expect(validatePlacement(s, 'torch', x, z, 0).ok).toBe(false);
      }
    }
  });
});
