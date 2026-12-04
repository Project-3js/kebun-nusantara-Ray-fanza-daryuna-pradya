import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { plotLayout } from '../config/gameConfig';
import { NPCS, type NpcDefinition, type NpcLook } from '../config/npcs';
import { regionArea } from '../config/worldMap';
import type { RegionId } from '../config/crops';
import { createRng } from '../core/rng';
import type { WorkerState } from '../game/state';
import { Player, type ActionAnimation } from '../player/Player';
import type { Collider, Point2 } from './colliders';
import { FACILITY_SITES, facilityFront, type FacilityId } from './layout';
import { REST_SPOTS, WORK_SPOTS, groundFrame } from './buildings';
import type { BuildingId } from './walkIn';

/** A place to stand, and optionally the way to face there (world yaw). */
interface Stop {
  x: number;
  z: number;
  face?: number;
}

/** A villager or worker in the world. Movement and animation reuse the player controller. */
interface Actor {
  id: string;
  body: Player;
  /** Stops to walk between; one stop means standing still. */
  stops: Stop[];
  /** A worker with no job lies resting in the worker hut (v1.5). */
  resting: boolean;
  stop: number;
  wait: number;
  homeFacing: number;
  /** Workers play a work animation at each stop. */
  work: ActionAnimation | null;
  rng: () => number;
}

const WORKER_LOOKS: readonly NpcLook[] = [
  { skin: '#a8724a', shirt: '#d9b14a', sarong: '#4a3a2a', hat: 'caping', hatColor: '#cfa75a' },
  { skin: '#b9825a', shirt: '#5a8f6a', sarong: '#6a2f2a', hat: 'kerudung', hatColor: '#e8d7b8' },
  { skin: '#9a6238', shirt: '#c25a3a', sarong: '#2f3f5a', hat: 'peci', hatColor: '#2a2a2a' },
  { skin: '#c08a5c', shirt: '#7a6aa8', sarong: '#3a4a2a', hat: 'caping', hatColor: '#d8b46a' },
];

export class NpcManager {
  readonly group = new THREE.Group();
  private readonly actors = new Map<string, Actor>();
  private readonly cache: AssetCache;
  private readonly heightAt: (x: number, z: number) => number;
  private workerKey = '';

  constructor(cache: AssetCache, heightAt: (x: number, z: number) => number) {
    this.cache = cache;
    this.heightAt = heightAt;
    this.group.name = 'npcs';
    for (const def of NPCS) this.addVillager(def);
  }

  private spawn(id: string, look: NpcLook, lookKey: string, stops: Stop[], facing: number, work: ActionAnimation | null): Actor {
    const body = new Player(this.cache, look, lookKey);
    const start = stops[0]!;
    body.place(start.x, start.z, start.face ?? facing, this.heightAt(start.x, start.z));
    body.object.userData.targetId = id;
    this.group.add(body.object);
    const actor: Actor = { id, body, stops, stop: 0, wait: 1 + (id.length % 3), homeFacing: start.face ?? facing, work, rng: createRng(id.length * 7919), resting: false };
    this.actors.set(id, actor);
    return actor;
  }

  private addVillager(def: NpcDefinition): void {
    const stops = def.route ? def.route.map(([x, z]) => ({ x, z })) : [{ x: def.home.x, z: def.home.z }];
    this.spawn(`npc:${def.id}`, def.look, `npc-${def.id}`, stops, def.home.facing, null);
  }

  /** Where a worker spends their day, from their assignment. */
  private workerStops(w: WorkerState): Stop[] {
    if (!w.assignment) {
      const hut = facilityFront(FACILITY_SITES['worker-hut'], 1.4);
      return [hut];
    }
    if (w.kind === 'field') {
      const plots = NPC_PLOTS.get(w.assignment) ?? [];
      return plots.length ? plots.map((p) => ({ x: p.x + 1.3, z: p.z + 0.2 })) : [{ x: regionArea(w.assignment as RegionId).cx + 2, z: regionArea(w.assignment as RegionId).cz }];
    }
    const id = (w.kind === 'warehouse' ? 'barn' : w.assignment) as BuildingId;
    // Inside the building since v1.5: at the huller, the tungku, the barn's rack…
    const spots = WORK_SPOTS[id];
    if (spots) {
      const frame = groundFrame(id);
      return spots.map((s) => ({ ...frame.toWorld(s.x, s.z), face: frame.yaw(s.yaw) }));
    }
    const site = FACILITY_SITES[w.assignment as FacilityId];
    if (!site) return [{ x: 0, z: 0 }];
    const front = facilityFront(site, 1.2);
    const side = facilityFront(site, 2.4);
    return [front, { x: side.x + Math.cos(site.rotY) * 1.5, z: side.z - Math.sin(site.rotY) * 1.5 }];
  }

