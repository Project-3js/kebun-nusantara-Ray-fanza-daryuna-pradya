import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { FISHING_SPOTS, getFish, type FishingSpot } from '../config/fishing';
import { mergeParts, paint } from '../rendering/geometry';
import { fishGeometry, fishLength } from './fishModels';

const WOOD = '#9a6b3c';
const WOOD_DARK = '#7a5230';
const BAMBOO = '#c9a85a';

/**
 * The fishing spots (v1.10): a little plank landing on the bank with a bamboo rod rest and a
 * float hanging from it, so the spot reads as a place to fish. And the line, float and fish
 * while the farmer fishes: the float out on the water, the tug (v1.11) with the fish splashing
 * and leaping on the line as it comes in, and the catch held up on the line.
 */
export interface CastView {
  /** The rod's tip, where the line hangs from. */
  tip: THREE.Vector3;
  /** Where the float rests on the water, and the water's edge by the landing (both at the surface). */
  bob: THREE.Vector3;
  shore: THREE.Vector3;
  phase: 'wait' | 'bite' | 'fight' | 'landed';
  /** Play time, for motion. */
  time: number;
  /** While fighting: how far out the fish is (1 at the float), how hard it pulls (0–1). */
  distance: number;
  thrash: number;
  /** The fish on the line, once there is one. */
  fishId: string | null;
  /** Where the camera is: a fish out of the water turns its side to it. */
  eye: THREE.Vector3;
}

export interface FishingView {
  group: THREE.Group;
  /** The landing of each spot, for tapping. */
  markers: ReadonlyMap<string, THREE.Object3D>;
  /** Shows the cast as it is now, or hides it. */
  showCast(cast: CastView | null): void;
  /** The landed fish goes back in the water (with a splash), or into the bag. */
  letGo(kind: 'release' | 'keep', waterY: number): void;
  /** Moves the splashes and a fish let go on; call every frame. */
  tick(dt: number): void;
}

function landingGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) parts.push(paint(new THREE.BoxGeometry(1.15, 0.06, 0.24), i % 2 ? WOOD : WOOD_DARK, { position: [0, 0.1, -0.39 + i * 0.26] }));
  for (const [x, z] of [[-0.5, -0.45], [0.5, -0.45], [-0.5, 0.45], [0.5, 0.45]] as const) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 5), WOOD_DARK, { position: [x, -0.1, z] }));
  // A rod rest: a forked bamboo stick, and a float hanging from a short line.
  parts.push(paint(new THREE.CylinderGeometry(0.03, 0.035, 1.3, 5), BAMBOO, { position: [0.62, 0.55, 0.5], rotation: [0.25, 0, -0.1] }));
  parts.push(paint(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 3), '#e8e8e8', { position: [0.7, 1.0, 0.72] }));
  parts.push(paint(new THREE.SphereGeometry(0.06, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#d63a2a', { position: [0.7, 0.8, 0.72] }));
  parts.push(paint(new THREE.SphereGeometry(0.06, 6, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#f4f1ea', { position: [0.7, 0.8, 0.72] }));
  // A woven fish basket (kepis) by the landing.
  parts.push(paint(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 8, 1), '#c9a35a', { position: [-0.72, 0.15, 0.35] }));
  parts.push(paint(new THREE.CylinderGeometry(0.09, 0.15, 0.1, 8, 1), '#a8864f', { position: [-0.72, 0.35, 0.35] }));
  return mergeParts(parts);
}

/** A fish leaping and a fish held up are shown larger than life, to be seen from the camera. */
const LEAP_SCALE = 1.3;
const HELD_SCALE = 1.6;

/** The turn (about the vertical) that shows a fish's side to an eye. */
function sideOn(eye: THREE.Vector3, at: THREE.Vector3): number {
  return Math.atan2(-(eye.z - at.z), eye.x - at.x);
}

/** Drops of water thrown up by a splash. */
const DROPS = 7;
/** How far below the tip a landed fish hangs, on its short line. */
const HANG = 0.32;

export function buildFishingSpots(cache: AssetCache, heightAt: (x: number, z: number) => number): FishingView {
  const group = new THREE.Group();
  group.name = 'fishing';
  const markers = new Map<string, THREE.Object3D>();
  for (const spot of FISHING_SPOTS) {
    const m = new THREE.Mesh(cache.geometry('fishing:landing', landingGeometry), cache.lowPoly);
    place(m, spot, heightAt);
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = `fishing:${spot.id}`;
    group.add(m);
    markers.set(spot.id, m);
  }

  // The cast: a thin line and a red-and-white float.
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#f2efe6', transparent: true, opacity: 0.85 }));
  line.frustumCulled = false;
  const float = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d63a2a', roughness: 0.6 }));
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.6 }));
  float.add(top, bottom);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 20), ringMat);
  ring.rotation.x = -Math.PI / 2;
  const cast = new THREE.Group();
  cast.add(line, float, ring);
  cast.visible = false;
  group.add(cast);
  const pos = lineGeo.getAttribute('position') as THREE.BufferAttribute;

  // v1.11: the fish itself (leaping in a thrash, then held up), and splashes.
  const fish = new THREE.Mesh(undefined, cache.lowPoly);
  fish.castShadow = true;
  fish.visible = false;
  fish.rotation.order = 'YXZ';
  group.add(fish);
  let fishShown: string | null = null;
  const showFish = (id: string | null): void => {
    const def = id ? getFish(id) : undefined;
    fish.visible = def !== undefined;
    if (!def || fishShown === def.id) return;
    fishShown = def.id;
    fish.geometry = cache.geometry(`fish:${def.id}`, () => fishGeometry(def));
  };
  const dropMat = new THREE.MeshBasicMaterial({ color: '#eef6f8', transparent: true, opacity: 0.85, depthWrite: false });
  const dropGeo = new THREE.SphereGeometry(0.03, 5, 4);
  const drops = Array.from({ length: DROPS }, () => {
    const m = new THREE.Mesh(dropGeo, dropMat);
    m.visible = false;
    group.add(m);
    return { mesh: m, vx: 0, vy: 0, vz: 0, life: 0 };
  });
  const splashRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.17, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
  splashRing.rotation.x = -Math.PI / 2;
  splashRing.visible = false;
  group.add(splashRing);
  let splashAge = 9;
  const splashAt = new THREE.Vector3();
  let lastDropAt = -9;

  const splash = (at: THREE.Vector3, strength: number): void => {
    splashAt.copy(at);
    splashAge = 0;
    splashRing.visible = true;
    for (const d of drops) {
      if (d.life > 0 && Math.random() > 0.4) continue;
      const a = Math.random() * Math.PI * 2;
      const v = (0.5 + Math.random() * 0.8) * strength;
      d.vx = Math.cos(a) * v;
      d.vz = Math.sin(a) * v;
      d.vy = (1.4 + Math.random() * 1.2) * strength;
      d.life = 0.7;
      d.mesh.position.copy(at);
      d.mesh.visible = true;
    }
  };

  // A fish let go: it drops into the water, or is put away into the bag (it simply goes).
  let falling: { y: number; vy: number; water: number; spin: number } | null = null;
  const fishAt = new THREE.Vector3();
  const hook = new THREE.Vector3();
  const side = new THREE.Vector3();

  return {
    group,
    markers,
    showCast(c) {
      cast.visible = c !== null;
      if (!c) {
        if (!falling) showFish(null);
        return;
      }
      if (c.phase === 'wait' || c.phase === 'bite') {
        showFish(null);
        // The float rides the water; on a bite it ducks under and comes up again.
        const biting = c.phase === 'bite';
        const dip = biting ? -0.06 - 0.05 * Math.abs(Math.sin(c.time * 11)) : Math.sin(c.time * 2.2) * 0.012;
        float.visible = true;
        float.position.set(c.bob.x, c.bob.y + 0.03 + dip, c.bob.z);
        ring.visible = true;
        ring.position.set(c.bob.x, c.bob.y + 0.012, c.bob.z);
        const grow = biting ? (c.time * 2.5) % 1 : (c.time * 0.6) % 1;
        ring.scale.setScalar(0.6 + grow * (biting ? 2.4 : 1.2));
        ringMat.opacity = (1 - grow) * (biting ? 0.75 : 0.3);
        pos.setXYZ(0, c.tip.x, c.tip.y, c.tip.z);
        pos.setXYZ(1, float.position.x, float.position.y + 0.07, float.position.z);
        pos.needsUpdate = true;
        return;
      }
      if (c.phase === 'fight') {
        // The fish, out on the line between the float's place and the landing, weaving from side
        // to side; harder and with splashes when it thrashes, leaping clear now and then.
        side.set(c.bob.z - c.shore.z, 0, -(c.bob.x - c.shore.x)).normalize();
        const weave = Math.sin(c.time * (2.4 + c.thrash * 5)) * (0.12 + 0.28 * c.thrash) * Math.min(1, c.distance * 3);
        fishAt.lerpVectors(c.shore, c.bob, c.distance).addScaledVector(side, weave);
        const leap = c.thrash > 0.25 ? Math.max(0, Math.sin(c.time * 6.5)) * 0.42 * c.thrash : 0;
        float.visible = true;
        float.position.set(fishAt.x, fishAt.y - 0.02 - 0.05 * c.thrash, fishAt.z);
        ring.visible = true;
        ring.position.set(fishAt.x, fishAt.y + 0.012, fishAt.z);
        const grow = (c.time * (1.2 + c.thrash * 2.5)) % 1;
        ring.scale.setScalar(0.5 + grow * (1 + c.thrash * 1.6));
        ringMat.opacity = (1 - grow) * (0.35 + 0.5 * c.thrash);
        if (leap > 0.03) {
          showFish(c.fishId);
          const def = c.fishId ? getFish(c.fishId) : undefined;
          const len = (def ? fishLength(def) : 0.4) * LEAP_SCALE;
          // Leaping clear side-on to the camera, arched and wriggling, centred on the line.
          const yaw = sideOn(c.eye, fishAt) + Math.PI / 2;
          fish.scale.setScalar(LEAP_SCALE);
          fish.position.set(fishAt.x + Math.sin(yaw) * len * 0.5, fishAt.y + leap - 0.05, fishAt.z + Math.cos(yaw) * len * 0.5);
          fish.rotation.set(-0.35 + Math.sin(c.time * 6.5) * 0.7, yaw + Math.sin(c.time * 13) * 0.25, 0);
        } else if (!falling) showFish(null);
        if (c.thrash > 0.3 && c.time - lastDropAt > 0.28) {
          lastDropAt = c.time;
          splash(fishAt, 0.6 + 0.6 * c.thrash);
        }
        pos.setXYZ(0, c.tip.x, c.tip.y, c.tip.z);
        pos.setXYZ(1, fishAt.x, fishAt.y + (leap > 0.02 ? leap - 0.06 : 0.02), fishAt.z);
        pos.needsUpdate = true;
        return;
      }
      // Landed: held up on a short line under the rod's tip, swinging and wriggling, its side
      // turned to the camera and a little larger than life, so it is seen.
      float.visible = false;
      ring.visible = false;
      showFish(c.fishId);
      hook.set(c.tip.x + Math.sin(c.time * 2.6) * 0.05, c.tip.y - HANG, c.tip.z + Math.cos(c.time * 2.1) * 0.03);
      fish.position.copy(hook);
      fish.scale.setScalar(HELD_SCALE);
      // Head up (built along -z from the head), turning a little on the line.
      fish.rotation.set(-Math.PI / 2 + Math.sin(c.time * 9) * 0.12, sideOn(c.eye, hook) + Math.sin(c.time * 1.3) * 0.35, Math.sin(c.time * 7) * 0.18);
      pos.setXYZ(0, c.tip.x, c.tip.y, c.tip.z);
      pos.setXYZ(1, hook.x, hook.y, hook.z);
      pos.needsUpdate = true;
    },
    letGo(kind, waterY) {
      if (!fish.visible) return;
      if (kind === 'keep') {
        showFish(null);
        return;
      }
      falling = { y: fish.position.y, vy: 0.6, water: waterY, spin: 0 };
    },
    tick(dt) {
      if (falling) {
        falling.vy -= 9 * dt;
        falling.y += falling.vy * dt;
        falling.spin += dt * 6;
        fish.position.y = falling.y;
        fish.rotation.x = -Math.PI / 2 + falling.spin;
        if (falling.y <= falling.water) {
          fishAt.set(fish.position.x, falling.water, fish.position.z);
          splash(fishAt, 1.1);
          falling = null;
          showFish(null);
        }
      }
      for (const d of drops) {
        if (d.life <= 0) continue;
        d.life -= dt;
        d.vy -= 9 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        if (d.life <= 0 || d.mesh.position.y < splashAt.y - 0.05) {
          d.life = 0;
          d.mesh.visible = false;
        }
      }
      if (splashAge < 0.8) {
        splashAge += dt;
        const k = Math.min(1, splashAge / 0.8);
        splashRing.position.set(splashAt.x, splashAt.y + 0.014, splashAt.z);
        splashRing.scale.setScalar(0.6 + k * 2.6);
        (splashRing.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.7;
        if (k >= 1) splashRing.visible = false;
      }
    },
  };
}

/** The landing sits on the bank, its long side to the water. */
function place(m: THREE.Object3D, spot: FishingSpot, heightAt: (x: number, z: number) => number): void {
  const yaw = Math.atan2(spot.bob.x - spot.stand.x, spot.bob.z - spot.stand.z);
  m.position.set(spot.stand.x, heightAt(spot.stand.x, spot.stand.z) - 0.12, spot.stand.z);
  m.rotation.y = yaw + Math.PI / 2;
}
