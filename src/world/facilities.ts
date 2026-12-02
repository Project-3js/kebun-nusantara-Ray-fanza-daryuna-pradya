import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { sparkleGeometry, sparkleMaterial } from '../rendering/markers';
import type { Collider } from './colliders';
import { FACILITY_SITES, type FacilityId, type FacilitySite } from './layout';
import { groundUnder } from './terrain';
import { BUILDING_INFO, SAMBAL_SITE_SIGN, type BuildingInfo } from '../config/buildingInfo';
import { namePlaque } from '../rendering/signText';

/** Procedural low-poly models for the Phase 2 facilities. Each faces +z before rotation. */

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const THATCH = '#8c5a30';
const THATCH_LIGHT = '#a8703c';
const BAMBOO = '#c9ad6a';
const STONE = '#a09a8c';

/** Lumbung: a raised rice barn with rat guards and a tall saddle roof. */
function barnGeometry(): THREE.BufferGeometry {
  const rng = createRng(201);
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(paint(new THREE.CylinderGeometry(0.12, 0.14, 1.3, 6), WOOD_DARK, { position: [sx * 1.4, 0.65, sz * 1.0] }));
      parts.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 10), '#6b5a48', { position: [sx * 1.4, 1.15, sz * 1.0] }));
    }
  }
  parts.push(paint(new THREE.BoxGeometry(3.4, 0.16, 2.6), WOOD, { position: [0, 1.3, 0] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(3.0, 1.3, 2.2), '#b98a55', { position: [0, 2.03, 0] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(0.9, 1.0, 0.06), WOOD_DARK, { position: [0, 1.95, 1.12] }));
  // Saddle roof: a stretched triangular prism, flared slightly at the ridge ends.
  const roof = new THREE.CylinderGeometry(1.9, 1.9, 3.9, 3, 1);
  roof.rotateZ(Math.PI / 2);
  parts.push(paint(roof, THATCH, { position: [0, 3.45, 0], scale: [1, 1.15, 0.78] }, 0.06, rng));
  parts.push(paint(new THREE.BoxGeometry(0.16, 0.16, 4.3), WOOD_DARK, { position: [0, 4.95, 0], rotation: [0, Math.PI / 2, 0] }));
  for (let s = 0; s < 3; s++) parts.push(paint(new THREE.BoxGeometry(0.9, 0.1, 0.3), WOOD, { position: [0, 1.15 - s * 0.38, 1.55 + s * 0.3] }));
  return mergeParts(parts);
}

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

function millBodyGeometry(): THREE.BufferGeometry {
  const rng = createRng(204);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.BoxGeometry(2.6, 0.25, 2.3), STONE, { position: [0, 0.12, 0] }, 0.08, rng));
  parts.push(paint(new THREE.BoxGeometry(2.3, 1.8, 2.0), '#d9c08a', { position: [0, 1.15, 0] }, 0.05, rng));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.18, 1.9, 0.18), WOOD_DARK, { position: [sx * 1.1, 1.15, sz * 0.95] }));
  parts.push(paint(new THREE.BoxGeometry(0.85, 1.3, 0.06), WOOD_DARK, { position: [0, 0.9, 1.02] }));
  parts.push(paint(new THREE.ConeGeometry(2.1, 1.3, 4), THATCH_LIGHT, { position: [0, 2.7, 0], rotation: [0, Math.PI / 4, 0], scale: [1.05, 1, 0.95] }, 0.06, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 6), WOOD, { position: [-1.5, 1.2, 0], rotation: [0, 0, Math.PI / 2] }));
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.26, 0), '#e8d7a8', { position: [0.8 - i * 0.45, 0.45, 1.35], scale: [1, 1.2, 0.85] }, 0.1, rng));
  return mergeParts(parts);
}

/** The millstone wheel, a separate mesh so it can turn while the mill works. */
function millWheelGeometry(): THREE.BufferGeometry {
  const rng = createRng(205);
  const wheel = new THREE.CylinderGeometry(0.85, 0.85, 0.32, 12);
  wheel.rotateZ(Math.PI / 2);
  return mergeParts([
    paint(wheel, '#8f897c', undefined, 0.1, rng),
    paint(new THREE.BoxGeometry(0.36, 0.2, 1.6), '#6f6a5f', { position: [0, 0, 0] }),
    paint(new THREE.BoxGeometry(0.36, 1.6, 0.2), '#6f6a5f', { position: [0, 0, 0] }),
  ]);
}

