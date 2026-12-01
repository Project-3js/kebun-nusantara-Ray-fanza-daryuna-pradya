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

/** Sky colours through the day: [phase, top, horizon]. Phase 0 is midnight. */
const SKY_KEYS: ReadonlyArray<[number, string, string]> = [
  [0.0, '#0e1630', '#2a3456'],
  [0.2, '#1c2a52', '#5a4a6a'],
  [0.26, '#6a8fc8', '#f2b48a'],
  [0.34, '#5fb0e8', '#dcefe6'],
  [0.66, '#5fb0e8', '#dcefe6'],
  [0.76, '#5a7ab8', '#f2a06a'],
  [0.82, '#2a3466', '#6a4a6a'],
  [1.0, '#0e1630', '#2a3456'],
];

function skyAt(phase: number, top: THREE.Color, horizon: THREE.Color): void {
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const [p0, t0, h0] = SKY_KEYS[i]!;
    const [p1, t1, h1] = SKY_KEYS[i + 1]!;
    if (phase >= p0 && phase <= p1) {
      const k = (phase - p0) / Math.max(1e-6, p1 - p0);
      top.set(t0).lerp(new THREE.Color(t1), k);
      horizon.set(h0).lerp(new THREE.Color(h1), k);
      return;
    }
  }
}

export interface EnvironmentLook {
  /** 0 = midnight, 0.5 = noon. */
  phase: number;
  /** 0 to 1. */
  daylight: number;
  /** 0 = clear, 1 = overcast. */
  cloud: number;
  rain: boolean;
}

/** Owns the WebGL renderer, scene, sky and lights. Knows nothing about gameplay. */
export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  readonly canvas: HTMLCanvasElement;
  private quality: QualityProfile;
  private readonly hemi: THREE.HemisphereLight;
  private sky!: THREE.Mesh;
  private stars!: THREE.Points;
  private readonly sunOffset = SUN_OFFSET.clone();
  private envKey = '';
  /** A warm glow that follows the farmer after dark. */
  readonly lantern = new THREE.PointLight('#ffb35c', 0, 9, 1.6);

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
    this.sky = this.buildSkyDome();
    this.scene.add(this.sky);
    this.stars = this.buildStars();
    this.scene.add(this.stars);

    this.hemi = new THREE.HemisphereLight('#d6ecff', '#6d8a3e', 1.45);
    this.scene.add(this.hemi);
    this.scene.add(this.lantern);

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

  private buildStars(): THREE.Points {
    const positions: number[] = [];
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 260; i++) {
      const a = rnd() * Math.PI * 2;
      const y = 0.15 + rnd() * 0.85;
      const r = Math.sqrt(1 - y * y);
      positions.push(Math.cos(a) * r * 400, y * 400, Math.sin(a) * r * 400);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: '#fff8e6', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    const stars = new THREE.Points(geo, mat);
    stars.frustumCulled = false;
    stars.renderOrder = -1;
    return stars;
  }

  /** Lighting, sky, fog and stars for the time of day and the weather. */
  setEnvironment(env: EnvironmentLook): void {
    const key = `${env.phase.toFixed(3)}|${env.cloud.toFixed(2)}|${env.rain}`;
    if (key === this.envKey) return;
    this.envKey = key;
    const top = new THREE.Color();
    const horizon = new THREE.Color();
    skyAt(env.phase, top, horizon);
    const grey = new THREE.Color('#8f9aa3');
    top.lerp(grey, env.cloud * 0.55);
    horizon.lerp(new THREE.Color('#b9c2c6'), env.cloud * 0.45 * env.daylight);
    const geo = this.sky.geometry;
    const pos = geo.getAttribute('position');
    const colors = geo.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / 420);
      c.copy(horizon).lerp(top, Math.pow(t, 0.55));
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(horizon);
    fog.far = env.rain ? 170 : 260 - env.cloud * 40;
    (this.scene.background as THREE.Color).copy(horizon);

    // The sun travels east to west; below the horizon the moon lights the scene softly.
    const angle = (env.phase - 0.25) * Math.PI * 2;
    const up = Math.sin(angle);
    this.sunOffset.set(Math.cos(angle) * 40, Math.max(12, Math.abs(up) * 46), 18);
    const day = env.daylight;
    const shade = 1 - env.cloud * 0.45 - (env.rain ? 0.15 : 0);
    this.sun.color.set(day > 0.15 ? (env.phase < 0.32 || env.phase > 0.7 ? '#ffc98a' : '#fff0d4') : '#9fb4ff');
    this.sun.intensity = (0.35 + day * 2.2) * shade;
    this.hemi.intensity = (0.55 + day * 0.95) * (1 - env.cloud * 0.2);
    this.hemi.color.set(day > 0.2 ? '#d6ecff' : '#6f7fb8');
    this.renderer.toneMappingExposure = 0.85 + day * 0.17;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - day * 3) * (1 - env.cloud);
    this.lantern.intensity = Math.max(0, 1 - day * 2.5) * 2.2;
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

  /** Render resolution scale; the canvas keeps its size. */
  setPixelRatio(ratio: number): void {
    this.renderer.setPixelRatio(ratio);
  }

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
  }

  /** Keeps the shadow camera centred on the player so shadows stay sharp. */
  followSun(target: THREE.Vector3): void {
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).add(this.sunOffset);
    this.lantern.position.set(target.x, target.y + 2.2, target.z);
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
