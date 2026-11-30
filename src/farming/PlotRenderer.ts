import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { getCrop, type GrowthStage } from '../config/crops';
import { FIELD, type PlotSlot } from '../config/gameConfig';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { buildCropGeometry } from './cropModels';
import type { Plot } from './farming';
import { cropStage } from './growth';

const SIZE = FIELD.plotSize;

function wildPatchGeometry(): THREE.BufferGeometry {
  const rng = createRng(301);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(SIZE, 0.12, SIZE), '#6f9a45', { position: [0, 0.03, 0] }, 0.08, rng)];
  for (let i = 0; i < 14; i++) {
    const x = (rng() - 0.5) * (SIZE - 0.3);
    const z = (rng() - 0.5) * (SIZE - 0.3);
    parts.push(paint(new THREE.ConeGeometry(0.06, 0.28 + rng() * 0.2, 3), rng() > 0.3 ? '#5f9a3c' : '#93b84f', { position: [x, 0.22, z], rotation: [(rng() - 0.5) * 0.4, 0, (rng() - 0.5) * 0.4] }, 0.1, rng));
  }
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.SphereGeometry(0.05, 5, 4), rng() > 0.5 ? '#f2d14c' : '#ffffff', { position: [(rng() - 0.5) * 1.4, 0.2, (rng() - 0.5) * 1.4] }));
  return mergeParts(parts);
}

function tilledGeometry(): THREE.BufferGeometry {
  const rng = createRng(302);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(SIZE, 0.14, SIZE), '#ffffff', { position: [0, 0.04, 0] }, 0.05, rng)];
  for (let i = 0; i < 4; i++) {
    parts.push(paint(new THREE.CylinderGeometry(0.11, 0.13, SIZE - 0.2, 5), '#ffffff', { position: [-0.72 + i * 0.48, 0.11, 0], rotation: [Math.PI / 2, 0, 0], scale: [1, 1, 0.6] }, 0.08, rng));
  }
  return mergeParts(parts);
}

function sparkleGeometry(): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.OctahedronGeometry(0.16, 0), '#ffffff', { scale: [0.7, 1.2, 0.7] }),
    paint(new THREE.OctahedronGeometry(0.07, 0), '#ffffff', { position: [0.25, 0.18, 0] }),
    paint(new THREE.OctahedronGeometry(0.05, 0), '#ffffff', { position: [-0.22, 0.28, 0.05] }),
  ]);
}

interface PlotView {
  slot: PlotSlot;
  group: THREE.Group;
  soil: THREE.Mesh;
  crop: THREE.Mesh;
  sparkle: THREE.Mesh;
  key: string;
  phase: number;
}

/** Renders the field from plot state. It reads state and never changes it. */
export class PlotRenderer {
  readonly group = new THREE.Group();
  private readonly views: PlotView[] = [];
  private readonly focusRing: THREE.Mesh;
  private readonly guide: THREE.Mesh;
  private readonly mats: Record<'dry' | 'wet', THREE.MeshStandardMaterial>;

  private readonly cache: AssetCache;

  constructor(cache: AssetCache, slots: PlotSlot[]) {
    this.cache = cache;
    this.group.name = 'field';
    this.mats = {
      dry: cache.material('soil-dry', () => new THREE.MeshStandardMaterial({ color: '#8a5a32', vertexColors: true, flatShading: true, roughness: 1 })),
      wet: cache.material('soil-wet', () => new THREE.MeshStandardMaterial({ color: '#5a3820', vertexColors: true, flatShading: true, roughness: 0.75 })),
    };
    const sparkleMat = cache.material('sparkle', () => new THREE.MeshStandardMaterial({ color: '#ffd34d', emissive: '#f2a900', emissiveIntensity: 0.9, flatShading: true }));
    slots.forEach((slot, i) => {
      const group = new THREE.Group();
      group.position.set(slot.x, 0, slot.z);
      const soil = new THREE.Mesh(cache.geometry('plot:wild', wildPatchGeometry), cache.lowPoly);
      soil.receiveShadow = true;
      soil.userData.targetId = slot.id;
      const crop = new THREE.Mesh(undefined, cache.lowPoly);
      crop.castShadow = true;
      crop.visible = false;
      crop.userData.targetId = slot.id;
      const sparkle = new THREE.Mesh(cache.geometry('plot:sparkle', sparkleGeometry), sparkleMat);
      sparkle.visible = false;
      group.add(soil, crop, sparkle);
      this.group.add(group);
      this.views.push({ slot, group, soil, crop, sparkle, key: '', phase: i * 0.7 });
    });

    const ringGeo = cache.geometry('plot:focus', () => {
      const g = new THREE.RingGeometry(SIZE * 0.72, SIZE * 0.8, 4, 1);
      g.rotateZ(Math.PI / 4);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    this.focusRing = new THREE.Mesh(ringGeo, cache.material('focus', () => new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.9, depthWrite: false })));
    this.focusRing.visible = false;
    this.focusRing.renderOrder = 2;
    this.group.add(this.focusRing);

    this.guide = new THREE.Mesh(
      cache.geometry('plot:guide', () => mergeParts([paint(new THREE.ConeGeometry(0.28, 0.55, 4), '#ffffff', { rotation: [Math.PI, 0, 0] })])),
      cache.material('guide', () => new THREE.MeshStandardMaterial({ color: '#f2b531', emissive: '#c77d00', emissiveIntensity: 0.6, flatShading: true })),
    );
    this.guide.visible = false;
    this.group.add(this.guide);
  }

