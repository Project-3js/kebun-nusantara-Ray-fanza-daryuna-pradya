import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import type { NpcLook } from '../config/npcs';
import { mergeParts, paint } from '../rendering/geometry';

/**
 * A stylized farmer in a woven caping hat, built from primitives so it can be swapped for
 * a rigged GLB later. Limbs are separate pivots so they can be animated procedurally.
 */

const SKIN = '#c68b59';
const SHIRT = '#2f5d7c';
// SKIN, SHIRT and SARONG are the player’s defaults; buildCharacter shadows them per look.
const SHIRT_TRIM = '#e9d9b0';
const SARONG = '#7a3f2a';
const SARONG_STRIPE = '#c78a3a';
const STRAW = '#ddb86b';
const STRAW_DARK = '#b08a45';
const DARK = '#3a2a1c';

export type ToolVisual = 'none' | 'hoe' | 'can' | 'seeds' | 'fertilizer' | 'axe' | 'sickle' | 'broom' | 'ladle' | 'basket' | 'rod';

/**
 * Things villagers carry besides a tool in the right hand (v1.6): a sack on the shoulder, a
 * banana leaf held over the head against the rain, a bowl of rice in the left hand.
 */
export type CarryVisual = 'none' | 'sack' | 'leaf' | 'bowl';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  toolSocket: THREE.Group;
  tools: Record<Exclude<ToolVisual, 'none'>, THREE.Mesh>;
  /** The tip of the fishing rod (v1.10), where the line hangs from. */
  rodTip: THREE.Object3D;
  /** The rod's top part (v1.11): turning it about x bends the rod towards the water. */
  rodBend: THREE.Group;
  /** Things carried (v1.6), each hidden until used. */
  carries: Record<Exclude<CarryVisual, 'none'>, THREE.Mesh>;
  /** Takes the hat off (for lying in bed) or puts it back on. */
  setHatVisible(visible: boolean): void;
  /** The kind of hat (a caping comes off to eat; a kerudung or peci stays on). */
  hat: NpcLook['hat'];
}

function limb(cache: AssetCache, key: string, build: () => THREE.BufferGeometry, x: number, y: number): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  const mesh = new THREE.Mesh(cache.geometry(key, build), cache.lowPoly);
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

/** The player’s look: indigo shirt, brown sarong and a woven caping. */
export const FARMER_LOOK: NpcLook = { skin: SKIN, shirt: SHIRT, sarong: SARONG, hat: 'caping', hatColor: STRAW };

function hatParts(look: NpcLook): THREE.BufferGeometry[] {
  switch (look.hat) {
    case 'caping':
      return [
        paint(new THREE.ConeGeometry(0.62, 0.3, 14, 1, true), look.hatColor, { position: [0, 0.47, 0] }),
        paint(new THREE.ConeGeometry(0.2, 0.1, 10), STRAW_DARK, { position: [0, 0.58, 0] }),
        paint(new THREE.TorusGeometry(0.42, 0.012, 3, 16), STRAW_DARK, { position: [0, 0.405, 0], rotation: [Math.PI / 2, 0, 0] }),
        paint(new THREE.TorusGeometry(0.24, 0.012, 3, 14), STRAW_DARK, { position: [0, 0.505, 0], rotation: [Math.PI / 2, 0, 0] }),
      ];
    case 'peci':
      return [paint(new THREE.CylinderGeometry(0.17, 0.19, 0.16, 10), look.hatColor, { position: [0, 0.37, -0.01], scale: [1, 1, 0.85] })];
    case 'kerudung':
      return [
        paint(new THREE.IcosahedronGeometry(0.215, 1), look.hatColor, { position: [0, 0.24, -0.02], scale: [1.05, 1.1, 1.02] }),
        paint(new THREE.ConeGeometry(0.3, 0.42, 10, 1, true), look.hatColor, { position: [0, 0.02, -0.01] }),
      ];
    case 'none':
      return [];
  }
}

/**
 * The fishing rod (v1.10): 2 m of bamboo from the hand, tilted forward and up. The butt is at
 * the hand; `split` of the way along, the top part bends (v1.11).
 */
const ROD = { length: 2.0, angle: Math.PI / 2 - 0.6, split: 0.55, butt: [0, -0.05, 0.05] as const, midRadius: 0.026 - 0.014 * 0.55 };
const ROD_DIR = [0, Math.cos(ROD.angle), Math.sin(ROD.angle)] as const;
/** A point `f` of the way along the rod, in the hand's frame. */
function along(f: number): [number, number, number] {
  return [ROD.butt[0], ROD.butt[1] + ROD_DIR[1] * ROD.length * f, ROD.butt[2] + ROD_DIR[2] * ROD.length * f];
}
/** A point `f` of the way along the rod, from the point `origin` of the way along. */
function from(origin: number, f: number): [number, number, number] {
  const a = along(origin);
  const b = along(f);
  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
}

