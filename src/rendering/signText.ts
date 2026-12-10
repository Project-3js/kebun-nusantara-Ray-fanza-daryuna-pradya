import * as THREE from 'three';
import { onLanguageChange, t } from '../i18n/i18n';

/** The interface's typeface, so signs in the world match the HUD. */
const FONT_FAMILY = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, sans-serif';

export interface SignTextOptions {
  /** In English, as in the source; the sign shows it in the player's language. */
  title: string;
  /** A smaller second line (a building's purpose). */
  subtitle?: string;
  background: string;
  ink: string;
  /** Canvas size in pixels; keep the aspect of the board it goes on. */
  width?: number;
  height?: number;
}

/**
 * Text for a signboard, drawn on a canvas and used as a texture. The text is fitted to the
 * board, drawn again once the interface font has loaded, and again in the new language when
 * the player switches. Returns null where there is no document (unit tests build the world
 * without a browser).
 */
export function signTexture(o: SignTextOptions): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const w = (canvas.width = o.width ?? 1024);
  const h = (canvas.height = o.height ?? 256);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const fit = (text: string, weight: number, size: number, maxWidth: number): number => {
    let px = size;
    for (; px > 10; px -= 2) {
      ctx.font = `${weight} ${px}px ${FONT_FAMILY}`;
      if (ctx.measureText(text).width <= maxWidth) break;
    }
    return px;
  };
  const draw = (): void => {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = o.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxWidth = w * 0.9;
    const title = t(o.title);
    if (o.subtitle) {
      const subtitle = t(o.subtitle);
      fit(title, 800, h * 0.4, maxWidth);
      ctx.fillText(title, w / 2, h * 0.36);
      fit(subtitle, 600, h * 0.22, maxWidth);
      ctx.globalAlpha = 0.82;
      ctx.fillText(subtitle, w / 2, h * 0.74);
      ctx.globalAlpha = 1;
    } else {
      fit(title, 800, h * 0.52, maxWidth);
      ctx.fillText(title, w / 2, h * 0.53);
    }
    texture.needsUpdate = true;
  };
  draw();
  void document.fonts?.load(`800 48px ${FONT_FAMILY}`).then(draw, () => undefined);
  // Signs last as long as the world, so the listener does too.
  onLanguageChange(draw);
  return texture;
}

/** A flat, lit panel carrying sign text, facing +z; `double` adds the same text on the back. */
export function signPanel(texture: THREE.Texture, width: number, height: number, double = false): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92, metalness: 0 });
  const geometry = new THREE.PlaneGeometry(width, height);
  const front = new THREE.Mesh(geometry, material);
  front.name = 'sign-text';
  group.add(front);
  if (double) {
    const back = new THREE.Mesh(geometry, material);
    back.rotation.y = Math.PI;
    back.name = 'sign-text';
    group.add(back);
  }
  return group;
}

const PLAQUE_FRAME = new THREE.MeshStandardMaterial({ color: '#5e3b22', roughness: 0.9, flatShading: true });

/**
 * A wooden name plaque: a dark frame with the name and purpose on a light board, facing +z,
 * centred on its origin. Null where there is no document (unit tests).
 */
export function namePlaque(title: string, subtitle: string, width: number, height: number): THREE.Group | null {
  const texture = signTexture({ title, subtitle, background: '#f4e6c4', ink: '#3f2a18', width: 1024, height: Math.round((1024 * height) / width) });
  if (!texture) return null;
  const group = new THREE.Group();
  group.name = `plaque:${title}`;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.05), PLAQUE_FRAME);
  frame.castShadow = true;
  group.add(frame);
  const face = signPanel(texture, width, height);
  face.position.z = 0.027;
  group.add(face);
  return group;
}
