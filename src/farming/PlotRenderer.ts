import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { getCrop, type GrowthStage } from '../config/crops';
import { FIELD, type PlotSlot } from '../config/gameConfig';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { sparkleGeometry, sparkleMaterial } from '../rendering/markers';
import { buildCropGeometry } from './cropModels';
import { isWatered, ploughedPaddyFlooded, plotStage, type Plot } from './farming';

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

function treeWildGeometry(): THREE.BufferGeometry {
  const rng = createRng(303);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.CylinderGeometry(1.2, 1.3, 0.14, 12), '#6f9a45', { position: [0, 0.03, 0] }, 0.08, rng)];
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * 1.0;
    parts.push(paint(new THREE.ConeGeometry(0.06, 0.3 + rng() * 0.2, 3), '#5f9a3c', { position: [Math.cos(a) * r, 0.2, Math.sin(a) * r] }, 0.1, rng));
  }
  parts.push(paint(new THREE.BoxGeometry(0.06, 0.6, 0.06), '#7a5230', { position: [0.9, 0.3, 0.9] }));
  return mergeParts(parts);
}

function treeTilledGeometry(): THREE.BufferGeometry {
  const rng = createRng(304);
  return mergeParts([
    paint(new THREE.CylinderGeometry(1.15, 1.25, 0.16, 12), '#ffffff', { position: [0, 0.04, 0] }, 0.05, rng),
    paint(new THREE.TorusGeometry(0.75, 0.14, 4, 12), '#ffffff', { position: [0, 0.13, 0], rotation: [Math.PI / 2, 0, 0] }, 0.08, rng),
  ]);
}

function tilledGeometry(): THREE.BufferGeometry {
  const rng = createRng(302);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(SIZE, 0.14, SIZE), '#ffffff', { position: [0, 0.04, 0] }, 0.05, rng)];
  for (let i = 0; i < 4; i++) {
    parts.push(paint(new THREE.CylinderGeometry(0.11, 0.13, SIZE - 0.2, 5), '#ffffff', { position: [-0.72 + i * 0.48, 0.11, 0], rotation: [Math.PI / 2, 0, 0], scale: [1, 1, 0.6] }, 0.08, rng));
  }
  return mergeParts(parts);
}

/** A fallow paddy (v1.4): grass and weeds with puddles left from the rains (dried up in the dry season). */
function paddyWildGeometry(puddles = true): THREE.BufferGeometry {
  const rng = createRng(305);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(SIZE, 0.08, SIZE), '#7d9a4a', { position: [0, -0.02, 0] }, 0.08, rng)];
  for (let i = 0; i < 16; i++) {
    const x = (rng() - 0.5) * (SIZE - 0.3);
    const z = (rng() - 0.5) * (SIZE - 0.3);
    parts.push(paint(new THREE.ConeGeometry(0.05, 0.24 + rng() * 0.2, 3), rng() > 0.4 ? '#6a9a3e' : '#9ab850', { position: [x, 0.14, z], rotation: [(rng() - 0.5) * 0.4, 0, (rng() - 0.5) * 0.4] }, 0.1, rng));
  }
  for (let i = 0; i < 3; i++) {
    const p = paint(new THREE.CylinderGeometry(0.22 + rng() * 0.12, 0.22, 0.02, 7), puddles ? '#5f9fb8' : '#8f7a52', { position: [(rng() - 0.5) * 1.2, 0.035, (rng() - 0.5) * 1.2] });
    parts.push(p);
  }
  return mergeParts(parts);
}