  /** Creates, moves or removes worker figures to match the hired workers. */
  syncWorkers(workers: readonly WorkerState[]): void {
    const key = workers.map((w) => `${w.id}:${w.assignment ?? '-'}`).join('|');
    if (key === this.workerKey) return;
    this.workerKey = key;
    for (const [id, actor] of this.actors) {
      if (!id.startsWith('worker:')) continue;
      this.group.remove(actor.body.object);
      this.actors.delete(id);
    }
    let resting = 0;
    workers.forEach((w, i) => {
      const look = WORKER_LOOKS[i % WORKER_LOOKS.length]!;
      const lookKey = `worker-${i % WORKER_LOOKS.length}`;
      const spot = w.assignment ? undefined : REST_SPOTS[resting++];
      if (spot) {
        // No job: resting on a bale-bale or the mat in the worker hut (v1.5).
        const frame = groundFrame('worker-hut');
        const feet = frame.toWorld(spot.x, spot.z);
        const actor = this.spawn(`worker:${w.id}`, look, lookKey, [feet], frame.yaw(spot.yaw), null);
        actor.resting = true;
        actor.body.lieDown({ x: feet.x, y: this.heightAt(feet.x, feet.z) + spot.lift, z: feet.z, yaw: frame.yaw(spot.yaw) }, 0.01);
        return;
      }
      const work: ActionAnimation = w.kind === 'field' ? 'harvest' : 'use';
      this.spawn(`worker:${w.id}`, look, lookKey, this.workerStops(w), 0, w.assignment ? work : null);
    });
  }

  /** Whether a worker figure is lying down to rest (for tests). */
  isResting(id: string): boolean {
    return this.actors.get(id)?.resting ?? false;
  }

  positionOf(id: string): THREE.Vector3 | undefined {
    return this.actors.get(id)?.body.position;
  }

  get pickables(): THREE.Object3D[] {
    return [...this.actors.values()].filter((a) => a.id.startsWith('npc:')).map((a) => a.body.object);
  }

  /** At night, villagers who walk about stay at their first stop (home). */
  update(dt: number, player: Point2, colliders: readonly Collider[], bounds: (p: Point2) => Point2, night = false): void {
    for (const a of this.actors.values()) {
      if (a.resting) {
        a.body.update(dt, { x: 0, z: 0 }, false, colliders, bounds, this.heightAt);
        continue;
      }
      const pos = a.body.position;
      const near = a.id.startsWith('npc:') && Math.hypot(player.x - pos.x, player.z - pos.z) < 3.2;
      if (near) {
        // Stop and turn to greet the player.
        a.body.faceTowards(player.x, player.z, dt, 6);
        a.body.update(dt, { x: 0, z: 0 }, false, colliders, bounds, this.heightAt);
        continue;
      }
      if (night && a.id.startsWith('npc:') && a.stops.length > 1) a.stop = 0;
      const target = a.stops[a.stop]!;
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.35) {
        a.body.update(dt, { x: (dx / d) * 0.45, z: (dz / d) * 0.45 }, false, colliders, bounds, this.heightAt);
        continue;
      }
      a.wait -= dt;
      if (a.stops.length === 1 && !a.work) a.body.faceTowards(pos.x + Math.sin(a.homeFacing), pos.z + Math.cos(a.homeFacing), dt, 3);
      // At a work spot inside a building, face the machine, the stove or the rack.
      if (target.face !== undefined) a.body.faceTowards(pos.x + Math.sin(target.face), pos.z + Math.cos(target.face), dt, 6);
      if (a.work && !a.body.isBusy && a.wait > 0 && a.rng() < dt * 0.6) a.body.playAction(a.work);
      a.body.update(dt, { x: 0, z: 0 }, false, colliders, bounds, this.heightAt);
      if (a.wait <= 0 && a.stops.length > 1) {
        a.stop = (a.stop + 1) % a.stops.length;
        a.wait = 2 + a.rng() * 4;
      } else if (a.wait <= 0) a.wait = 3 + a.rng() * 3;
    }
  }
}

/** Plot positions per region, so field workers walk between the plots they tend. */
const NPC_PLOTS = new Map<string, Array<{ x: number; z: number }>>();
for (const slot of plotLayout()) {
  const list = NPC_PLOTS.get(slot.region) ?? [];
  list.push({ x: slot.x, z: slot.z });
  NPC_PLOTS.set(slot.region, list);
}
for (const [region, list] of NPC_PLOTS) NPC_PLOTS.set(region, list.filter((_, i) => i % 3 === 0));
