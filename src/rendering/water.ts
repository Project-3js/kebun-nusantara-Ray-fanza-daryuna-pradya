import * as THREE from 'three';

/**
 * Flowing water (v1.4, shared since v1.9): a striped texture that slides along a strip, used by
 * the sawah's notches and chute, the waterfall in the highlands and the kali.
 */

/** A texture of soft stripes that runs along a flowing stream (its v), for water in motion. */
export function flowTexture(): THREE.DataTexture {
  const w = 4;
  const h = 32;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const s = 0.5 + 0.5 * Math.sin((y / h) * Math.PI * 4);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = 110 + s * 80;
      data[i + 1] = 160 + s * 60;
      data[i + 2] = 180 + s * 55;
      data[i + 3] = 165 + s * 80;
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** A flat strip of flowing water from a to b (width w), its texture running from a to b. */
export function flowStrip(a: THREE.Vector3, b: THREE.Vector3, w: number, vertical = false): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.PlaneGeometry(w, len);
  // Plane along +y; turn it to lie from a to b.
  const dir = b.clone().sub(a).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
  if (!vertical) {
    // Face up: rotate about the strip's own axis so its normal points as near +y as it can.
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const want = new THREE.Vector3(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize();
    const angle = Math.atan2(n.clone().cross(want).dot(dir), n.dot(want));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(dir, angle));
  } else {
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const want = new THREE.Vector3(0, 0, 1);
    const angle = Math.atan2(n.clone().cross(want).dot(dir), n.dot(want));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(dir, angle));
  }
  g.applyQuaternion(q);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  // The texture runs downstream.
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (1 - uv.getY(i)) * len * 3);
  return g;
}

/**
 * A stream's water seen from above (v1.9): the embung's blue with soft lighter streaks that slide
 * downstream (its v), a little see-through at the edges where the ribbon meets the banks.
 */
export function riverTexture(): THREE.DataTexture {
  const w = 16;
  const h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const across = Math.abs(x / (w - 1) - 0.5) * 2;
      const streak = Math.max(0, Math.sin((y / h) * Math.PI * 6 + Math.sin(x * 1.7) * 1.2));
      const s = Math.pow(streak, 6) * (1 - across * 0.6);
      const i = (y * w + x) * 4;
      data[i] = 79 + s * 120;
      data[i + 1] = 160 + s * 80;
      data[i + 2] = 196 + s * 50;
      data[i + 3] = 235 - Math.pow(across, 4) * 90;
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Still water seen from above (v1.13, the embung): the kali's blue and its light streaks, but in
 * soft ripples that drift slowly instead of running one way, so the embung looks like the same
 * water as the stream that fills it.
 */
export function pondTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  const tau = Math.PI * 2;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x / n) * tau;
      const v = (y / n) * tau;
      // Waves that repeat across the tile, so it can be tiled over the pond.
      const wave = Math.sin(u * 2 + Math.sin(v * 3) * 0.9) * 0.5 + Math.sin(v * 2 + Math.sin(u * 3 + 1.3) * 0.8) * 0.5;
      const s = Math.pow(Math.max(0, wave), 6);
      const i = (y * n + x) * 4;
      data[i] = 79 + s * 120;
      data[i + 1] = 160 + s * 80;
      data[i + 2] = 196 + s * 50;
      data[i + 3] = 235;
    }
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
