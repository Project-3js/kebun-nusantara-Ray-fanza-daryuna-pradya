import * as THREE from 'three';
import type { FishDefinition } from '../config/fishing';
import { mergeParts, paint } from '../rendering/geometry';

const EYE = '#1f1d1a';

/** How big each fish is, as a share of a 0.42 m carp. */
const SIZE: Record<string, number> = { wader: 0.62, nila: 0.92, 'ikan-mas': 1, gurame: 1.22, lele: 1.05, gabus: 1.12, belut: 1, 'udang-galah': 1 };

/**
 * A fish to see (v1.11): leaping on the line and held up when landed. Built along -z from the
 * head at the origin, so hanging it by the mouth is turning it head up.
 */
export function fishGeometry(f: FishDefinition): THREE.BufferGeometry {
  const s = SIZE[f.id] ?? 1;
  const { body, back, belly } = f.colors;
  const parts: THREE.BufferGeometry[] = [];
  const eyes = (z: number, y: number, x: number): void => {
    for (const side of [-1, 1]) parts.push(paint(new THREE.SphereGeometry(0.014, 5, 4), EYE, { position: [side * x, y, z] }));
  };
  switch (f.shape) {
    case 'fish': {
      // A deep body, darker back, pale belly, a forked tail and a fin on top.
      const deep = f.id === 'gurame' ? 1.25 : 1;
      parts.push(paint(new THREE.SphereGeometry(0.5, 9, 7), body, { position: [0, 0, -0.16], scale: [0.085, 0.17 * deep, 0.3] }));
      parts.push(paint(new THREE.SphereGeometry(0.5, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2.6), back, { position: [0, 0.012, -0.16], scale: [0.09, 0.17 * deep, 0.29] }));
      parts.push(paint(new THREE.SphereGeometry(0.5, 8, 5, 0, Math.PI * 2, Math.PI / 1.7, Math.PI - Math.PI / 1.7), belly, { position: [0, -0.008, -0.15], scale: [0.088, 0.17 * deep, 0.27] }));
      parts.push(paint(new THREE.ConeGeometry(0.075 * deep, 0.13, 4), back, { position: [0, 0, -0.34], rotation: [-Math.PI / 2, 0, 0], scale: [0.25, 1, 1] }));
      parts.push(paint(new THREE.BoxGeometry(0.012, 0.06 * deep, 0.12), back, { position: [0, 0.085 * deep, -0.16], rotation: [0.25, 0, 0] }));
      eyes(-0.05, 0.022, 0.034);
      break;
    }
    case 'long': {
      // A long, rounder body; a catfish (lele) has whiskers.
      parts.push(paint(new THREE.CylinderGeometry(0.045, 0.03, 0.34, 8), body, { position: [0, 0, -0.2], rotation: [Math.PI / 2, 0, 0], scale: [1, 1, 1.15] }));
      parts.push(paint(new THREE.SphereGeometry(0.05, 8, 6), body, { position: [0, 0, -0.03], scale: [1, 0.9, 1.1] }));
      parts.push(paint(new THREE.BoxGeometry(0.03, 0.02, 0.3), back, { position: [0, 0.042, -0.2] }));
      parts.push(paint(new THREE.BoxGeometry(0.06, 0.012, 0.22), belly, { position: [0, -0.038, -0.16] }));
      parts.push(paint(new THREE.ConeGeometry(0.06, 0.1, 4), back, { position: [0, 0, -0.41], rotation: [-Math.PI / 2, 0, 0], scale: [0.25, 1, 1] }));
      if (f.id === 'lele') for (const side of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.006, 0.006, 0.1), back, { position: [side * 0.05, -0.01, 0.03], rotation: [0.3, side * 0.6, 0] }));
      eyes(-0.02, 0.02, 0.04);
      break;
    }
    case 'eel': {
      // A long, thin, gently curving body.
      const n = 6;
      for (let i = 0; i < n; i++) {
        const r = 0.032 * (1 - (i / n) * 0.55);
        parts.push(paint(new THREE.SphereGeometry(r, 7, 5), i % 2 ? back : body, { position: [Math.sin(i * 0.9) * 0.025, 0, -0.02 - i * 0.1], scale: [1, 1, 2.1] }));
      }
      eyes(-0.01, 0.014, 0.022);
      break;
    }
    case 'prawn': {
      // Curled segments, long claws forward and feelers.
      for (let i = 0; i < 5; i++) {
        const r = 0.045 - i * 0.006;
        parts.push(paint(new THREE.SphereGeometry(r, 7, 5), i % 2 ? body : back, { position: [0, -i * i * 0.004, -0.05 - i * 0.055], scale: [1, 0.85, 1.25] }));
      }
      parts.push(paint(new THREE.ConeGeometry(0.04, 0.06, 4), back, { position: [0, -0.07, -0.32], rotation: [-Math.PI / 2 - 0.6, 0, 0], scale: [1, 1, 0.3] }));
      for (const side of [-1, 1]) {
        parts.push(paint(new THREE.CylinderGeometry(0.008, 0.012, 0.26, 5), back, { position: [side * 0.05, -0.01, 0.1], rotation: [Math.PI / 2, side * 0.25, 0] }));
        parts.push(paint(new THREE.BoxGeometry(0.003, 0.003, 0.22), belly, { position: [side * 0.02, 0.03, 0.08], rotation: [-0.3, side * 0.2, 0] }));
      }
      eyes(-0.01, 0.03, 0.03);
      break;
    }
  }
  const g = mergeParts(parts);
  g.scale(s, s, s);
  return g;
}

/** How long a fish is (metres), head to tail, for where to hold it. */
export function fishLength(f: FishDefinition): number {
  const s = SIZE[f.id] ?? 1;
  return (f.shape === 'eel' ? 0.56 : f.shape === 'prawn' ? 0.36 : 0.42) * s;
}
