import type { PanelView } from '../app/uiStore';
import { getItem } from '../config/items';
import { STRUCTURES, getStructure } from '../config/structures';
import { countAcross } from '../inventory/ledger';
import { totalItems } from '../inventory/inventory';
import { ledgerOf } from '../economy/ledgerState';
import { animalOf, animalStatus, houseLevel } from '../livestock/animals';
import { playerLevel } from '../progression/progression';
import { itemsView } from './economyView';
import type { GameState } from './state';
import { t } from '../i18n/i18n';

/** Pure builders for the build menu and placed-structure panels. */

export function buildMenuView(state: GameState): PanelView {
  const level = playerLevel(state);
  return {
    kind: 'build',
    options: STRUCTURES.map((s) => ({
      kind: s.id,
      name: t(s.name),
      ...(s.localName ? { localName: s.localName } : {}),
      category: s.category,
      cost: s.cost,
      size: `${s.w}×${s.d} m`,
      stored: state.storedStructures[s.id] ?? 0,
      unlockLevel: s.unlockLevel,
      locked: s.unlockLevel > level,
      affordable:
        (state.storedStructures[s.id] ?? 0) > 0 ||
        (state.coins >= s.cost && (s.materials ?? []).every((m) => countAcross(ledgerOf(state), m.itemId, ['backpack', 'warehouse']) >= m.quantity)),
      ...(s.materials ? { materials: s.materials.map((m) => `${m.quantity} ${t(getItem(m.itemId)?.name ?? m.itemId).toLowerCase()}`).join(', ') } : {}),
    })),
  };
}

export function structureView(state: GameState, id: string, now: number): PanelView | null {
  const s = state.structures.find((x) => x.id === id);
  const def = s && getStructure(s.kind);
  if (!s || !def) return null;
  const animal = animalOf(s);
  const lvl = s.house ? houseLevel(s) : null;
  return {
    kind: 'structure',
    id,
    name: t(def.name),
    ...(def.localName ? { localName: def.localName } : {}),
    isHouse: !!s.house,
    ...(animal
      ? {
          animalName: t(animal.name),
          animalPrice: animal.price,
          feedName: t(getItem(animal.feed.itemId)?.name ?? animal.feed.itemId),
          feedHave: countAcross(ledgerOf(state), animal.feed.itemId, ['backpack', 'warehouse']),
        }
      : {}),
    animals: (s.house?.animals ?? []).map((_, i) => {
      const st = animalStatus(s, i, now);
      return { status: st.kind, progress: st.kind === 'producing' ? st.progress : st.kind === 'waiting' ? 1 : 0, remainingMs: st.kind === 'producing' ? st.remainingMs : 0 };
    }),
    capacity: lvl?.capacity ?? 0,
    level: s.house?.level ?? 1,
    maxLevel: def.levels?.length ?? 1,
    upgradeCost: lvl?.upgradeCost ?? null,
    storage: s.house ? itemsView(s.house.storage) : [],
    storageUsed: s.house ? totalItems(s.house.storage) : 0,
    storageItems: lvl?.storageItems ?? 0,
    canStore: !s.house || (s.house.animals.length === 0 && s.house.storage.stacks.length === 0 && s.house.level === 1),
  };
}
