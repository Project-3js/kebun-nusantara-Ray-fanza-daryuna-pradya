import * as THREE from 'three';
import type { GraphicsQuality } from '../game/state';
import { skyBodies, type Direction } from '../environment/environment';
import { glowTexture } from './glowTexture';
import { onLanguageChange, t } from '../i18n/i18n';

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

const SKY_BODY_DISTANCE = 380;
const FACING = new THREE.Vector3(0, 0, 1);

/** Sun and moon fade in as they rise and out as they set. */
function horizonFade(height: number): number {
  const t = Math.min(1, Math.max(0, (height + 0.04) / 0.12));
  return t * t * (3 - 2 * t);
}

/** A pale moon with a few soft grey patches. */
function moonTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(64, 64, 63, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(150,160,185,0.35)';
  for (const [x, y, r] of [[48, 50, 16], [80, 72, 12], [62, 88, 9], [86, 44, 7]] as const) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  /** Brighter nights (v1.10 setting). */
  brightNights = true;
  private readonly hemi: THREE.HemisphereLight;
  private sky!: THREE.Mesh;
  private stars!: THREE.Points;
  /** Sun and moon on the sky, kept centred on the camera (see render). */
  private readonly celestial = new THREE.Group();
  private sunDisc!: THREE.Mesh;
  private sunGlow!: THREE.Mesh;
  private moonDisc!: THREE.Mesh;
  private readonly sunOffset = SUN_OFFSET.clone();
  private envKey = '';
  /** A warm glow that follows the farmer after dark. */
  /**
   * The farmer's own soft light at night. It hangs well above the head: just over the hat it
   * made the hat glow like a lamp.
   */
  readonly lantern = new THREE.PointLight('#ffb35c', 0, 11, 1.6);

  constructor(container: HTMLElement, quality: QualityProfile) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: quality.name !== 'low', powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'game-canvas';
    this.canvas.setAttribute('aria-label', t('Farm view'));
    onLanguageChange(() => this.canvas.setAttribute('aria-label', t('Farm view')));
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
    this.buildSkyBodies();
    this.scene.add(this.celestial);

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

    // The sun travels east to west and the moon follows at night; the light comes from
    // whichever is up (see skyBodies), so shadows match what is in the sky.
    const bodies = skyBodies(env.phase);
    this.sunOffset.set(bodies.light.x, bodies.light.y, bodies.light.z);
    this.placeSkyBody(this.sunDisc, bodies.sun, SKY_BODY_DISTANCE);
    this.placeSkyBody(this.sunGlow, bodies.sun, SKY_BODY_DISTANCE + 4);
    this.placeSkyBody(this.moonDisc, bodies.moon, SKY_BODY_DISTANCE);
    const veil = (1 - env.cloud * 0.9) * (env.rain ? 0 : 1);
    const sunShown = horizonFade(bodies.sun.y) * veil;
    const moonShown = horizonFade(bodies.moon.y) * (1 - env.cloud * 0.75) * (env.rain ? 0.25 : 1);
    (this.sunDisc.material as THREE.MeshBasicMaterial).opacity = sunShown;
    (this.sunGlow.material as THREE.MeshBasicMaterial).opacity = sunShown * 0.85;
    (this.moonDisc.material as THREE.MeshBasicMaterial).opacity = moonShown;
    this.sunDisc.visible = this.sunGlow.visible = sunShown > 0.01;
    this.moonDisc.visible = moonShown > 0.01;
    const day = env.daylight;
    // v1.10: a brighter moon (on unless turned off in Settings) keeps the farm readable at night;
    // by day the light is the same either way. v1.13: brighter again (players found the night
    // too dark on phones), with the village's street lamps lighting the roads.
    const bright = this.brightNights;
    const nightSun = bright ? 1.2 : 0.45;
    const nightSky = bright ? 1.95 : 0.7;
    const shade = 1 - env.cloud * 0.45 - (env.rain ? 0.15 : 0);
    this.sun.color.set(day > 0.15 ? (env.phase < 0.32 || env.phase > 0.7 ? '#ffc98a' : '#fff0d4') : '#9fb4ff');
    // Dimmer while the light crosses over between sun and moon at dusk and dawn.
    this.sun.intensity = (nightSun + day * (2.55 - nightSun)) * shade * (1 - 0.6 * bodies.changeover);
    this.hemi.intensity = (nightSky + day * (1.5 - nightSky)) * (1 - env.cloud * 0.2);
    this.hemi.color.set(day > 0.2 ? '#d6ecff' : bright ? '#9eaedf' : '#6f7fb8');
    this.renderer.toneMappingExposure = (bright ? 1.0 : 0.87) + day * (bright ? 0.02 : 0.15);
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - day * 3) * (1 - env.cloud);
    this.lantern.intensity = Math.max(0, 1 - day * 2.5) * 3.2;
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
    this.lantern.position.set(target.x, target.y + 3.4, target.z);
  }

  render(camera: THREE.Camera): void {
    // Sun and moon are infinitely far away: keep them centred on the viewer.
    this.celestial.position.copy(camera.position);
    this.renderer.render(this.scene, camera);
  }

  /** Sun, its glow and the moon: unlit discs behind everything but the sky. */
  private buildSkyBodies(): void {
    const disc = (radius: number, color: string, map: THREE.Texture | null, additive: boolean): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 32),
        new THREE.MeshBasicMaterial({ color, map, transparent: true, depthWrite: false, fog: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }),
      );
      m.frustumCulled = false;
      m.renderOrder = -0.5;
      this.celestial.add(m);
      return m;
    };
    this.sunGlow = disc(46, '#ffd79a', glowTexture(), true);
    this.sunDisc = disc(13, '#fff4cf', null, false);
    this.moonDisc = disc(10, '#eef1fb', moonTexture(), false);
    this.celestial.name = 'sun-and-moon';
  }

  /** Puts a sky disc along a direction, facing the viewer. */
  private placeSkyBody(mesh: THREE.Mesh, d: Direction, distance: number): void {
    mesh.position.set(d.x * distance, d.y * distance, d.z * distance);
    mesh.quaternion.setFromUnitVectors(FACING, new THREE.Vector3(-d.x, -d.y, -d.z));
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
