import * as THREE from 'three';
import type { GraphicsQuality } from '../game/state';

export interface QualityProfile {
  name: 'high' | 'balanced' | 'low';
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Multiplier for decorative vegetation counts. */
  foliageDensity: number;
}

export function resolveQuality(setting: GraphicsQuality, isTouch: boolean, devicePixelRatio: number): QualityProfile {
  const name = setting === 'auto' ? (isTouch ? 'balanced' : 'high') : setting;
  switch (name) {
    case 'high':
      return { name, pixelRatio: Math.min(devicePixelRatio, 2), shadows: true, shadowMapSize: 2048, foliageDensity: 1 };
    case 'balanced':
      return { name, pixelRatio: Math.min(devicePixelRatio, 1.5), shadows: true, shadowMapSize: 1024, foliageDensity: 0.7 };
    case 'low':
      return { name, pixelRatio: 1, shadows: false, shadowMapSize: 512, foliageDensity: 0.4 };
  }
}

const SKY_TOP = new THREE.Color('#5fb0e8');
const SKY_HORIZON = new THREE.Color('#dcefe6');
const SUN_OFFSET = new THREE.Vector3(26, 42, 18);

/** Owns the WebGL renderer, scene, sky and lights. Knows nothing about gameplay. */
export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  readonly canvas: HTMLCanvasElement;
  private quality: QualityProfile;

  constructor(container: HTMLElement, quality: QualityProfile) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: quality.name !== 'low', powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'game-canvas';
    this.canvas.setAttribute('aria-label', 'Farm view');
    container.appendChild(this.canvas);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.background = SKY_HORIZON.clone();
    this.scene.fog = new THREE.Fog(SKY_HORIZON.clone(), 80, 260);
    this.scene.add(this.buildSkyDome());

    const hemi = new THREE.HemisphereLight('#d6ecff', '#6d8a3e', 1.45);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight('#fff0d4', 2.5);
    this.sun.position.copy(SUN_OFFSET);
    const cam = this.sun.shadow.camera;
    cam.left = -24;
    cam.right = 24;
    cam.top = 24;
    cam.bottom = -24;
    cam.near = 1;
    cam.far = 130;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.applyQuality(quality);
  }

  private buildSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(420, 24, 12);
    const pos = geo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / 420);
      c.copy(SKY_HORIZON).lerp(SKY_TOP, Math.pow(t, 0.55));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    const dome = new THREE.Mesh(geo, mat);
    dome.name = 'sky';
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    return dome;
  }

  get profile(): QualityProfile {
    return this.quality;
  }

  applyQuality(quality: QualityProfile): void {
    this.quality = quality;
    this.renderer.setPixelRatio(quality.pixelRatio);
    this.renderer.shadowMap.enabled = quality.shadows;
    this.sun.castShadow = quality.shadows;
    if (this.sun.shadow.mapSize.x !== quality.shadowMapSize) {
      this.sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) o.material.needsUpdate = true;
    });
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
  }

  /** Keeps the shadow camera centred on the player so shadows stay sharp. */
  followSun(target: THREE.Vector3): void {
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).add(SUN_OFFSET);
  }

  render(camera: THREE.Camera): void {
    this.renderer.render(this.scene, camera);
  }

  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
    this.renderer.dispose();
    this.canvas.remove();
  }
}
