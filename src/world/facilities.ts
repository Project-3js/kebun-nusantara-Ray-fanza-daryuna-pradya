import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { sparkleGeometry, sparkleMaterial } from '../rendering/markers';
import type { Collider } from './colliders';
import { FACILITY_SITES, WORKSHOP_IDS, type FacilityId, type FacilitySite, type WorkshopId } from './layout';
import { WORKSHOP_MODELS, WORKSHOP_PLAQUE, WORKSHOP_TOP } from './workshops';
import { groundUnder } from './terrain';
import { BUILDING_INFO, SAMBAL_SITE_SIGN, WORKSHOP_SITE_SIGNS, type BuildingInfo } from '../config/buildingInfo';
import { namePlaque } from '../rendering/signText';
import { Frame, WalkInBuilding, toWorldColliders, type BuildingId, type WalkInDefinition } from './walkIn';
import { BARN_BUILDING, BARN_TOP, BarnContents } from './buildings/barn';
import { MILL_BUILDING, MILL_TOP, MillContents } from './buildings/mill';
import { KITCHEN_BUILDING, KITCHEN_TOP, KitchenContents } from './buildings/kitchen';
import { HUT_BUILDING, HUT_TOP } from './buildings/hut';
import type { BarnStock, MillStock, ShelfItem } from './buildings/stock';

/**
 * The farm's facilities. The market stall and the order board are simple models; since v1.5
 * the barn, the mill, the sambal kitchen and the worker hut are walk-in buildings
 * (walkIn.ts, buildings/*). Models face +z before rotation.
 */

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const THATCH = '#8c5a30';
const BAMBOO = '#c9ad6a';

/** Warung: a market stall with a striped awning and baskets of produce. */
function marketGeometry(): THREE.BufferGeometry {
  const rng = createRng(202);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.BoxGeometry(3.0, 0.9, 1.1), WOOD, { position: [0, 0.45, 0.3] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(3.1, 0.08, 1.2), WOOD_DARK, { position: [0, 0.92, 0.3] }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.06, 0.07, 2.3, 6), BAMBOO, { position: [sx * 1.5, 1.15, sz * 0.9] }));
  }
  const stripes = 7;
  for (let i = 0; i < stripes; i++) {
    parts.push(paint(new THREE.BoxGeometry(3.3 / stripes, 0.05, 2.3), i % 2 ? '#f6ecd3' : '#2f6b3a', { position: [-1.65 + (i + 0.5) * (3.3 / stripes), 2.35, 0.1], rotation: [-0.2, 0, 0] }));
  }
  const goods: Array<[string, number]> = [['#f2c230', -1.0], ['#d2361f', -0.35], ['#e04a2c', 0.3], ['#e3a63a', 0.95]];
  for (const [color, x] of goods) {
    parts.push(paint(new THREE.CylinderGeometry(0.28, 0.22, 0.2, 8), '#b08a4f', { position: [x, 1.05, 0.45] }));
    for (let k = 0; k < 4; k++) parts.push(paint(new THREE.IcosahedronGeometry(0.09, 0), color, { position: [x + (rng() - 0.5) * 0.25, 1.2, 0.45 + (rng() - 0.5) * 0.25] }));
  }
  parts.push(paint(new THREE.BoxGeometry(1.4, 0.38, 0.06), '#f2b531', { position: [0, 2.0, 1.05] }));
  return mergeParts(parts);
}

/**
 * Kios benih (v1.14): a small green kiosk with a tiled roof, open sacks of seed on the counter
 * and packets on the shelves behind; its sign hangs in front of the roof.
 */
