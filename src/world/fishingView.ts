import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { FISHING_SPOTS, type FishingSpot } from '../config/fishing';
import { mergeParts, paint } from '../rendering/geometry';

const WOOD = '#9a6b3c';
const WOOD_DARK = '#7a5230';
const BAMBOO = '#c9a85a';

/**
 * The fishing spots (v1.10): a little plank landing on the bank with a bamboo rod rest and a
 * float hanging from it, so the spot reads as a place to fish. And the line and float while the
 * farmer fishes.
 */
export interface FishingView {
  group: THREE.Group;
  /** The landing of each spot, for tapping. */
  markers: ReadonlyMap<string, THREE.Object3D>;
  /** The line from the rod's tip to the float, the float on the water, a ring when it bobs. */
  showCast(cast: { tip: THREE.Vector3; bob: THREE.Vector3; biting: boolean; time: number } | null): void;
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
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  const cast = new THREE.Group();
  cast.add(line, float, ring);
  cast.visible = false;
  group.add(cast);
  const pos = lineGeo.getAttribute('position') as THREE.BufferAttribute;

  return {
    group,
    markers,
    showCast(c) {
      cast.visible = c !== null;
      if (!c) return;
      // The float rides the water; on a bite it ducks under and comes up again.
      const dip = c.biting ? -0.06 - 0.05 * Math.abs(Math.sin(c.time * 11)) : Math.sin(c.time * 2.2) * 0.012;
      float.position.set(c.bob.x, c.bob.y + 0.03 + dip, c.bob.z);
      ring.position.set(c.bob.x, c.bob.y + 0.012, c.bob.z);
      const grow = c.biting ? (c.time * 2.5) % 1 : (c.time * 0.6) % 1;
      ring.scale.setScalar(0.6 + grow * (c.biting ? 2.4 : 1.2));
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - grow) * (c.biting ? 0.75 : 0.3);
      pos.setXYZ(0, c.tip.x, c.tip.y, c.tip.z);
      pos.setXYZ(1, float.position.x, float.position.y + 0.07, float.position.z);
      pos.needsUpdate = true;
    },
  };
}

/** The landing sits on the bank, its long side to the water. */
function place(m: THREE.Object3D, spot: FishingSpot, heightAt: (x: number, z: number) => number): void {
  const yaw = Math.atan2(spot.bob.x - spot.stand.x, spot.bob.z - spot.stand.z);
  m.position.set(spot.stand.x, heightAt(spot.stand.x, spot.stand.z) - 0.12, spot.stand.z);
  m.rotation.y = yaw + Math.PI / 2;
}