/** A ploughed paddy in the dry season (v1.7): clods of drying mud in furrows, last crop's stubble. */
function paddyPloughedDryGeometry(): THREE.BufferGeometry {
  const rng = createRng(308);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(SIZE, 0.08, SIZE), '#7a5a38', { position: [0, -0.02, 0] }, 0.06, rng)];
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.BoxGeometry(SIZE - 0.16, 0.05, 0.16), '#86653f', { position: [0, 0.035, -0.74 + i * 0.37] }, 0.1, rng));
  for (let i = 0; i < 14; i++) parts.push(paint(new THREE.BoxGeometry(0.1, 0.05, 0.08), '#6c4e30', { position: [(rng() - 0.5) * 1.6, 0.06, (rng() - 0.5) * 1.6], rotation: [0, rng() * Math.PI, 0] }, 0.1, rng));
  for (let i = 0; i < 16; i++) parts.push(paint(new THREE.ConeGeometry(0.02, 0.1, 3), '#c8b070', { position: [-0.69 + (i % 4) * 0.46, 0.09, -0.69 + Math.floor(i / 4) * 0.46] }, 0.15, rng));
  return mergeParts(parts);
}

/**
 * Rice sways in the wind (v1.7): the plants lean with height, in a slow wave across the paddies.
 * The low-poly material with a small change to its vertex shader.
 */
function riceMaterial(time: { value: number }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTime = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSwayTime;').replace(
      '#include <begin_vertex>',
      [
        '#include <begin_vertex>',
        'vec4 swayAt = modelMatrix * vec4(transformed, 1.0);',
        'float swayH = max(transformed.y, 0.0);',
        'transformed.x += sin(uSwayTime * 1.6 + swayAt.x * 0.9 + swayAt.z * 0.6) * 0.07 * swayH * swayH;',
        'transformed.z += cos(uSwayTime * 1.25 + swayAt.x * 0.5 + swayAt.z * 0.8) * 0.05 * swayH * swayH;',
      ].join('\n'),
    );
  };
  mat.customProgramCacheKey = () => 'rice-sway';
  return mat;
}

/** A ploughed paddy: soft dark mud, under water while flooded. */
function paddyMudGeometry(): THREE.BufferGeometry {
  const rng = createRng(306);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(SIZE, 0.08, SIZE), '#4f3420', { position: [0, -0.02, 0] }, 0.06, rng)];
  for (let i = 0; i < 4; i++) parts.push(paint(new THREE.BoxGeometry(SIZE - 0.2, 0.03, 0.12), '#5d3e26', { position: [0, 0.03, -0.69 + i * 0.46] }, 0.06, rng));
  return mergeParts(parts);
}

/** Drained before the harvest, as farmers do: the mud dries lighter and cracks. */
function paddyDryGeometry(): THREE.BufferGeometry {
  const rng = createRng(307);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(SIZE, 0.08, SIZE), '#8a6a44', { position: [0, -0.02, 0] }, 0.06, rng)];
  for (let i = 0; i < 6; i++) {
    parts.push(paint(new THREE.BoxGeometry(0.5 + rng() * 0.6, 0.012, 0.03), '#5a4028', { position: [(rng() - 0.5) * 1.4, 0.026, (rng() - 0.5) * 1.4], rotation: [0, rng() * Math.PI, 0] }));
  }
  return mergeParts(parts);
}

interface PlotView {
  slot: PlotSlot;
  group: THREE.Group;
  soil: THREE.Mesh;
  crop: THREE.Mesh;
  sparkle: THREE.Mesh;
  /** The standing water of a paddy (v1.4); absent for other plots. */
  water: THREE.Mesh | null;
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
  private readonly paddyWater: THREE.BufferGeometry;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly riceMat: THREE.MeshStandardMaterial;
  /** When the pump last ran (v1.7): ploughed paddies stand under water for a while after. */
  private pumpedAt: number | null = null;
  private readonly swayTime = { value: 0 };