function seedShopGeometry(): THREE.BufferGeometry {
  const rng = createRng(1414);
  const parts: THREE.BufferGeometry[] = [];
  const GREEN = '#3f7a52';
  const ROOF = '#a8432f';
  parts.push(paint(new THREE.BoxGeometry(3.2, 0.14, 2.0), WOOD_DARK, { position: [0, 0.07, -0.1] }));
  // Back and side walls, the counter along the front.
  parts.push(paint(new THREE.BoxGeometry(3.2, 2.1, 0.1), GREEN, { position: [0, 1.12, -1.05] }, 0.04, rng));
  for (const sx of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.1, 2.1, 1.5), GREEN, { position: [sx * 1.55, 1.12, -0.35] }, 0.04, rng));
  parts.push(paint(new THREE.BoxGeometry(3.0, 0.92, 0.5), WOOD, { position: [0, 0.6, 0.62] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(3.12, 0.07, 0.62), WOOD_DARK, { position: [0, 1.08, 0.62] }));
  parts.push(paint(new THREE.BoxGeometry(2.9, 0.16, 0.02), '#f2b531', { position: [0, 0.78, 0.88] }));
  // Front posts and the tiled roof, sloping to the back.
  for (const sx of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 6), BAMBOO, { position: [sx * 1.48, 1.2, 0.95] }));
  parts.push(paint(new THREE.BoxGeometry(3.7, 0.1, 2.7), ROOF, { position: [0, 2.42, -0.05], rotation: [-0.16, 0, 0] }, 0.05, rng));
  for (let i = 0; i < 6; i++) parts.push(paint(new THREE.BoxGeometry(3.72, 0.03, 0.05), '#8a3424', { position: [0, 2.49 - i * 0.075, 1.15 - i * 0.44], rotation: [-0.16, 0, 0] }));
  // Open sacks of seed on the counter: corn, chili, rice, beans.
  const seeds: Array<[string, number]> = [['#f2c230', -1.05], ['#c7442e', -0.35], ['#e9dca8', 0.35], ['#6b4a2b', 1.05]];
  for (const [color, x] of seeds) {
    parts.push(paint(new THREE.CylinderGeometry(0.24, 0.27, 0.34, 9), '#c8a46e', { position: [x, 1.28, 0.6] }, 0.06, rng));
    parts.push(paint(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 9), color, { position: [x, 1.45, 0.6] }));
    parts.push(paint(new THREE.TorusGeometry(0.23, 0.035, 4, 9), '#b08a4f', { position: [x, 1.45, 0.6], rotation: [Math.PI / 2, 0, 0] }));
  }
  // Shelves of seed packets on the back wall.
  const packets = ['#e8475f', '#f2c94c', '#6aa64b', '#f28c38', '#4f8fc0', '#d2361f', '#9c6bc4'];
  for (const y of [1.45, 1.9]) {
    parts.push(paint(new THREE.BoxGeometry(2.9, 0.05, 0.3), WOOD_DARK, { position: [0, y, -0.85] }));
    for (let k = 0; k < 11; k++) parts.push(paint(new THREE.BoxGeometry(0.16, 0.24, 0.04), packets[Math.floor(rng() * packets.length)]!, { position: [-1.3 + k * 0.26, y + 0.15, -0.82], rotation: [-0.12, 0, 0] }));
  }
  // A scoop and a little hand scale on the counter.
  parts.push(paint(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 6), '#b8b4a8', { position: [1.4, 1.18, 0.75] }));
  parts.push(paint(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 10), '#b8b4a8', { position: [1.4, 1.26, 0.75] }));
  // The sign board under the roof's front edge.
  parts.push(paint(new THREE.BoxGeometry(1.5, 0.42, 0.06), '#f6ecd3', { position: [0, 2.02, 1.02] }));
  return mergeParts(parts);
}

/** Papan pesanan: a notice board with pinned orders under a little roof. */
function orderBoardGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.08, 0.09, 2.2, 6), WOOD_DARK, { position: [sx * 0.85, 1.1, 0] }));
  parts.push(paint(new THREE.BoxGeometry(1.7, 1.0, 0.08), WOOD, { position: [0, 1.45, 0] }));
  const notes: Array<[number, number, string]> = [[-0.48, 1.62, '#fff7e3'], [0.05, 1.55, '#f6e7c1'], [0.5, 1.66, '#fff7e3'], [-0.3, 1.22, '#f2e3bc'], [0.35, 1.2, '#fff7e3']];
  for (const [x, y, c] of notes) parts.push(paint(new THREE.BoxGeometry(0.34, 0.3, 0.02), c, { position: [x, y, 0.05], rotation: [0, 0, (x * 7) % 0.2 - 0.1] }));
  for (const [x, y] of notes) parts.push(paint(new THREE.SphereGeometry(0.025, 4, 3), '#c7442e', { position: [x, y + 0.12, 0.07] }));
  parts.push(paint(new THREE.ConeGeometry(1.25, 0.45, 4), THATCH, { position: [0, 2.2, 0], rotation: [0, Math.PI / 4, 0], scale: [1, 1, 0.4] }));
  return mergeParts(parts);
}

