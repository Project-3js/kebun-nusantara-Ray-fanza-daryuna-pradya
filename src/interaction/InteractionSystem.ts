import * as THREE from 'three';
import { INTERACTION } from '../config/gameConfig';

export type TargetKind = 'plot' | 'seed-crate' | 'compost-bin' | 'well' | 'pump' | 'rope' | 'facility' | 'gate' | 'npc' | 'discovery' | 'forage' | 'structure' | 'tree' | 'weed' | 'bed' | 'fishing';

export interface InteractionTarget {
  id: string;
  kind: TargetKind;
  x: number;
  z: number;
  reach: number;
  /** Fixed spot to walk to when selected from afar (used for buildings). */
  stand?: { x: number; z: number };
  /** Where the target can be reached from: on the ground (default), up in the farmhouse, or inside a walk-in building. */
  level?: TargetLevel;
  /** A facility panel this target opens, when it isn't the target's own id (things inside buildings, v1.5). */
  opens?: string;
  /** Focused from anywhere in reach, whichever way the farmer faces (a whole room, v1.5). */
  wide?: boolean;
  /** Not there right now (a villager gone home for the night, v1.6): can't be focused or tapped. */
  hidden?: boolean;
  /** Added to the focus score: a villager walking past doesn't steal the prompt from a building (v1.6). */
  bias?: number;
}

/** Ground, the farmhouse, or inside one of the walk-in buildings (v1.5). */
export type TargetLevel = 'ground' | 'house' | 'barn' | 'corn-mill' | 'sambal-kitchen' | 'worker-hut';

export interface AutoMoveGoal {
  targetId: string;
  x: number;
  z: number;
}

export type TapOutcome = { type: 'none' } | { type: 'select'; targetId: string; needsWalk: boolean } | { type: 'confirm'; targetId: string };

/**
 * Decides what the player is interacting with. Targets are focused by proximity and
 * facing, or selected by tapping/clicking them. Selecting a distant target produces an
 * auto-walk goal; manual movement cancels it.
 */
export class InteractionSystem {
  private readonly raycaster = new THREE.Raycaster();
  private byId: Map<string, InteractionTarget>;
  focusedId: string | null = null;
  /** The level the farmer is on; only targets on the same level can be focused or tapped. */
  level: TargetLevel = 'ground';
  selectedId: string | null = null;
  goal: AutoMoveGoal | null = null;
  private stuckTimer = 0;
  private lastGoalDistance = Infinity;

  targets: readonly InteractionTarget[];
  private pickables: readonly THREE.Object3D[];
  private readonly baseTargets: readonly InteractionTarget[];
  private readonly basePickables: readonly THREE.Object3D[];

  constructor(targets: readonly InteractionTarget[], pickables: readonly THREE.Object3D[]) {
    this.targets = targets;
    this.pickables = pickables;
    this.baseTargets = targets;
    this.basePickables = pickables;
    this.byId = new Map(targets.map((t) => [t.id, t]));
  }

  /** Adds targets that come and go, such as placed structures. */
  setDynamic(targets: readonly InteractionTarget[], pickables: readonly THREE.Object3D[]): void {
    this.targets = [...this.baseTargets, ...targets];
    this.pickables = [...this.basePickables, ...pickables];
    this.byId = new Map(this.targets.map((t) => [t.id, t]));
    if (this.selectedId && !this.byId.has(this.selectedId)) this.cancelAutoMove(true);
  }

  get(id: string | null): InteractionTarget | undefined {
    return id ? this.byId.get(id) : undefined;
  }

  inReach(target: InteractionTarget, px: number, pz: number): boolean {
    return this.sameLevel(target) && Math.hypot(target.x - px, target.z - pz) <= target.reach;
  }

  private sameLevel(target: InteractionTarget): boolean {
    return !target.hidden && (target.level ?? 'ground') === this.level;
  }