export function buildCharacter(cache: AssetCache, look: NpcLook = FARMER_LOOK, key = 'farmer'): CharacterRig {
  const mat = cache.lowPoly;
  const SKIN = look.skin;
  const SHIRT = look.shirt;
  const SARONG = look.sarong;
  const root = new THREE.Group();
  root.name = 'player';
  const body = new THREE.Group();
  root.add(body);

  const legGeo = (): THREE.BufferGeometry => mergeParts([
    paint(new THREE.CylinderGeometry(0.1, 0.09, 0.55, 6), SARONG, { position: [0, -0.28, 0] }),
    paint(new THREE.BoxGeometry(0.15, 0.08, 0.24), DARK, { position: [0, -0.58, 0.04] }),
  ]);
  const legL = limb(cache, `char:${key}:leg`, legGeo, -0.12, 0.62);
  const legR = limb(cache, `char:${key}:leg`, legGeo, 0.12, 0.62);
  root.add(legL, legR);

  const torso = new THREE.Mesh(cache.geometry(`char:${key}:torso`, () => mergeParts([
    paint(new THREE.CylinderGeometry(0.26, 0.24, 0.32, 8), SARONG, { position: [0, 0.68, 0] }),
    paint(new THREE.CylinderGeometry(0.265, 0.265, 0.06, 8), SARONG_STRIPE, { position: [0, 0.72, 0] }),
    paint(new THREE.CylinderGeometry(0.22, 0.27, 0.5, 8), SHIRT, { position: [0, 1.06, 0] }),
    paint(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 8), SHIRT_TRIM, { position: [0, 1.33, 0.02] }),
    paint(new THREE.BoxGeometry(0.06, 0.32, 0.02), SHIRT_TRIM, { position: [0, 1.1, 0.25] }),
  ])), mat);
  torso.castShadow = true;
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 1.42, 0);
  const headParts = (withHat: boolean): THREE.BufferGeometry => mergeParts([
    paint(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 6), SKIN, { position: [0, 0.02, 0] }),
    paint(new THREE.IcosahedronGeometry(0.19, 1), SKIN, { position: [0, 0.2, 0], scale: [1, 1.05, 0.95] }),
    paint(new THREE.SphereGeometry(0.025, 4, 3), DARK, { position: [-0.07, 0.22, 0.17] }),
    paint(new THREE.SphereGeometry(0.025, 4, 3), DARK, { position: [0.07, 0.22, 0.17] }),
    paint(new THREE.BoxGeometry(0.08, 0.015, 0.02), '#8a4a3a', { position: [0, 0.13, 0.175] }),
    ...(look.hat === 'kerudung' ? [] : [paint(new THREE.IcosahedronGeometry(0.17, 0), DARK, { position: [0, 0.3, -0.04], scale: [1.05, 0.55, 1] })]),
    ...(withHat ? hatParts(look) : []),
  ]);
  const hatted = cache.geometry(`char:${key}:head`, () => headParts(true));
  const headMesh = new THREE.Mesh(hatted, mat);
  headMesh.castShadow = true;
  head.add(headMesh);
  body.add(head);

  const armGeo = (): THREE.BufferGeometry => mergeParts([
    paint(new THREE.CylinderGeometry(0.075, 0.07, 0.3, 6), SHIRT, { position: [0, -0.15, 0] }),
    paint(new THREE.CylinderGeometry(0.06, 0.055, 0.26, 6), SKIN, { position: [0, -0.42, 0] }),
    paint(new THREE.IcosahedronGeometry(0.065, 0), SKIN, { position: [0, -0.58, 0] }),
  ]);
  const armL = limb(cache, `char:${key}:arm`, armGeo, -0.31, 1.28);
  const armR = limb(cache, `char:${key}:arm`, armGeo, 0.31, 1.28);
  armL.rotation.z = 0.08;
  armR.rotation.z = -0.08;
  body.add(armL, armR);

  const toolSocket = new THREE.Group();
  toolSocket.position.set(0, -0.58, 0.02);
  armR.add(toolSocket);

  const toolMesh = (key: string, build: () => THREE.BufferGeometry): THREE.Mesh => {
    const m = new THREE.Mesh(cache.geometry(key, build), mat);
    m.castShadow = true;
    m.visible = false;
    toolSocket.add(m);
    return m;
  };

  const tools = {
    hoe: toolMesh('tool:hoe', () => mergeParts([
      paint(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 5), '#9a6b3c', { position: [0, 0, 0.1], rotation: [Math.PI / 2 - 0.15, 0, 0] }),
      paint(new THREE.BoxGeometry(0.24, 0.03, 0.16), '#7d8a92', { position: [0, -0.1, 0.68], rotation: [0.3, 0, 0] }),
    ])),
    can: toolMesh('tool:can', () => mergeParts([
      paint(new THREE.CylinderGeometry(0.13, 0.15, 0.26, 8), '#3f8f8a', { position: [0, -0.12, 0.08] }),
      paint(new THREE.CylinderGeometry(0.02, 0.035, 0.32, 5), '#3f8f8a', { position: [0, -0.06, 0.3], rotation: [1.0, 0, 0] }),
      paint(new THREE.TorusGeometry(0.09, 0.015, 3, 8, Math.PI), '#2d6c68', { position: [0, 0.01, 0.06], rotation: [0, Math.PI / 2, 0] }),
    ])),
    seeds: toolMesh('tool:seeds', () => mergeParts([
      paint(new THREE.IcosahedronGeometry(0.12, 0), '#d9c08a', { position: [0, -0.08, 0.06], scale: [1, 1.2, 0.8] }),
      paint(new THREE.CylinderGeometry(0.04, 0.06, 0.06, 6), '#a8864f', { position: [0, 0.06, 0.06] }),
    ])),
    fertilizer: toolMesh('tool:fertilizer', () => mergeParts([
      paint(new THREE.BoxGeometry(0.2, 0.26, 0.12), '#6e4a2c', { position: [0, -0.12, 0.08] }),
      paint(new THREE.BoxGeometry(0.21, 0.07, 0.13), '#6aa83e', { position: [0, -0.06, 0.08] }),
    ])),
    axe: toolMesh('tool:axe', () => mergeParts([
      paint(new THREE.CylinderGeometry(0.028, 0.032, 0.95, 6), '#8a5a34', { position: [0, 0, 0.12], rotation: [Math.PI / 2 - 0.15, 0, 0] }),
      paint(new THREE.BoxGeometry(0.05, 0.2, 0.17), '#7d8a92', { position: [0, -0.02, 0.56], rotation: [0.15, 0, 0] }),
      paint(new THREE.BoxGeometry(0.02, 0.22, 0.04), '#c9d2d8', { position: [0, -0.02, 0.65], rotation: [0.15, 0, 0] }),
    ])),
    sickle: toolMesh('tool:sickle', () => mergeParts([
      paint(new THREE.CylinderGeometry(0.025, 0.028, 0.32, 6), '#8a5a34', { position: [0, -0.02, 0.06], rotation: [Math.PI / 2, 0, 0] }),
      paint(new THREE.TorusGeometry(0.14, 0.014, 3, 12, Math.PI * 1.1), '#c9d2d8', { position: [0, 0.02, 0.32], rotation: [0, Math.PI / 2, 0] }),
    ])),
    // v1.6: a sapu lidi (a broom of palm-leaf ribs), a cooking ladle and a woven basket.
    broom: toolMesh('tool:broom', () => mergeParts([
      paint(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), '#b08a45', { position: [0, -0.05, 0.12], rotation: [Math.PI / 2 + 0.9, 0, 0] }),
      paint(new THREE.ConeGeometry(0.16, 0.7, 7, 1, true), '#d8c07a', { position: [0, -0.42, 0.48], rotation: [Math.PI / 2 + 0.9 + Math.PI, 0, 0] }),
      paint(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6), '#8a5a34', { position: [0, -0.2, 0.26], rotation: [Math.PI / 2 + 0.9, 0, 0] }),
    ])),
    ladle: toolMesh('tool:ladle', () => mergeParts([
      paint(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 5), '#8a5a34', { position: [0, -0.04, 0.16], rotation: [Math.PI / 2 + 0.5, 0, 0] }),
      paint(new THREE.BoxGeometry(0.09, 0.015, 0.09), '#9aa3a8', { position: [0, -0.15, 0.32], rotation: [0.5, 0, 0] }),
    ])),
    basket: toolMesh('tool:basket', () => mergeParts([
      paint(new THREE.CylinderGeometry(0.17, 0.13, 0.18, 9, 1, true), '#c9a35a', { position: [0, -0.2, 0.04] }),
      paint(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 9), '#a8864f', { position: [0, -0.29, 0.04] }),
      paint(new THREE.TorusGeometry(0.16, 0.012, 3, 10, Math.PI), '#a8864f', { position: [0, -0.1, 0.04], rotation: [0, Math.PI / 2, 0] }),
      paint(new THREE.IcosahedronGeometry(0.06, 0), '#d2361f', { position: [0.05, -0.12, 0.06] }),
      paint(new THREE.IcosahedronGeometry(0.06, 0), '#f2c230', { position: [-0.05, -0.12, 0.0] }),
      paint(new THREE.IcosahedronGeometry(0.055, 0), '#6aa83e', { position: [0, -0.1, 0.1] }),
    ])),
    // v1.10: a bamboo fishing rod, held forward and up. Its butt is held; the top part bends
    // (v1.11) on a pivot part way along.
    rod: toolMesh('tool:rod', () => mergeParts([
      paint(new THREE.CylinderGeometry(ROD.midRadius, 0.026, ROD.length * ROD.split, 5), '#c9a85a', { position: along(ROD.split / 2), rotation: [ROD.angle, 0, 0] }),
      paint(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), '#6e4a2c', { position: [0, 0.03, 0.1], rotation: [ROD.angle, 0, 0] }),
      paint(new THREE.TorusGeometry(0.05, 0.012, 4, 8), '#9aa3a8', { position: [0, 0.2, 0.33], rotation: [0, Math.PI / 2, 0] }),
    ])),
  };
  const rodBend = new THREE.Group();
  rodBend.position.set(...along(ROD.split));
  const rodTop = new THREE.Mesh(cache.geometry('tool:rod:top', () => mergeParts([
    paint(new THREE.CylinderGeometry(0.012, ROD.midRadius, ROD.length * (1 - ROD.split), 5), '#c9a85a', { position: from(ROD.split, (1 + ROD.split) / 2), rotation: [ROD.angle, 0, 0] }),
  ])), mat);
  rodTop.castShadow = true;
  rodBend.add(rodTop);
  tools.rod.add(rodBend);
  const rodTip = new THREE.Object3D();
  rodTip.position.set(...from(ROD.split, 1));
  rodBend.add(rodTip);

  // The left hand holds a bowl; the shoulder takes a sack; a banana leaf goes over the head.
  const leftSocket = new THREE.Group();
  leftSocket.position.set(0, -0.58, 0.02);
  armL.add(leftSocket);
  const carryMesh = (key: string, parent: THREE.Object3D, build: () => THREE.BufferGeometry): THREE.Mesh => {
    const m = new THREE.Mesh(cache.geometry(key, build), mat);
    m.castShadow = true;
    m.visible = false;
    parent.add(m);
    return m;
  };
  const carries = {
    bowl: carryMesh('carry:bowl', leftSocket, () => mergeParts([
      paint(new THREE.CylinderGeometry(0.11, 0.06, 0.07, 9), '#f6f2e8', { position: [0, -0.02, 0.1] }),
      paint(new THREE.SphereGeometry(0.09, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#fbfaf4', { position: [0, 0.01, 0.1], scale: [1, 0.6, 1] }),
      paint(new THREE.BoxGeometry(0.05, 0.03, 0.04), '#c9822f', { position: [0.04, 0.05, 0.12] }),
    ])),
    sack: carryMesh('carry:sack', body, () => mergeParts([
      paint(new THREE.IcosahedronGeometry(0.2, 1), '#f1ece0', { position: [0.25, 1.48, -0.02], scale: [0.8, 0.68, 1.6] }),
      paint(new THREE.CylinderGeometry(0.04, 0.06, 0.08, 6), '#d9cfb6', { position: [0.25, 1.48, 0.32], rotation: [Math.PI / 2, 0, 0] }),
      paint(new THREE.BoxGeometry(0.02, 0.1, 0.2), '#b8ab8c', { position: [0.25, 1.62, -0.05] }),
    ])),
    leaf: carryMesh('carry:leaf', head, () => mergeParts([
      // A broad leaf over the head (above a peci or a kerudung), held up by its stem.
      paint(new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, 0.55), '#4f9a35', { position: [-0.06, 0.38, 0.02], scale: [1.2, 0.55, 0.78] }),
      paint(new THREE.BoxGeometry(0.03, 0.03, 1.12), '#7fb24a', { position: [-0.06, 0.63, 0.02] }),
      paint(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 5), '#6a8f3a', { position: [-0.22, 0.47, 0.1], rotation: [0, 0, 0.5] }),
    ])),
  };

  const setHatVisible = (visible: boolean): void => {
    headMesh.geometry = visible ? hatted : cache.geometry(`char:${key}:head:bare`, () => headParts(false));
  };

  return { root, body, torso, head, armL, armR, legL, legR, toolSocket, tools, rodTip, rodBend, carries, setHatVisible, hat: look.hat };
}

/** The farmer's woven caping on its own, resting on its brim (for a hat set down). */
export function capingGeometry(): THREE.BufferGeometry {
  return mergeParts(hatParts(FARMER_LOOK).map((g) => g.translate(0, -0.4, 0)));
}