/** An empty plot pegged out for construction, with a sign. */
function constructionGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.1, 0.6, 0.1), WOOD, { position: [sx * 1.45, 0.3, sz * 1.15] }));
  for (const [ax, az, bx, bz] of [[-1.45, -1.15, 1.45, -1.15], [1.45, -1.15, 1.45, 1.15], [1.45, 1.15, -1.45, 1.15], [-1.45, 1.15, -1.45, -1.15]] as const) {
    const len = Math.hypot(bx - ax, bz - az);
    const g = paint(new THREE.CylinderGeometry(0.015, 0.015, len, 3), '#f2e3bc', { rotation: [Math.PI / 2, 0, 0] });
    g.rotateY(Math.atan2(bx - ax, bz - az));
    g.translate((ax + bx) / 2, 0.45, (az + bz) / 2);
    parts.push(g);
  }
  for (let i = 0; i < 4; i++) parts.push(paint(new THREE.BoxGeometry(2.0, 0.1, 0.28), i % 2 ? WOOD : '#9a6b3c', { position: [-0.3, 0.06 + i * 0.1, -0.4], rotation: [0, i * 0.06, 0] }));
  parts.push(paint(new THREE.BoxGeometry(0.1, 1.4, 0.1), WOOD_DARK, { position: [1.0, 0.7, 1.4] }));
  parts.push(paint(new THREE.BoxGeometry(0.9, 0.5, 0.06), '#f2b531', { position: [1.0, 1.35, 1.44] }));
  return mergeParts(parts);
}

export interface FacilityVisual {
  site: FacilitySite;
  root: THREE.Group;
  /** The mesh the player taps to select this facility. */
  pick: THREE.Mesh;
}

export interface FacilitySet {
  group: THREE.Group;
  /** Colliders of the market stall and the order board (walk-in buildings have their own). */
  colliders: Collider[];
  /**
   * The same for villagers (v1.6): the market's counter and poles only, so Bu Sari can stand
   * behind her counter. The farmer keeps the whole stall as one box, as before.
   */
  npcColliders: Collider[];
  /** Colliders that change: the sambal kitchen's and the workshops' sites before they are built, their walls after. */
  dynamicColliders: readonly Collider[];
  cameraOccluders: THREE.Object3D[];
  visuals: Record<FacilityId, FacilityVisual>;
  /** The buildings the farmer can walk into (v1.5). */
  buildings: WalkInBuilding[];
  setBuilt(id: FacilityId, built: boolean): void;
  setActivity(id: FacilityId, working: boolean, ready: boolean): void;
  /** What the barn holds, the mill's sacks, the kitchen's jars: shown inside them. */
  showBarn(stock: BarnStock): void;
  showMill(stock: MillStock): void;
  showKitchen(items: readonly ShelfItem[]): void;
  /** Whether the mill is running now (for its sound). */
  readonly millWorking: boolean;
  /** Hides the region workshops while the farmer is far from them (behind the hills). */
  updateDetail(x: number, z: number): void;
  update(time: number, dt: number): void;
}

