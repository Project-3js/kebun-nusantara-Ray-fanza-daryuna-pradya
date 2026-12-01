import * as THREE from 'three';

/** Falling rain around the camera: one instanced mesh of thin streaks. */
export class RainEffect {
  readonly mesh: THREE.InstancedMesh;
  private readonly drops: Float32Array;
  private readonly count: number;
  private intensity = 0;
  private readonly m = new THREE.Matrix4();

  constructor(count: number) {
    this.count = count;
    const geo = new THREE.BoxGeometry(0.02, 0.6, 0.02);
    const mat = new THREE.MeshBasicMaterial({ color: '#cfe4f2', transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    this.drops = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.drops[i * 3] = (Math.random() - 0.5) * 36;
      this.drops[i * 3 + 1] = Math.random() * 18;
      this.drops[i * 3 + 2] = (Math.random() - 0.5) * 36;
    }
  }

  update(dt: number, centre: THREE.Vector3, raining: boolean): void {
    this.intensity += ((raining ? 1 : 0) - this.intensity) * Math.min(1, dt * 0.8);
    const mat = this.mesh.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.55 * this.intensity;
    this.mesh.visible = this.intensity > 0.02;
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.count; i++) {
      let y = this.drops[i * 3 + 1]! - dt * 16;
      if (y < -2) y += 20;
      this.drops[i * 3 + 1] = y;
      this.m.makeTranslation(centre.x + this.drops[i * 3]!, centre.y + y, centre.z + this.drops[i * 3 + 2]!);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
