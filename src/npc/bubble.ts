import * as THREE from 'three';

/** A small speech bubble with "…" over villagers who are chatting (v1.6). Null without a page. */
let texture: THREE.CanvasTexture | null | undefined;

function bubbleTexture(): THREE.CanvasTexture | null {
  if (texture !== undefined) return texture;
  if (typeof document === 'undefined') return (texture = null);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  if (!g) return (texture = null);
  g.fillStyle = '#fffaf0';
  g.strokeStyle = '#3a2a1c';
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(8, 8, 112, 60, 26);
  g.moveTo(52, 66);
  g.lineTo(62, 88);
  g.lineTo(74, 66);
  g.closePath();
  g.fill();
  g.stroke();
  // Cover the seam between the bubble and its tail.
  g.fillRect(54, 60, 18, 9);
  g.fillStyle = '#3a2a1c';
  for (const x of [40, 64, 88]) {
    g.beginPath();
    g.arc(x, 38, 7, 0, Math.PI * 2);
    g.fill();
  }
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let material: THREE.SpriteMaterial | null | undefined;

export function makeBubble(): THREE.Sprite | null {
  if (material === undefined) {
    const map = bubbleTexture();
    material = map ? new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }) : null;
  }
  if (!material) return null;
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.5, 0.375, 1);
  sprite.position.set(0, 2.25, 0);
  sprite.visible = false;
  sprite.name = 'bubble';
  return sprite;
}