  constructor(cache: AssetCache, slots: PlotSlot[], heightAt: (x: number, z: number) => number = () => 0) {
    this.cache = cache;
    this.paddyWater = cache.geometry('plot:paddy-water', () => new THREE.PlaneGeometry(SIZE - 0.04, SIZE - 0.04).rotateX(-Math.PI / 2));
    // Muddy water reflecting the sky: lighter and greener than the pond.
    this.waterMat = cache.material('paddy-water', () => new THREE.MeshStandardMaterial({ color: '#86b4ae', roughness: 0.12, metalness: 0.12, transparent: true, opacity: 0.7, depthWrite: false }));
    this.riceMat = cache.material('rice-sway', () => riceMaterial(this.swayTime));
    this.swayTime = (this.riceMat.userData.swayTime as { value: number } | undefined) ?? this.swayTime;
    this.riceMat.userData.swayTime = this.swayTime;
    this.group.name = 'field';
    this.mats = {
      dry: cache.material('soil-dry', () => new THREE.MeshStandardMaterial({ color: '#8a5a32', vertexColors: true, flatShading: true, roughness: 1 })),
      wet: cache.material('soil-wet', () => new THREE.MeshStandardMaterial({ color: '#5a3820', vertexColors: true, flatShading: true, roughness: 0.75 })),
    };
    const sparkleMat = cache.material('sparkle', sparkleMaterial);
    slots.forEach((slot, i) => {
      const group = new THREE.Group();
      group.position.set(slot.x, heightAt(slot.x, slot.z), slot.z);
      const soil = new THREE.Mesh(this.wildGeometry(slot), cache.lowPoly);
      soil.receiveShadow = true;
      soil.userData.targetId = slot.id;
      const crop = new THREE.Mesh(undefined, cache.lowPoly);
      crop.castShadow = true;
      crop.visible = false;
      crop.userData.targetId = slot.id;
      const sparkle = new THREE.Mesh(cache.geometry('marker:sparkle', sparkleGeometry), sparkleMat);
      sparkle.visible = false;
      group.add(soil, crop, sparkle);
      let water: THREE.Mesh | null = null;
      if (slot.type === 'paddy') {
        water = new THREE.Mesh(this.paddyWater, this.waterMat);
        water.position.y = 0.06;
        water.visible = false;
        water.renderOrder = 1;
        water.userData.targetId = slot.id;
        group.add(water);
      }
      this.group.add(group);
      this.views.push({ slot, group, soil, crop, sparkle, water, key: '', phase: i * 0.7 });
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

  private wildGeometry(slot: PlotSlot, wet = true): THREE.BufferGeometry {
    if (slot.type === 'paddy') return wet ? this.cache.geometry('plot:paddy-wild', () => paddyWildGeometry(true)) : this.cache.geometry('plot:paddy-wild-dry', () => paddyWildGeometry(false));
    return slot.type === 'orchard' ? this.cache.geometry('plot:tree-wild', treeWildGeometry) : this.cache.geometry('plot:wild', wildPatchGeometry);
  }

  private tilledGeometry(slot: PlotSlot): THREE.BufferGeometry {
    if (slot.type === 'paddy') return this.cache.geometry('plot:paddy-mud', paddyMudGeometry);
    return slot.type === 'orchard' ? this.cache.geometry('plot:tree-tilled', treeTilledGeometry) : this.cache.geometry('plot:tilled', tilledGeometry);
  }

  get pickables(): THREE.Object3D[] {
    return this.views.flatMap((v) => (v.water ? [v.soil, v.crop, v.water] : [v.soil, v.crop]));
  }

  private visualKey(plot: Plot, slot: PlotSlot, now: number): { key: string; stage: GrowthStage | null } {
    const s = plot.state;
    // Paddies look different with the season (v1.7): flooded by the rains, or dry.
    if (s.kind !== 'planted') return { key: slot.type === 'paddy' ? `${s.kind}:${ploughedPaddyFlooded(now, this.pumpedAt) ? 'wet' : 'dry'}` : s.kind, stage: null };
    const crop = getCrop(s.cropId);
    if (!crop) return { key: 'tilled', stage: null };
    // With care it grows faster (v1.8).
    const stage = plotStage(plot, now) ?? 'seed';
    return { key: `${s.cropId}:${stage}:${isWatered(plot, now) ? 'wet' : 'dry'}`, stage };
  }

  /** Updates meshes only for plots whose visual state actually changed. */
  sync(plots: readonly Plot[], now: number): void {
    plots.forEach((plot, i) => {
      const view = this.views[i];
      if (!view) return;
      const { key, stage } = this.visualKey(plot, view.slot, now);
      if (key === view.key) return;
      view.key = key;
      const s = plot.state;
      const rains = ploughedPaddyFlooded(now, this.pumpedAt);
      if (view.water) {
        // v1.7: a ploughed paddy stands under water only while the rains keep it full; a planted
        // one while it is watered (the rains, a shower, the pump) until the rice ripens and it
        // is drained for the harvest.
        view.water.visible = (s.kind === 'tilled' && rains) || (s.kind === 'planted' && stage !== 'ready' && isWatered(plot, now));
      }
      if (s.kind === 'wild') {
        view.soil.geometry = this.wildGeometry(view.slot, rains);
        view.soil.material = this.cache.lowPoly;
        view.crop.visible = false;
        view.sparkle.visible = false;
        return;
      }
      if (view.slot.type === 'paddy') {
        view.soil.geometry =
          s.kind === 'tilled' && !rains ? this.cache.geometry('plot:paddy-ploughed-dry', paddyPloughedDryGeometry)
          : stage === 'ready' || (s.kind === 'planted' && !isWatered(plot, now)) ? this.cache.geometry('plot:paddy-dry', paddyDryGeometry)
          : this.tilledGeometry(view.slot);
        view.soil.material = this.cache.lowPoly;
      } else {
        view.soil.geometry = this.tilledGeometry(view.slot);
        view.soil.material = s.kind === 'planted' && isWatered(plot, now) ? this.mats.wet : this.mats.dry;
      }
      if (s.kind !== 'planted' || !stage) {
        view.crop.visible = false;
        view.sparkle.visible = false;
        return;
      }
      const crop = getCrop(s.cropId)!;
      view.crop.geometry = this.cache.geometry(`crop:${crop.id}:${stage}`, () => buildCropGeometry(crop, stage));
      view.crop.material = view.slot.type === 'paddy' ? this.riceMat : this.cache.lowPoly;
      view.crop.position.y = view.slot.type === 'paddy' ? 0.02 : 0.1;
      view.crop.visible = true;
      view.sparkle.visible = stage === 'ready';
      const top = crop.visual.archetype === 'tree' ? crop.visual.height * 1.05 + 0.4 : crop.visual.height + 0.5;
      view.sparkle.userData.baseY = top;
      view.sparkle.position.y = top;
    });
  }

  /** The pump ran (v1.7): ploughed paddies are flooded for a while. */
  setPumpedAt(at: number | null): void {
    this.pumpedAt = at;
  }

  setFocus(plotId: string | null): void {
    const view = plotId ? this.views.find((v) => v.slot.id === plotId) : undefined;
    this.focusRing.visible = !!view;
    if (view) this.focusRing.position.set(view.slot.x, view.group.position.y + 0.14, view.slot.z);
  }

  setGuide(plotId: string | null): void {
    const view = plotId ? this.views.find((v) => v.slot.id === plotId) : undefined;
    this.setGuidePoint(view ? { x: view.slot.x, y: view.group.position.y + 2.2, z: view.slot.z } : null);
  }

  /** Points the tutorial arrow at any spot in the world, such as a building. */
  setGuidePoint(point: { x: number; y: number; z: number } | null): void {
    this.guide.visible = point !== null;
    if (point) {
      this.guide.position.set(point.x, point.y, point.z);
      this.guide.userData.baseY = point.y;
    }
  }

  animate(time: number): void {
    this.swayTime.value = time;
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
      this.guide.position.y = ((this.guide.userData.baseY as number | undefined) ?? 2.2) + Math.sin(time * 3) * 0.18;
      this.guide.rotation.y = time * 1.2;
    }
  }
}
