import * as THREE from 'three';
import { mergeParts, paint } from './geometry';

/** Shared floating markers: the golden sparkle that means “ready”. */
export function sparkleGeometry(): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.OctahedronGeometry(0.16, 0), '#ffffff', { scale: [0.7, 1.2, 0.7] }),
    paint(new THREE.OctahedronGeometry(0.07, 0), '#ffffff', { position: [0.25, 0.18, 0] }),
    paint(new THREE.OctahedronGeometry(0.05, 0), '#ffffff', { position: [-0.22, 0.28, 0.05] }),
  ]);
}

export function sparkleMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#ffd34d', emissive: '#f2a900', emissiveIntensity: 0.9, flatShading: true });
}
