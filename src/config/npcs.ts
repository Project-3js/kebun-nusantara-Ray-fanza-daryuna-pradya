import type { RegionId } from './crops';
import type { WorkshopId } from '../world/layout';

export type NpcOpens = 'market' | 'corn-mill' | WorkshopId;

export type HatStyle = 'caping' | 'peci' | 'kerudung' | 'none';

export interface NpcLook {
  skin: string;
  shirt: string;
  sarong: string;
  hat: HatStyle;
  hatColor: string;
}

export type NpcRole = 'merchant' | 'village-head' | 'villager' | 'miller';

export interface NpcDefinition {
  id: string;
  name: string;
  role: NpcRole;
  region: RegionId;
  /** Where the NPC stands, or the first stop of their route. */
  home: { x: number; z: number; facing: number };
  /** Ambient NPCs walk this loop, pausing at each stop. */
  route?: ReadonlyArray<readonly [number, number]>;
  look: NpcLook;
  greetings: readonly string[];
  /** A facility panel this NPC can open (v1.9: the region villagers, their region's workshop). */
  opens?: NpcOpens;
}

export const NPCS: readonly NpcDefinition[] = [
  { id: 'bu-sari', name: 'Bu Sari', role: 'merchant', region: 'tropical-lowland', home: { x: -22.1, z: 8.0, facing: Math.PI }, look: { skin: '#b97f50', shirt: '#b8436b', sarong: '#3c2a52', hat: 'kerudung', hatColor: '#e9b44c' }, greetings: ['Buyers come by my stall all day, Nak.', 'Business is good when the harvest is good.', 'Bring me what you grow and I’ll find a buyer.'], opens: 'market' },
  { id: 'pak-darto', name: 'Pak Darto', role: 'village-head', region: 'tropical-lowland', home: { x: -9.6, z: -6.6, facing: Math.PI * 0.75 }, look: { skin: '#a8724a', shirt: '#f2ead6', sarong: '#5a3a24', hat: 'peci', hatColor: '#1f1a17' }, greetings: ['The village is counting on your farm.', 'Gotong royong: we grow together.', 'Come to me when you’ve done what I asked.'] },
  { id: 'mbok-ijah', name: 'Mbok Ijah', role: 'villager', region: 'tropical-lowland', home: { x: -30.6, z: 9.9, facing: Math.PI }, look: { skin: '#b07a4c', shirt: '#7a5a8f', sarong: '#8a4a2a', hat: 'kerudung', hatColor: '#d9c7a1' }, greetings: ['My warung never closes, but my pantry runs empty!', 'Have you eaten yet?'] },
  { id: 'kang-asep', name: 'Kang Asep', role: 'villager', region: 'tropical-lowland', home: { x: 12, z: -10, facing: 0 }, route: [[12, -10], [16, 2], [12, 10], [-2, 18], [16, 2]], look: { skin: '#9c6a40', shirt: '#3f7f6a', sarong: '#4a3a2a', hat: 'caping', hatColor: '#cfa75a' }, greetings: ['The goats are hungry again.', 'Have you tried foraging up the hillside?'] },
  { id: 'pak-budi', name: 'Pak Budi', role: 'miller', region: 'tropical-lowland', home: { x: 7.2, z: -7.8, facing: -Math.PI / 2 }, look: { skin: '#a5703f', shirt: '#d9c08a', sarong: '#6a4a2a', hat: 'peci', hatColor: '#3a2a1c' }, greetings: ['The stone grinds slow but true.', 'Bring corn, take flour.', 'Bring gabah, take beras.'], opens: 'corn-mill' },
  { id: 'bu-ratna', name: 'Bu Ratna', role: 'villager', region: 'tropical-lowland', home: { x: -20, z: -4, facing: 0 }, route: [[-20, -4], [-14, -2], [-4, -4], [-12, 12], [-20, 6]], look: { skin: '#c08a5c', shirt: '#2f8a8a', sarong: '#a8432f', hat: 'kerudung', hatColor: '#f2b531' }, greetings: ['What a lovely morning for a walk.', 'Your corn looks taller than mine!'] },
  { id: 'pak-made', name: 'Pak Made', role: 'villager', region: 'highland-plantation', home: { x: 6, z: -110, facing: -Math.PI / 2 }, look: { skin: '#a06a3e', shirt: '#f0e6d0', sarong: '#2f4f3a', hat: 'caping', hatColor: '#d8b46a' }, greetings: ['Up here the mist keeps the tea sweet.', 'Selamat pagi from the hills!'], opens: 'tea-house' },
  { id: 'pak-wayan', name: 'Pak Wayan', role: 'villager', region: 'spice-garden', home: { x: -98, z: 12, facing: Math.PI }, look: { skin: '#9a6238', shirt: '#f4f0e6', sarong: '#7a2a2a', hat: 'none', hatColor: '#ffffff' }, greetings: ['Smell that? Cloves drying in the sun.', 'Spices made these islands famous.'], opens: 'spice-shed' },
  { id: 'ci-mei', name: 'Ci Mei', role: 'villager', region: 'fruit-orchard', home: { x: 100, z: 2, facing: Math.PI / 2 }, look: { skin: '#d8a578', shirt: '#c2363a', sarong: '#2a2a3a', hat: 'none', hatColor: '#000000' }, greetings: ['Durian season makes the whole valley smell sweet.', 'My grandfather planted these trees.'], opens: 'fruit-kitchen' },
];

export function getNpc(id: string): NpcDefinition | undefined {
  return NPCS.find((n) => n.id === id);
}
