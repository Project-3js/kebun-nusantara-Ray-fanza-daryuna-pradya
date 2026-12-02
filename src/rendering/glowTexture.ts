import * as THREE from 'three';

let shared: THREE.Texture | null | undefined;

/**
 * A soft white round glow, bright in the middle and fading to nothing at the edge. Tinted by
 * the material colour (sun halo, torch flames, light on the ground). Shared by everything that
 * uses it; null where there is no document (unit tests), which draws a flat colour instead.
 */
export function glowTexture(): THREE.Texture | null {
  if (shared !== undefined) return shared;
  shared = null;
  if (typeof document === 'undefined') return shared;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return shared;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  shared = new THREE.CanvasTexture(c);
  return shared;
}