/** Dapur: an open kitchen with a clay stove, a stone cobek and pots. */
function kitchenGeometry(): THREE.BufferGeometry {
  const rng = createRng(206);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.BoxGeometry(3.2, 0.18, 2.6), WOOD, { position: [0, 0.09, 0] }, 0.05, rng));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.08, 0.09, 2.3, 6), BAMBOO, { position: [sx * 1.45, 1.2, sz * 1.15] }));
  parts.push(paint(new THREE.ConeGeometry(2.5, 1.0, 4), THATCH, { position: [0, 2.7, 0], rotation: [0, Math.PI / 4, 0], scale: [1.05, 1, 0.9] }, 0.06, rng));
  // Clay stove (tungku) with two pots.
  parts.push(paint(new THREE.BoxGeometry(1.3, 0.7, 0.8), '#b0623a', { position: [-0.7, 0.53, -0.6] }, 0.06, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.28, 0.22, 0.3, 8), '#5a3a28', { position: [-1.0, 1.02, -0.6] }));
  parts.push(paint(new THREE.CylinderGeometry(0.24, 0.2, 0.26, 8), '#3a2a1c', { position: [-0.4, 1.0, -0.6] }));
  parts.push(paint(new THREE.BoxGeometry(0.4, 0.2, 0.1), '#2a1d14', { position: [-0.7, 0.4, -0.18] }));
  // Work table with the cobek (stone mortar), chilies and tomatoes.
  parts.push(paint(new THREE.BoxGeometry(1.3, 0.08, 0.8), WOOD, { position: [0.75, 0.85, 0.2] }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.07, 0.75, 0.07), WOOD_DARK, { position: [0.75 + sx * 0.55, 0.47, 0.2 + sz * 0.32] }));
  parts.push(paint(new THREE.CylinderGeometry(0.28, 0.2, 0.12, 10), STONE, { position: [0.55, 0.95, 0.2] }));
  parts.push(paint(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 10), '#c7442e', { position: [0.55, 1.01, 0.2] }));
  for (let i = 0; i < 4; i++) parts.push(paint(new THREE.ConeGeometry(0.03, 0.14, 4), '#d2361f', { position: [1.05 + (rng() - 0.5) * 0.3, 0.92, 0.1 + (rng() - 0.5) * 0.3], rotation: [Math.PI / 2, rng() * 6, 0] }));
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.06, 1), '#e04a2c', { position: [1.2, 0.95, 0.3 + i * 0.12] }));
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

/** Rumah pekerja: a bamboo bunkhouse with a bench and hats on pegs. */
function workerHutGeometry(): THREE.BufferGeometry {
  const rng = createRng(207);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.BoxGeometry(3.2, 0.2, 2.6), WOOD, { position: [0, 0.1, 0] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(2.9, 1.8, 2.2), '#d8bf86', { position: [0, 1.1, -0.1] }, 0.05, rng));
  for (let i = -3; i <= 3; i++) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 5), BAMBOO, { position: [i * 0.42, 1.1, 1.02] }));
  parts.push(paint(new THREE.BoxGeometry(0.8, 1.4, 0.06), WOOD_DARK, { position: [0.7, 0.9, 1.05] }));
  parts.push(paint(new THREE.ConeGeometry(2.3, 1.2, 4), THATCH_LIGHT, { position: [0, 2.55, -0.1], rotation: [0, Math.PI / 4, 0], scale: [1.05, 1, 0.9] }, 0.06, rng));
  parts.push(paint(new THREE.BoxGeometry(1.4, 0.1, 0.4), WOOD, { position: [-0.6, 0.5, 1.5] }));
  for (const sx of [-1.2, 0]) parts.push(paint(new THREE.BoxGeometry(0.08, 0.4, 0.3), WOOD_DARK, { position: [sx, 0.3, 1.5] }));
  for (const hx of [-1.0, -0.4]) parts.push(paint(new THREE.ConeGeometry(0.3, 0.16, 10, 1, true), '#ddb86b', { position: [hx, 1.55, 1.12], rotation: [Math.PI / 2, 0, 0] }));
  return mergeParts(parts);
}

function steamGeometry(): THREE.BufferGeometry {
  return mergeParts([paint(new THREE.IcosahedronGeometry(0.16, 0), '#ffffff')]);
}

export interface FacilityVisual {
  site: FacilitySite;
  root: THREE.Group;
  /** The mesh the player taps to select this facility. */
  pick: THREE.Mesh;
}

export interface FacilitySet {
  group: THREE.Group;
  colliders: Collider[];
  cameraOccluders: THREE.Object3D[];
  visuals: Record<FacilityId, FacilityVisual>;
  setBuilt(id: FacilityId, built: boolean): void;
  setActivity(id: FacilityId, working: boolean, ready: boolean): void;
  update(time: number, dt: number): void;
}