  get pickables(): THREE.Object3D[] {
    return this.views.flatMap((v) => [v.soil, v.crop]);
  }

  private visualKey(plot: Plot, now: number): { key: string; stage: GrowthStage | null } {
    const s = plot.state;
    if (s.kind !== 'planted') return { key: s.kind, stage: null };
    const crop = getCrop(s.cropId);
    if (!crop) return { key: 'tilled', stage: null };
    const stage = cropStage(crop, s.plantedAt, now);
    return { key: `${s.cropId}:${stage}:${s.wateredAt !== null ? 'wet' : 'dry'}`, stage };
  }

  /** Updates meshes only for plots whose visual state actually changed. */
  sync(plots: readonly Plot[], now: number): void {
    plots.forEach((plot, i) => {
      const view = this.views[i];
      if (!view) return;
      const { key, stage } = this.visualKey(plot, now);
      if (key === view.key) return;
      view.key = key;
      const s = plot.state;
      if (s.kind === 'wild') {
        view.soil.geometry = this.cache.geometry('plot:wild', wildPatchGeometry);
        view.soil.material = this.cache.lowPoly;
        view.crop.visible = false;
        view.sparkle.visible = false;
        return;
      }
      view.soil.geometry = this.cache.geometry('plot:tilled', tilledGeometry);
      view.soil.material = s.kind === 'planted' && s.wateredAt !== null ? this.mats.wet : this.mats.dry;
      if (s.kind !== 'planted' || !stage) {
        view.crop.visible = false;
        view.sparkle.visible = false;
        return;
      }
      const crop = getCrop(s.cropId)!;
      view.crop.geometry = this.cache.geometry(`crop:${crop.id}:${stage}`, () => buildCropGeometry(crop, stage));
      view.crop.position.y = 0.1;
      view.crop.visible = true;
      view.sparkle.visible = stage === 'ready';
      view.sparkle.userData.baseY = crop.visual.height + 0.5;
      view.sparkle.position.y = crop.visual.height + 0.5;
    });
  }

  setFocus(plotId: string | null): void {
    const view = plotId ? this.views.find((v) => v.slot.id === plotId) : undefined;
    this.focusRing.visible = !!view;
    if (view) this.focusRing.position.set(view.slot.x, 0.14, view.slot.z);
  }

  setGuide(plotId: string | null): void {
    const view = plotId ? this.views.find((v) => v.slot.id === plotId) : undefined;
    this.guide.visible = !!view;
    if (view) this.guide.position.set(view.slot.x, 2.2, view.slot.z);
  }

  animate(time: number): void {
    for (const v of this.views) {
      if (!v.sparkle.visible) continue;
      v.sparkle.rotation.y = time * 1.6 + v.phase;
      v.sparkle.position.y = (v.sparkle.userData.baseY as number) + Math.sin(time * 2.4 + v.phase) * 0.12;
    }
    if (this.focusRing.visible) {
      const s = 1 + Math.sin(time * 4) * 0.025;
      this.focusRing.scale.set(s, 1, s);
    }
    if (this.guide.visible) {
      this.guide.position.y = 2.2 + Math.sin(time * 3) * 0.18;
      this.guide.rotation.y = time * 1.2;
    }
  }
}