export function buildFacilities(cache: AssetCache): FacilitySet {
  const group = new THREE.Group();
  group.name = 'facilities';
  const mat = cache.lowPoly;
  const visuals = {} as Record<FacilityId, FacilityVisual>;
  const sparkles = new Map<FacilityId, THREE.Mesh>();
  const tops = new Map<FacilityId, number>();
  const working = new Set<FacilityId>();
  const ready = new Set<FacilityId>();

  const sparkleFor = (id: FacilityId, root: THREE.Object3D, top: number): void => {
    const sparkle = new THREE.Mesh(cache.geometry('marker:sparkle', sparkleGeometry), cache.material('sparkle', sparkleMaterial));
    sparkle.visible = false;
    sparkle.name = `sparkle:${id}`;
    sparkle.scale.setScalar(1.6);
    sparkle.position.y = top;
    root.add(sparkle);
    sparkles.set(id, sparkle);
    tops.set(id, top);
  };

  const make = (id: FacilityId, key: string, build: () => THREE.BufferGeometry, top: number): THREE.Mesh => {
    const site = FACILITY_SITES[id];
    const root = new THREE.Group();
    // On the lowest ground under the building (flat on today's farm; correct anywhere).
    root.position.set(site.x, groundUnder(site.x, site.z, Math.max(site.width, site.depth) / 2), site.z);
    root.rotation.y = site.rotY;
    const mesh = new THREE.Mesh(cache.geometry(key, build), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.targetId = id;
    root.add(mesh);
    sparkleFor(id, root, top);
    group.add(root);
    visuals[id] = { site, root, pick: mesh };
    return mesh;
  };

  const buildings: WalkInBuilding[] = [];
  /** A walk-in building takes the place of the facility's model. */
  const walkIn = (id: BuildingId, def: WalkInDefinition, top: number): WalkInBuilding => {
    const site = FACILITY_SITES[id];
    const b = new WalkInBuilding(cache, def, site, groundUnder(site.x, site.z, Math.max(site.width, site.depth) / 2));
    sparkleFor(id, b.root, top);
    group.add(b.root);
    visuals[id] = { site, root: b.root, pick: b.exterior };
    buildings.push(b);
    return b;
  };

  const barn = walkIn('barn', BARN_BUILDING, BARN_TOP);
  const barnContents = new BarnContents(cache);
  barn.detail.add(barnContents.group);
  make('market', 'facility:market', marketGeometry, 3.6);
  make('seed-shop', 'facility:seed-shop', seedShopGeometry, 3.3);
  make('order-board', 'facility:order-board', orderBoardGeometry, 2.9);
  const mill = walkIn('corn-mill', MILL_BUILDING, MILL_TOP);
  const millContents = new MillContents(cache, mill.interior);
  mill.detail.add(millContents.group);
  const kitchen = walkIn('sambal-kitchen', KITCHEN_BUILDING, KITCHEN_TOP);
  const kitchenContents = new KitchenContents(cache);
  kitchen.detail.add(kitchenContents.group);
  const hut = walkIn('worker-hut', HUT_BUILDING, HUT_TOP);
  void hut;

  // Until the kitchen is built, its site is pegged out with a sign.
  const site = new THREE.Mesh(cache.geometry('facility:construction', constructionGeometry), mat);
  site.castShadow = true;
  site.receiveShadow = true;
  site.userData.targetId = 'sambal-kitchen';
  kitchen.root.add(site);
  kitchen.setEnabled(false);
  visuals['sambal-kitchen'].pick = site;

  // Name plaques on each building's front, in model space (the front faces +z), clear of
  // doors, windows and posts; on the walk-in buildings, on the lower wall so they stay when
  // the upper walls fade.
  const plaque = (id: FacilityId, info: BuildingInfo, x: number, y: number, z: number, w: number, h: number): THREE.Group | null => {
    const p = namePlaque(info.name, info.purpose, w, h);
    if (!p) return null;
    p.position.set(x, y, z);
    visuals[id].root.add(p);
    return p;
  };
  plaque('barn', BUILDING_INFO.barn, -1.45, 1.5, 0.315, 0.9, 0.42);
  plaque('market', BUILDING_INFO.market, 0, 2.0, 1.105, 1.36, 0.36);
  plaque('seed-shop', BUILDING_INFO['seed-shop'], 0, 2.02, 1.06, 1.36, 0.36);
  plaque('order-board', BUILDING_INFO['order-board'], 0, 0.7, 0.065, 1.36, 0.28);
  plaque('corn-mill', BUILDING_INFO['corn-mill'], 1.25, 0.74, 1.315, 1.0, 0.3);
  plaque('worker-hut', BUILDING_INFO['worker-hut'], 1.45, 0.8, 1.365, 0.9, 0.24);
  const siteSign = plaque('sambal-kitchen', SAMBAL_SITE_SIGN, 1.0, 1.35, 1.495, 0.86, 0.46);
  const kitchenSign = plaque('sambal-kitchen', BUILDING_INFO['sambal-kitchen'], -1.22, 0.62, 1.365, 0.9, 0.26);
  if (kitchenSign) kitchenSign.visible = false;

  const box = (s: FacilitySite, pad = 0.2): Collider => {
    const sideways = Math.abs(Math.sin(s.rotY)) > 0.7;
    const hw = (sideways ? s.depth : s.width) / 2 + pad;
    const hd = (sideways ? s.width : s.depth) / 2 + pad;
    return { kind: 'box', minX: s.x - hw, maxX: s.x + hw, minZ: s.z - hd, maxZ: s.z + hd };
  };
  const orderBoard: Collider = { kind: 'segment', ax: FACILITY_SITES['order-board'].x, az: FACILITY_SITES['order-board'].z - 0.85, bx: FACILITY_SITES['order-board'].x, bz: FACILITY_SITES['order-board'].z + 0.85, r: 0.15 };
  const seedShop = box(FACILITY_SITES['seed-shop'], 0);
  const colliders: Collider[] = [box(FACILITY_SITES.market, 0), seedShop, orderBoard];
  const m = FACILITY_SITES.market;
  const marketFrame = new Frame(m.x, m.z, 0, m.rotY);
  const npcColliders: Collider[] = [
    ...toWorldColliders(marketFrame, [
      // The counter with its front poles, and the two back poles of the awning.
      { kind: 'box', minX: -1.58, maxX: 1.58, minZ: -0.3, maxZ: 0.97 },
      { kind: 'circle', x: -1.5, z: -0.9, r: 0.08 },
      { kind: 'circle', x: 1.5, z: -0.9, r: 0.08 },
    ]),
    seedShop,
    orderBoard,
  ];
  const siteColliders: Collider[] = [{ kind: 'circle', x: FACILITY_SITES['sambal-kitchen'].x, z: FACILITY_SITES['sambal-kitchen'].z, r: 1.45 }];
  let kitchenBuilt = false;

  // v1.9: the region workshops, simple models like the market, pegged out until built.
  interface Workshop {
    built: THREE.Mesh;
    site: THREE.Mesh;
    builtSign: THREE.Group | null;
    siteSign: THREE.Group | null;
    isBuilt: boolean;
    walls: Collider;
    peg: Collider;
  }
  const workshops = new Map<WorkshopId, Workshop>();
  for (const id of WORKSHOP_IDS) {
    const built = make(id, `facility:${id}`, WORKSHOP_MODELS[id], WORKSHOP_TOP[id]);
    built.visible = false;
    const site = new THREE.Mesh(cache.geometry('facility:construction', constructionGeometry), mat);
    site.castShadow = true;
    site.receiveShadow = true;
    site.userData.targetId = id;
    visuals[id].root.add(site);
    visuals[id].pick = site;
    const [px, py, pz, pw, ph] = WORKSHOP_PLAQUE[id];
    const builtSign = plaque(id, BUILDING_INFO[id], px, py, pz, pw, ph);
    if (builtSign) builtSign.visible = false;
    const siteSign = plaque(id, WORKSHOP_SITE_SIGNS[id], 1.0, 1.35, 1.495, 0.86, 0.46);
    const s = FACILITY_SITES[id];
    workshops.set(id, { built, site, builtSign, siteSign, isBuilt: false, walls: box(s), peg: { kind: 'circle', x: s.x, z: s.z, r: 1.45 } });
  }
  const dynamic = (): Collider[] => [...(kitchenBuilt ? kitchen.colliders : siteColliders), ...[...workshops.values()].map((w) => (w.isBuilt ? w.walls : w.peg))];

  const set: FacilitySet = {
    group,
    colliders,
    npcColliders,
    dynamicColliders: dynamic(),
    cameraOccluders: [],
    visuals,
    buildings,
    millWorking: false,
    setBuilt(id, built) {
      const w = workshops.get(id as WorkshopId);
      if (w) {
        if (built === w.isBuilt) return;
        w.isBuilt = built;
        w.built.visible = built;
        w.site.visible = !built;
        visuals[id].pick = built ? w.built : w.site;
        if (w.builtSign) w.builtSign.visible = built;
        if (w.siteSign) w.siteSign.visible = !built;
        set.dynamicColliders = dynamic();
        return;
      }
      if (id !== 'sambal-kitchen' || built === kitchenBuilt) return;
      kitchenBuilt = built;
      kitchen.setEnabled(built);
      site.visible = !built;
      visuals['sambal-kitchen'].pick = built ? kitchen.exterior : site;
      set.dynamicColliders = dynamic();
      if (siteSign) siteSign.visible = !built;
      if (kitchenSign) kitchenSign.visible = built;
    },
    updateDetail(x, z) {
      for (const id of WORKSHOP_IDS) {
        const s = FACILITY_SITES[id];
        visuals[id].root.visible = Math.hypot(x - s.x, z - s.z) < 90;
      }
    },
    setActivity(id, isWorking, isReady) {
      if (isWorking) working.add(id);
      else working.delete(id);
      if (id === 'corn-mill') {
        millContents.setWorking(isWorking);
        (set as { millWorking: boolean }).millWorking = isWorking;
      }
      if (id === 'sambal-kitchen') kitchenContents.setCooking(isWorking);
      if (isReady) ready.add(id);
      else ready.delete(id);
    },
    showBarn(stock) {
      barnContents.show(stock);
    },
    showMill(stock) {
      millContents.show(stock);
    },
    showKitchen(items) {
      kitchenContents.show(items);
    },
    update(time, dt) {
      millContents.update(time, dt);
      kitchenContents.update(time);
      for (const [id, s] of sparkles) {
        // Hidden while the farmer is inside: it would hang right above them, in the camera's view.
        s.visible = ready.has(id) && !buildings.some((b) => b.id === id && b.isOpen);
        if (!s.visible) continue;
        s.rotation.y = time * 1.6;
        s.position.y = (tops.get(id) ?? 3.6) + Math.sin(time * 2.4) * 0.12;
      }
    },
  };
  return set;
}