export function buildFacilities(cache: AssetCache): FacilitySet {
  const group = new THREE.Group();
  group.name = 'facilities';
  const mat = cache.lowPoly;
  const visuals = {} as Record<FacilityId, FacilityVisual>;
  const sparkles = new Map<FacilityId, THREE.Mesh>();
  const working = new Set<FacilityId>();

  const make = (id: FacilityId, key: string, build: () => THREE.BufferGeometry): THREE.Mesh => {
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
    const sparkle = new THREE.Mesh(cache.geometry('marker:sparkle', sparkleGeometry), cache.material('sparkle', sparkleMaterial));
    sparkle.visible = false;
    sparkle.scale.setScalar(1.6);
    sparkle.position.y = 4;
    root.add(sparkle);
    sparkles.set(id, sparkle);
    group.add(root);
    visuals[id] = { site, root, pick: mesh };
    return mesh;
  };

  const barn = make('barn', 'facility:barn', barnGeometry);
  make('market', 'facility:market', marketGeometry);
  make('order-board', 'facility:order-board', orderBoardGeometry);
  const mill = make('corn-mill', 'facility:corn-mill', millBodyGeometry);
  make('sambal-kitchen', 'facility:construction', constructionGeometry);
  const hut = make('worker-hut', 'facility:worker-hut', workerHutGeometry);

  // Name plaques on each building's front (model space, the front faces +z), placed clear of
  // doors, posts, hanging hats and roof edges for each model.
  const plaque = (id: FacilityId, info: BuildingInfo, x: number, y: number, z: number, w: number, h: number): THREE.Group | null => {
    const p = namePlaque(info.name, info.purpose, w, h);
    if (!p) return null;
    p.position.set(x, y, z);
    visuals[id].root.add(p);
    return p;
  };
  plaque('barn', BUILDING_INFO.barn, -0.97, 2.1, 1.135, 0.9, 0.42);
  plaque('market', BUILDING_INFO.market, 0, 2.0, 1.105, 1.36, 0.36);
  plaque('order-board', BUILDING_INFO['order-board'], 0, 0.7, 0.065, 1.36, 0.28);
  plaque('corn-mill', BUILDING_INFO['corn-mill'], 0, 1.8, 1.03, 1.5, 0.32);
  plaque('worker-hut', BUILDING_INFO['worker-hut'], 0.7, 1.75, 1.1, 0.9, 0.24);
  const siteSign = plaque('sambal-kitchen', SAMBAL_SITE_SIGN, 1.0, 1.35, 1.495, 0.86, 0.46);
  const kitchenSign = plaque('sambal-kitchen', BUILDING_INFO['sambal-kitchen'], 0, 1.95, 1.15, 1.6, 0.32);
  if (kitchenSign) kitchenSign.visible = false;

  const wheel = new THREE.Mesh(cache.geometry('facility:mill-wheel', millWheelGeometry), mat);
  wheel.castShadow = true;
  wheel.position.set(-1.45, 0.95, 0);
  wheel.userData.targetId = 'corn-mill';
  visuals['corn-mill'].root.add(wheel);

  const steamMat = cache.material('steam', () => new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, flatShading: true, depthWrite: false }));
  const steam: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(cache.geometry('facility:steam', steamGeometry), steamMat);
    puff.visible = false;
    visuals['sambal-kitchen'].root.add(puff);
    steam.push(puff);
  }

  const box = (site: FacilitySite, pad = 0.2): Collider => {
    const sideways = Math.abs(Math.sin(site.rotY)) > 0.7;
    const hw = (sideways ? site.depth : site.width) / 2 + pad;
    const hd = (sideways ? site.width : site.depth) / 2 + pad;
    return { kind: 'box', minX: site.x - hw, maxX: site.x + hw, minZ: site.z - hd, maxZ: site.z + hd };
  };
  const colliders: Collider[] = [
    box(FACILITY_SITES.barn),
    box(FACILITY_SITES.market, 0),
    { kind: 'segment', ax: FACILITY_SITES['order-board'].x, az: FACILITY_SITES['order-board'].z - 0.85, bx: FACILITY_SITES['order-board'].x, bz: FACILITY_SITES['order-board'].z + 0.85, r: 0.15 },
    box(FACILITY_SITES['corn-mill']),
    { kind: 'circle', x: FACILITY_SITES['corn-mill'].x - 1.45, z: FACILITY_SITES['corn-mill'].z, r: 0.5 },
    { kind: 'circle', x: FACILITY_SITES['sambal-kitchen'].x, z: FACILITY_SITES['sambal-kitchen'].z, r: 1.45 },
    box(FACILITY_SITES['worker-hut']),
  ];

  return {
    group,
    colliders,
    cameraOccluders: [barn, mill, hut],
    visuals,
    setBuilt(id, built) {
      if (id !== 'sambal-kitchen') return;
      const v = visuals[id];
      v.pick.geometry = built ? cache.geometry('facility:sambal-kitchen', kitchenGeometry) : cache.geometry('facility:construction', constructionGeometry);
      if (siteSign) siteSign.visible = !built;
      if (kitchenSign) kitchenSign.visible = built;
    },
    setActivity(id, isWorking, ready) {
      if (isWorking) working.add(id);
      else working.delete(id);
      const s = sparkles.get(id);
      if (s) s.visible = ready;
    },
    update(time, dt) {
      if (working.has('corn-mill')) wheel.rotation.x += dt * 1.6;
      const cooking = working.has('sambal-kitchen');
      steam.forEach((puff, i) => {
        puff.visible = cooking;
        if (!cooking) return;
        const t = (time * 0.45 + i / steam.length) % 1;
        puff.position.set(-0.9 + Math.sin(t * 6 + i) * 0.15, 1.3 + t * 1.6, -0.6);
        puff.scale.setScalar(0.6 + t * 1.3);
      });
      for (const [id, s] of sparkles) {
        if (!s.visible) continue;
        s.rotation.y = time * 1.6;
        s.position.y = (id === 'barn' ? 5.6 : id === 'order-board' ? 2.9 : 3.6) + Math.sin(time * 2.4) * 0.12;
      }
    },
  };
}
