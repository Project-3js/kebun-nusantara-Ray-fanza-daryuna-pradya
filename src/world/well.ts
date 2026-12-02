import * as THREE from 'three';
import { mergeParts, paint } from '../rendering/geometry';

const WOOD = '#8a5a34';
const ROPE = '#c9b48a';
const WATER = '#3e7f99';

/** Where the bucket hangs at rest, and how far down it goes to reach the water (well model coordinates). */
const REST_Y = 1.15;
const WATER_Y = 0.6;
/** The rope hangs from the crossbar at this height. */
const BAR_Y = 1.6;
const BUCKET_X = 0.25;
/** Seconds for the bucket to go down, fill and come back up. */
export const DRAW_SECONDS = 1.4;

function bucketGeometry(): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.CylinderGeometry(0.17, 0.13, 0.28, 7), WOOD, { position: [0, 0, 0] }),
    paint(new THREE.TorusGeometry(0.15, 0.015, 3, 8, Math.PI), '#5e3b22', { position: [0, 0.14, 0] }),
  ]);
}

/**
 * The well's bucket on its rope. Drawing water lowers it into the well, lets it fill and
 * brings it back up full; the rope pays out from the crossbar as it goes.
 */
export class WellBucket {
  readonly group = new THREE.Group();
  private readonly bucket: THREE.Mesh;
  private readonly rope: THREE.Mesh;
  private readonly water: THREE.Mesh;
  private t = -1;

  constructor(material: THREE.Material) {
    this.group.name = 'well-bucket';
    this.bucket = new THREE.Mesh(bucketGeometry(), material);
    this.bucket.castShadow = true;
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4).translate(0, -0.5, 0), new THREE.MeshLambertMaterial({ color: ROPE }));
    this.rope.position.set(BUCKET_X, BAR_Y, 0);
    this.water = new THREE.Mesh(new THREE.CircleGeometry(0.15, 8).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: WATER }));
    this.water.position.y = 0.1;
    this.water.visible = false;
    this.bucket.add(this.water);
    this.group.add(this.bucket, this.rope);
    this.place(REST_Y);
  }

  /** True while the bucket is on its way down or up. */
  get busy(): boolean {
    return this.t >= 0;
  }

  /** How far down the bucket is now (0 at rest, 1 at the water), for tests. */
  get depth(): number {
    return (REST_Y - this.bucket.position.y) / (REST_Y - WATER_Y);
  }

  get full(): boolean {
    return this.water.visible;
  }

  /** Starts drawing a bucket of water (ignored while one is already on its way). */
  draw(): void {
    if (this.t < 0) this.t = 0;
  }

  update(dt: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const p = Math.min(1, this.t / DRAW_SECONDS);
    // Down (0–40 %), a moment under water, then up (55–100 %), eased at both ends.
    const ease = (x: number): number => x * x * (3 - 2 * x);
    const down = p < 0.4 ? ease(p / 0.4) : p < 0.55 ? 1 : 1 - ease((p - 0.55) / 0.45);
    this.place(REST_Y - (REST_Y - WATER_Y) * down);
    this.water.visible = p >= 0.45 && p < 1;
    if (p >= 1) this.t = -1;
  }

  private place(y: number): void {
    this.bucket.position.set(BUCKET_X, y, 0);
    // The rope runs from the crossbar to the bucket's handle.
    this.rope.scale.y = Math.max(0.01, BAR_Y - (y + 0.15));
  }
}