  /** Raycasts the scene at a tap and returns the interaction target under it, if any. */
  pick(ndc: { x: number; y: number }, camera: THREE.Camera): string | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
    const hits = this.raycaster.intersectObjects(this.pickables as THREE.Object3D[], true);
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object;
      while (o) {
        const id = o.userData.targetId as string | undefined;
        if (id && this.byId.has(id)) return id;
        o = o.parent;
      }
    }
    return null;
  }

  handleTap(ndc: { x: number; y: number }, camera: THREE.Camera, px: number, pz: number): TapOutcome {
    const id = this.pick(ndc, camera);
    const target = this.get(id);
    // Nothing on another level can be reached by walking straight there (the bed from outside).
    if (!id || !target || !this.sameLevel(target)) return { type: 'none' };
    const near = this.inReach(target, px, pz);
    if (near && this.focusedId === id) return { type: 'confirm', targetId: id };
    this.selectedId = id;
    if (near) {
      this.goal = null;
      return { type: 'select', targetId: id, needsWalk: false };
    }
    if (target.stand) {
      this.goal = { targetId: id, x: target.stand.x, z: target.stand.z };
    } else {
      // Walk to the near edge of the target, not its centre.
      const dx = px - target.x;
      const dz = pz - target.z;
      const d = Math.hypot(dx, dz) || 1;
      const stand = target.reach * 0.75;
      this.goal = { targetId: id, x: target.x + (dx / d) * stand, z: target.z + (dz / d) * stand };
    }
    this.stuckTimer = 0;
    this.lastGoalDistance = Infinity;
    return { type: 'select', targetId: id, needsWalk: true };
  }

  cancelAutoMove(clearSelection = true): void {
    this.goal = null;
    if (clearSelection) this.selectedId = null;
  }

  /**
   * Returns the world-space direction toward the current auto-walk goal, or null when
   * there is no goal. Reports 'arrived' or 'stuck' when the walk ends.
   */
  steer(px: number, pz: number, dt: number): { x: number; z: number } | 'arrived' | 'stuck' | null {
    if (!this.goal) return null;
    const target = this.get(this.goal.targetId);
    if (target && this.inReach(target, px, pz) && Math.hypot(this.goal.x - px, this.goal.z - pz) < 0.6) {
      this.goal = null;
      return 'arrived';
    }
    const dx = this.goal.x - px;
    const dz = this.goal.z - pz;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) {
      this.goal = null;
      return 'arrived';
    }
    if (d < this.lastGoalDistance - 0.05) {
      this.lastGoalDistance = d;
      this.stuckTimer = 0;
    } else {
      this.stuckTimer += dt;
      if (this.stuckTimer > INTERACTION.stuckTimeoutSec) {
        this.goal = null;
        this.selectedId = null;
        return 'stuck';
      }
    }
    const speed = Math.min(1, d / 0.8 + 0.35);
    return { x: (dx / d) * speed, z: (dz / d) * speed };
  }

  /**
   * Chooses the focused target: a selected target once it is in reach, otherwise the
   * closest target in reach, preferring ones in front of the player.
   */
  updateFocus(px: number, pz: number, facing: number): string | null {
    const selected = this.get(this.selectedId);
    if (selected && this.inReach(selected, px, pz) && !this.goal) {
      this.focusedId = selected.id;
      return this.focusedId;
    }
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    let best: string | null = null;
    let bestScore = Infinity;
    for (const t of this.targets) {
      if (!this.sameLevel(t)) continue;
      const dx = t.x - px;
      const dz = t.z - pz;
      const d = Math.hypot(dx, dz);
      if (d > t.reach) continue;
      const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      if (!t.wide && dot < INTERACTION.focusConeDot && d > 1.1) continue;
      const score = d - dot * 0.8 + (t.bias ?? 0);
      if (score < bestScore) {
        bestScore = score;
        best = t.id;
      }
    }
    this.focusedId = best;
    return best;
  }
}
