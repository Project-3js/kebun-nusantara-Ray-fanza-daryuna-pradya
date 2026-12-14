import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { DAY_MS } from '../config/environment';
import { plotLayout } from '../config/gameConfig';
import { NPCS, type NpcDefinition, type NpcLook } from '../config/npcs';
import type { RegionId } from '../config/crops';
import { createRng } from '../core/rng';
import { dayPhase } from '../environment/environment';
import type { WorkerState } from '../game/state';
import { makeBubble } from '../npc/bubble';
import { GoatHerd } from '../npc/goats';
import { buildLowlandGrid, ROADS_HOME, type RoadId } from '../npc/lowland';
import type { NavGrid, Walker } from '../npc/navGrid';
import { DARTO_POST, GRAZING, HUT_FRONT, INSPECTION, MARKET, MILL, SHELTERS, STROLL, SWEEP_LINE, WARUNG, faceTowards, type Seat, type Spot } from '../npc/places';
import { ACTIVITY_LABELS, SCHEDULES, blockAt, isCovered, movesUnderCover, workerPhaseAt, type Activity, type ActivityKind, type WorkerPhase } from '../npc/schedule';
import type { CarryVisual, ToolVisual } from '../player/characterModel';
import { Player, type ActionAnimation, type SeatPose } from '../player/Player';
import type { Collider, Point2 } from './colliders';
import { FACILITY_SITES, facilityFront, isWorkshop } from './layout';
import { REGION_ACTIVITY_LABELS, REGION_DAYS, regionActivityAt, type RegionActivity, type RegionDay } from '../npc/regionDay';

/** Region villagers this far from the farmer, and out of view, are simply placed (v1.9). */
const REGION_UNSEEN = 20;
/** How briskly they walk (a fraction of the farmer's walking speed). */
const REGION_PACE = 0.42;
import { REST_SPOTS, WALK_IN_BUILDINGS, WORK_SPOTS, groundFrame } from './buildings';
import type { BuildingId } from './walkIn';

/**
 * Villagers and hired workers (v1.6). Lowland villagers follow a daily schedule (npc/schedule.ts):
 * they walk in from the village, work, eat at the warung, chat when they meet, shelter from the
 * rain and walk home in the evening. Workers leave the hut in the morning for their job, take a
 * lunch break and come back to rest. People find their way with a walking grid built from the
 * colliders (player buildings included); if no way can be found they wait, and move on only
 * where the camera can't see it happen.
 */

/** What the villagers need to know each frame. */
export interface NpcFrame {
  /** The farm clock (ms). */
  now: number;
  player: Point2;
  /** Colliders as villagers meet them (World.npcColliders). */
  colliders: readonly Collider[];
  bounds: (p: Point2) => Point2;
  raining: boolean;
  /** Whether the camera can see a point (people only appear or skip ahead where it can't). */
  visible: (p: Point2) => boolean;
  /** The villager whose panel the farmer has open (v1.7): they keep facing the farmer. */
  talkingTo?: string | null;
}

type Step =
  | { t: 'go'; to: Point2; face?: number; speed?: number; direct?: boolean; leave?: readonly Point2[]; via?: readonly Point2[]; enters?: BuildingId; exits?: boolean; who?: Walker }
  | { t: 'wait'; seconds: number; face?: number; anim?: ActionAnimation; every?: number; mode?: 'vendor' | 'cook' | 'talk' }
  | { t: 'sit'; seat: SeatPose; standYaw: number; anim?: ActionAnimation; every?: number }
  | { t: 'lie'; pose: { x: number; y: number; z: number; yaw: number } }
  | { t: 'gear'; tool?: ToolVisual; carry?: CarryVisual }
  | { t: 'sweep'; to: Point2 }
  | { t: 'vanish' }
  | { t: 'remote'; stops: readonly Point2[]; anim?: ActionAnimation; face?: number }
  | { t: 'loop'; to: number };

interface Actor {
  id: string;
  kind: 'villager' | 'worker';
  body: Player;
  def?: NpcDefinition;
  worker?: WorkerState;
  /** Index among the hired workers (which rest spot is theirs). */
  slot: number;
  onStage: boolean;
  /** Far away in another region (workers assigned there). */
  remote: boolean;
  /** Inside a walk-in building (workers at work or resting). */
  inside: BuildingId | null;
  planKey: string;
  label: keyof typeof ACTIVITY_LABELS;
  steps: Step[];
  si: number;
  route: Point2[] | null;
  ri: number;
  /**
   * Leaving a building, the route starts in through its doorway: from this point of the route on,
   * the figure is out of the door (−1: not leaving one). Workers walking from the hut to the mill
   * are out on the farm, not still "inside" the hut.
   */
  outAt: number;
  best: number;
  stuck: number;
  replans: number;
  holdOff: number;
  timer: number;
  animTimer: number;
  greeting: boolean;
  /** How long they have stopped for the farmer; walkers carry on after a few seconds. */
  greetFor: number;
  /** New figure: put straight where its day has it on the first frame. */
  fresh: boolean;
  chat: { partner: Actor; left: number; speakFor: number; speaking: boolean } | null;
  chatCooldown: number;
  bubble: THREE.Sprite | null;
  rng: () => number;
  /** A shelter or seat taken while it rains. */
  shelter: number | null;
  /** Seconds left squeezing past a farmer who stands in the way (v1.7). */
  squeeze: number;
  /** A region villager's part of the day (v1.9), and whether they are walking to it. */
  regionAct: RegionActivity | null;
  regionWalking: boolean;
}

const WORKER_LOOKS: readonly NpcLook[] = [
  { skin: '#a8724a', shirt: '#d9b14a', sarong: '#4a3a2a', hat: 'caping', hatColor: '#cfa75a' },
  { skin: '#b9825a', shirt: '#5a8f6a', sarong: '#6a2f2a', hat: 'kerudung', hatColor: '#e8d7b8' },
  { skin: '#9a6238', shirt: '#c25a3a', sarong: '#2f3f5a', hat: 'peci', hatColor: '#2a2a2a' },
  { skin: '#c08a5c', shirt: '#7a6aa8', sarong: '#3a4a2a', hat: 'caping', hatColor: '#d8b46a' },
];

const WALK = 0.45;
const SLOW = 0.36;
/** How long someone standing at their work turns to the farmer before carrying on (v1.7). */
const GREET_STILL = 6;
/** How long someone walking stops for the farmer. */
const GREET_WALKING = 3.5;
/** Room people leave round the farmer (v1.7): two bodies' radii and a little more. */
const FARMER_ROOM = 0.8;
/** A spot this close to the farmer counts as taken by them. */
const FARMER_ON_SPOT = 0.62;
/** Workers coming out of the same building at the same moment leave this far apart (seconds). */
const LEAVE_STAGGER = 2.2;
const FOREVER = Number.POSITIVE_INFINITY;
/** Where workers stand on the hut's floor before lying down on their place (local). */
const REST_STANDS: ReadonlyArray<Point2> = [
  { x: -1.0, z: 0.05 },
  { x: 1.0, z: 0.05 },
  // In front of the mat, nearer the middle (v1.7: these stood 0.28 m from the bales' sleepers, so
  // two getting up at once stood inside each other).
  { x: 0.36, z: -0.28 },
  { x: -0.36, z: -0.28 },
];
/** Which road leads to each far region. */
const REGION_ROADS: Partial<Record<RegionId, RoadId>> = { 'highland-plantation': 'north', 'spice-garden': 'west', 'fruit-orchard': 'east' };

/** Plot positions per region, so field workers walk between the plots they tend. */
const WORK_PLOTS = new Map<string, Point2[]>();
for (const slot of plotLayout()) {
  const list = WORK_PLOTS.get(slot.region) ?? [];
  list.push({ x: slot.x + 1.3, z: slot.z + 0.2 });
  WORK_PLOTS.set(slot.region, list);
}
for (const [region, list] of WORK_PLOTS) WORK_PLOTS.set(region, list.filter((_, i) => i % 3 === 0));

/** The far region a worker's job is in, if any: a region's fields, or a region's workshop (v1.9). */
function farRegion(assignment: string | null | undefined): RegionId | null {
  if (!assignment) return null;
  if (isWorkshop(assignment)) return FACILITY_SITES[assignment].region ?? null;
  return REGION_ROADS[assignment as RegionId] ? (assignment as RegionId) : null;
}

/** Where a worker stands at a region workshop (v1.9): two spots at its open front. */
function workshopStops(id: string): Point2[] {
  const site = FACILITY_SITES[id as keyof typeof FACILITY_SITES];
  const front = facilityFront(site, 0.55);
  const side = { x: Math.cos(site.rotY), z: -Math.sin(site.rotY) };
  return [-0.8, 0.8].map((k) => ({ x: front.x + side.x * k, z: front.z + side.z * k }));
}

/** The way into a walk-in building: in front, outside the door, just inside. */
function doorway(id: BuildingId): { stand: Point2; out: Point2; in: Point2 } {
  const def = WALK_IN_BUILDINGS.find((d) => d.id === id)!;
  const frame = groundFrame(id);
  return { stand: facilityFront(FACILITY_SITES[id], 1.0), out: frame.toWorld(0, def.layout.room.maxZ + 0.6), in: frame.toWorld(0, def.layout.room.maxZ - 0.5) };
}

function seatPose(seat: Seat, heightAt: (x: number, z: number) => number): SeatPose {
  // Hips at the seat's height: the legs' pivot is 0.62 above the root.
  return { x: seat.x, y: heightAt(seat.x, seat.z) + seat.height - 0.62, z: seat.z, yaw: seat.face, legs: -1.1 };
}

export class NpcManager {
  readonly group = new THREE.Group();
  private readonly actors = new Map<string, Actor>();
  private readonly cache: AssetCache;
  private readonly heightAt: (x: number, z: number) => number;
  private readonly goats: GoatHerd;
  private grid: NavGrid | null = null;
  private gridColliders: readonly Collider[] | null = null;
  private gridSignature = '';
  private lastNow: number | null = null;
  private chatClock = 0;
  /** Who holds which seat, shelter or place at the counter. */
  private readonly taken = new Map<string, string>();
  /** How often someone found no way and moved on unseen (diagnostics, tests). */
  warps = 0;

  constructor(cache: AssetCache, heightAt: (x: number, z: number) => number) {
    this.cache = cache;
    this.heightAt = heightAt;
    this.group.name = 'npcs';
    this.goats = new GoatHerd(cache);
    this.goats.setVisible(false);
    this.group.add(this.goats.group);
    for (const def of NPCS) this.addVillager(def);
  }

  private newActor(id: string, kind: Actor['kind'], look: NpcLook, lookKey: string, at: Spot): Actor {
    const body = new Player(this.cache, look, lookKey);
    body.place(at.x, at.z, at.face, this.heightAt(at.x, at.z));
    body.object.userData.targetId = id;
    this.group.add(body.object);
    const bubble = kind === 'villager' ? makeBubble() : null;
    if (bubble) body.object.add(bubble);
    let seed = 0;
    for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) >>> 0;
    const actor: Actor = {
      id,
      kind,
      body,
      slot: 0,
      onStage: true,
      remote: false,
      inside: null,
      planKey: '',
      label: 'stroll',
      steps: [],
      si: 0,
      route: null,
      ri: 0,
      outAt: -1,
      best: Infinity,
      stuck: 0,
      replans: 0,
      holdOff: 0,
      timer: 0,
      animTimer: 0,
      greeting: false,
      greetFor: 0,
      fresh: true,
      chat: null,
      chatCooldown: 20 + (seed % 40),
      bubble,
      rng: createRng(seed),
      shelter: null,
      squeeze: 0,
      regionAct: null,
      regionWalking: false,
    };
    this.actors.set(id, actor);
    return actor;
  }

  private addVillager(def: NpcDefinition): void {
    const a = this.newActor(`npc:${def.id}`, 'villager', def.look, `npc-${def.id}`, { x: def.home.x, z: def.home.z, face: def.home.facing });
    a.def = def;
  }

  /** Creates, keeps or removes worker figures to match the hired workers. */
  syncWorkers(workers: readonly WorkerState[]): void {
    const ids = new Set(workers.map((w) => `worker:${w.id}`));
    for (const [id, actor] of this.actors) {
      if (actor.kind !== 'worker' || ids.has(id)) continue;
      this.release(actor);
      this.group.remove(actor.body.object);
      this.actors.delete(id);
    }
    workers.forEach((w, i) => {
      const id = `worker:${w.id}`;
      let actor = this.actors.get(id);
      if (!actor) {
        const look = WORKER_LOOKS[i % WORKER_LOOKS.length]!;
        const stand = this.restStand(i);
        actor = this.newActor(id, 'worker', look, `worker-${i % WORKER_LOOKS.length}`, { ...stand, face: 0 });
        actor.inside = 'worker-hut';
        // New hires appear resting in the hut; the first frame puts them where their day has them.
        this.lieAt(actor, i);
      }
      actor.worker = w;
      actor.slot = i;
    });
  }

  private restStand(slot: number): Point2 {
    const local = REST_STANDS[slot % REST_STANDS.length]!;
    return groundFrame('worker-hut').toWorld(local.x, local.z);
  }

  private restPose(slot: number): { x: number; y: number; z: number; yaw: number } {
    const spot = REST_SPOTS[slot % REST_SPOTS.length]!;
    const frame = groundFrame('worker-hut');
    const feet = frame.toWorld(spot.x, spot.z);
    return { x: feet.x, y: this.heightAt(feet.x, feet.z) + spot.lift, z: feet.z, yaw: frame.yaw(spot.yaw) };
  }

  private lieAt(actor: Actor, slot: number): void {
    const stand = this.restStand(slot);
    actor.body.clearSeat();
    actor.body.place(stand.x, stand.z, 0, this.heightAt(stand.x, stand.z));
    actor.body.lieDown(this.restPose(slot), 0.01);
    actor.inside = 'worker-hut';
  }

  /** Whether a worker figure is lying down to rest (tests, diagnostics). */
  isResting(id: string): boolean {
    return this.actors.get(id)?.body.isLying ?? false;
  }

  positionOf(id: string): THREE.Vector3 | undefined {
    return this.actors.get(id)?.body.position;
  }

  /** Whether a villager is out on the farm (not gone home for the night). */
  isPresent(id: string): boolean {
    const a = this.actors.get(id);
    return a !== undefined && a.onStage && !a.remote;
  }

  /** Walking somewhere (their interaction target is easier to miss then). */
  isWalking(id: string): boolean {
    const a = this.actors.get(id);
    if (a?.regionAct) return a.regionWalking;
    return a !== undefined && a.steps[a.si]?.t === 'go' && !a.greeting && !a.chat;
  }

  /** What the villager is doing, as a label key for the panel. */
  activityOf(id: string): string | null {
    const a = this.actors.get(id);
    if (a?.regionAct) return REGION_ACTIVITY_LABELS[a.regionAct];
    const kind = this.activityKind(id);
    return kind ? ACTIVITY_LABELS[kind as keyof typeof ACTIVITY_LABELS] : null;
  }

  /** The current activity's kind (greetings, tests); null for villagers without a schedule. */
  activityKind(id: string): string | null {
    const a = this.actors.get(id);
    if (a?.regionAct) return a.regionAct;
    if (!a || (a.kind === 'villager' && !SCHEDULES[a.def!.id])) return null;
    return a.chat ? 'chat' : a.label;
  }

  get pickables(): THREE.Object3D[] {
    return [...this.actors.values()].filter((a) => a.kind === 'villager').map((a) => a.body.object);
  }

  /** Every figure's state (tests, diagnostics). */
  snapshot(): Array<{ id: string; x: number; z: number; present: boolean; activity: string; step: string; seated: boolean; lying: boolean; inside: string | null; carry: string }> {
    return [...this.actors.values()].map((a) => ({
      id: a.id,
      x: a.body.position.x,
      z: a.body.position.z,
      present: a.onStage && !a.remote,
      activity: this.activityKind(a.id) ?? 'static',
      step: a.steps[a.si]?.t ?? 'none',
      seated: a.body.seated,
      lying: a.body.inBed,
      inside: a.inside,
      carry: a.body.carrying,
    }));
  }

  goatPositions(): Point2[] {
    return this.goats.visible ? this.goats.positions() : [];
  }

  // ------------------------------------------------------------------ the grid

  private gridFor(colliders: readonly Collider[]): NavGrid {
    if (this.grid && colliders === this.gridColliders) return this.grid;
    let sig = `${colliders.length}`;
    let sum = 0;
    for (const c of colliders) sum += c.kind === 'circle' ? c.x * 3 + c.z * 7 + c.r : c.kind === 'segment' ? c.ax + c.bz * 5 - c.bx * 2 + c.az : c.minX + c.maxZ * 3 - c.maxX + c.minZ * 2;
    sig += `:${sum.toFixed(3)}`;
    this.gridColliders = colliders;
    if (this.grid && sig === this.gridSignature) return this.grid;
    this.gridSignature = sig;
    this.grid = buildLowlandGrid(colliders);
    // Ways planned on the old grid may now be blocked: plan again from where people are.
    for (const a of this.actors.values()) a.route = null;
    return this.grid;
  }

  // ------------------------------------------------------------------ plans

  private release(actor: Actor): void {
    for (const [key, who] of this.taken) if (who === actor.id) this.taken.delete(key);
    actor.shelter = null;
  }

  private free(actor: Actor, key: string): boolean {
    const who = this.taken.get(key);
    return !who || who === actor.id;
  }

  private take(actor: Actor, key: string): void {
    this.taken.set(key, actor.id);
  }

  /** What a villager should be doing now, as a key: when it changes, a new plan starts. */
  private villagerPlan(a: Actor, hour: number, raining: boolean): { key: string; activity: Activity | null } {
    const block = blockAt(a.def!.id, hour);
    if (!block) return { key: 'static', activity: null };
    const act = block.activity;
    const wet = raining && !isCovered(act.kind);  // stall and pack move behind the counter
    return { key: `${act.kind}:${block.from}:${wet ? 'rain' : ''}`, activity: act };
  }

  private workerPlan(a: Actor, hour: number): { key: string; phase: WorkerPhase } {
    const w = a.worker!;
    if (!w.assignment) return { key: 'rest:idle', phase: 'rest' };
    const lowlandField = w.kind === 'field' && w.assignment === 'tropical-lowland';
    const phase = workerPhaseAt(hour, lowlandField);
    return { key: `${phase}:${w.kind}:${w.assignment}`, phase };
  }

  /** Steps out of the building the actor is in, before walking elsewhere. */
  private leaving(a: Actor): readonly Point2[] | undefined {
    if (!a.inside) return undefined;
    const d = doorway(a.inside);
    return [d.in, d.out, d.stand];
  }

  private goHome(a: Actor, road: RoadId): Step[] {
    const r = ROADS_HOME[road];
    a.label = 'home';
    return [{ t: 'gear', tool: 'none', carry: 'none' }, { t: 'go', to: r.edge, leave: this.leaving(a), exits: true }, { t: 'go', to: r.away }, { t: 'vanish' }];
  }

  private villagerSteps(a: Actor, act: Activity, day: number, raining: boolean): Step[] {
    const reset: Step = { t: 'gear', tool: 'none', carry: 'none' };
    const road = SCHEDULES[a.def!.id]!.road;
    if (act.kind === 'home') return this.goHome(a, road);
    if (raining && !isCovered(act.kind) && !movesUnderCover(act.kind)) {
      // Under the market's awning or on the warung's bench, whichever is free and nearest.
      const p = a.body.position;
      const order = SHELTERS.map((s, i) => ({ s, i, d: Math.hypot(s.spot.x - p.x, s.spot.z - p.z) })).sort((x, y) => x.d - y.d);
      for (const { s, i } of order) {
        if (!this.free(a, `shelter:${i}`) || (s.seat && !this.free(a, s.seat.id))) continue;
        this.take(a, `shelter:${i}`);
        if (s.seat) this.take(a, s.seat.id);
        a.shelter = i;
        a.label = 'shelter';
        const steps: Step[] = [{ t: 'go', to: s.spot, face: s.spot.face }];
        steps.push(s.seat ? { t: 'sit', seat: seatPose(s.seat, this.heightAt), standYaw: s.seat.stand.face, anim: 'talk', every: 9 } : { t: 'wait', seconds: FOREVER, face: s.spot.face, anim: 'talk', every: 11 });
        return steps;
      }
      // Every shelter taken: carry on under a banana leaf.
    }
    a.label = act.kind;
    switch (act.kind) {
      case 'stall':
      case 'pack': {
        const spot = raining ? MARKET.underAwning : MARKET.vendor;
        const work: Step = act.kind === 'stall' ? { t: 'wait', seconds: FOREVER, face: spot.face, mode: 'vendor' } : { t: 'wait', seconds: FOREVER, face: spot.face, anim: 'use', every: 2.2 };
        return [reset, { t: 'go', to: spot, face: spot.face }, work];
      }
      case 'cook':
        return [{ t: 'gear', tool: 'ladle', carry: 'none' }, { t: 'go', to: WARUNG.cook, face: WARUNG.cook.face }, { t: 'wait', seconds: FOREVER, face: WARUNG.cook.face, mode: 'cook' }];
      case 'lunch':
      case 'bench': {
        // Their usual seat, or another if someone sheltering from the rain has it.
        const eating = act.kind === 'lunch';
        const preferred = act.seat ?? 0;
        const order = [preferred, ...WARUNG.seats.map((_, i) => i).filter((i) => i !== preferred)];
        const index = order.find((i) => this.free(a, WARUNG.seats[i]!.id));
        if (index === undefined) {
          // The bench is full: eat standing beside the table.
          return [reset, { t: 'go', to: WARUNG.side, face: faceTowards(WARUNG.side, WARUNG.cook) }, { t: 'gear', carry: eating ? 'bowl' : 'none' }, { t: 'wait', seconds: FOREVER, face: faceTowards(WARUNG.side, WARUNG.cook), anim: eating ? 'eat' : 'talk', every: 4 }];
        }
        const seat = WARUNG.seats[index]!;
        this.take(a, seat.id);
        return [reset, { t: 'go', to: seat.stand, face: seat.stand.face }, { t: 'gear', carry: eating ? 'bowl' : 'none' }, { t: 'sit', seat: seatPose(seat, this.heightAt), standYaw: seat.stand.face, anim: eating ? 'eat' : 'talk', every: eating ? 3.5 : 8 }];
      }
      case 'rounds': {
        const start = day % INSPECTION.length;
        const morning = this.hourNow < 12;
        const picks = (morning ? [0, 2, 4, 6] : [1, 3]).map((k) => INSPECTION[(start + k) % INSPECTION.length]!);
        const steps: Step[] = [reset];
        for (const p of picks) steps.push({ t: 'go', to: p, face: p.face }, { t: 'wait', seconds: 22 + a.rng() * 12, face: p.face, anim: 'talk', every: 7 });
        steps.push({ t: 'loop', to: 1 });
        return steps;
      }
      case 'post':
        return [reset, { t: 'go', to: DARTO_POST, face: DARTO_POST.face }, { t: 'wait', seconds: FOREVER, face: DARTO_POST.face, anim: 'talk', every: 14 }];
      case 'herd': {
        const start = day % GRAZING.length;
        const steps: Step[] = [reset];
        for (let k = 0; k < GRAZING.length; k++) {
          const p = GRAZING[(start + k) % GRAZING.length]!;
          steps.push({ t: 'go', to: p, face: p.face, speed: SLOW }, { t: 'wait', seconds: 28 + a.rng() * 18, face: p.face, anim: 'use', every: 9 });
        }
        steps.push({ t: 'loop', to: 1 });
        return steps;
      }
      case 'sweep':
        return [{ t: 'gear', tool: 'broom', carry: 'none' }, { t: 'go', to: SWEEP_LINE[0] }, { t: 'sweep', to: SWEEP_LINE[1] }, { t: 'sweep', to: SWEEP_LINE[0] }, { t: 'loop', to: 2 }];
      case 'stroll': {
        const start = (day + Math.floor(this.hourNow)) % STROLL.length;
        const steps: Step[] = [reset];
        for (let k = 0; k < STROLL.length; k++) {
          const p = STROLL[(start + k) % STROLL.length]!;
          steps.push({ t: 'go', to: p, face: p.face }, { t: 'wait', seconds: 6 + a.rng() * 6, face: p.face });
        }
        steps.push({ t: 'loop', to: 1 });
        return steps;
      }
      case 'shop': {
        const spot = MARKET.customers[act.slot ?? 0]!;
        return [reset, { t: 'go', to: spot, face: spot.face }, { t: 'wait', seconds: 16, face: spot.face, anim: 'talk', every: 4 }, { t: 'gear', tool: 'basket' }, { t: 'wait', seconds: FOREVER, face: spot.face, anim: 'talk', every: 9 }];
      }
      case 'visit':
        return [reset, { t: 'go', to: WARUNG.side, face: faceTowards(WARUNG.side, WARUNG.cook) }, { t: 'wait', seconds: FOREVER, face: faceTowards(WARUNG.side, WARUNG.cook), mode: 'talk' }];
      case 'carry':
        return [
          reset,
          { t: 'go', to: MILL.yard, face: MILL.yard.face },
          { t: 'wait', seconds: 3, face: MILL.yard.face, anim: 'use', every: 1.5 },
          { t: 'gear', carry: 'sack' },
          { t: 'go', to: MARKET.delivery, face: MARKET.delivery.face, speed: SLOW },
          { t: 'wait', seconds: 2.4, face: MARKET.delivery.face, anim: 'give', every: 1.2 },
          { t: 'gear', carry: 'none' },
          { t: 'go', to: MILL.yard, face: MILL.yard.face },
          { t: 'wait', seconds: 9, face: MILL.yard.face, anim: 'use', every: 3 },
          { t: 'loop', to: 3 },
        ];
      case 'yard':
        return [reset, { t: 'go', to: MILL.yard, face: MILL.yard.face }, { t: 'wait', seconds: FOREVER, face: MILL.yard.face, anim: 'use', every: 4.5 }];
    }
  }

  private workerSteps(a: Actor, phase: WorkerPhase): Step[] {
    const w = a.worker!;
    const reset: Step = { t: 'gear', tool: 'none', carry: 'none' };
    if (phase === 'rest') {
      a.label = 'home';
      const hut = doorway('worker-hut');
      const stand = this.restStand(a.slot);
      const steps: Step[] = [reset];
      if (a.remote) steps.push({ t: 'remote', stops: [] });
      if (a.inside === 'worker-hut') steps.push({ t: 'go', to: stand, direct: true });
      else steps.push({ t: 'go', to: hut.stand, leave: this.leaving(a), who: 'worker' }, { t: 'go', to: stand, via: [hut.out, hut.in], enters: 'worker-hut', who: 'worker' });
      steps.push({ t: 'lie', pose: this.restPose(a.slot) });
      return steps;
    }
    a.label = phase === 'break' ? 'lunch' : 'yard';
    const assignment = w.assignment!;
    if (w.kind === 'field') {
      const region = assignment as RegionId;
      const stops = WORK_PLOTS.get(region) ?? [];
      const road = REGION_ROADS[region];
      if (road) {
        // A far region: out along its road, and on to the plots there.
        const r = ROADS_HOME[road];
        const steps: Step[] = [reset];
        if (!a.remote) steps.push({ t: 'go', to: r.edge, leave: this.leaving(a), exits: true, who: 'worker' }, { t: 'go', to: r.away, who: 'worker' });
        steps.push({ t: 'remote', stops });
        return steps;
      }
      const tool: ToolVisual = 'sickle';
      const steps: Step[] = [{ t: 'gear', tool, carry: 'none' }];
      const near = this.nearestIndex(stops, a.body.position);
      if (phase === 'break') {
        const p = stops[near] ?? HUT_FRONT;
        steps.push({ t: 'go', to: p, leave: this.leaving(a), exits: true, who: 'worker' }, { t: 'gear', tool: 'none', carry: 'bowl' }, { t: 'sit', seat: this.groundSeat(p, 0), standYaw: 0, anim: 'eat', every: 3.5 });
        return steps;
      }
      if (phase === 'deliver') {
        const barn = facilityFront(FACILITY_SITES.barn, 1.0);
        steps.push(
          { t: 'gear', tool: 'basket' },
          { t: 'go', to: barn, face: FACILITY_SITES.barn.rotY + Math.PI, leave: this.leaving(a), exits: true, who: 'worker' },
          { t: 'wait', seconds: 2.4, face: FACILITY_SITES.barn.rotY + Math.PI, anim: 'give', every: 1.2 },
          { t: 'gear', tool: 'sickle' },
          { t: 'go', to: stops[0] ?? HUT_FRONT, who: 'worker' },
          { t: 'wait', seconds: FOREVER, anim: 'harvest', every: 2.6 },
        );
        return steps;
      }
      const first = steps.length;
      for (let k = 0; k < stops.length; k++) {
        const p = stops[(near + k) % stops.length]!;
        steps.push({ t: 'go', to: p, leave: k === 0 ? this.leaving(a) : undefined, exits: k === 0, who: 'worker' }, { t: 'wait', seconds: 9 + a.rng() * 6, anim: 'harvest', every: 2.6 });
      }
      steps.push({ t: 'loop', to: first });
      return steps;
    }
    // v1.9: at a region workshop, out along that region's road and on to its front.
    if (w.kind === 'production' && isWorkshop(assignment)) {
      const r = ROADS_HOME[REGION_ROADS[FACILITY_SITES[assignment].region!]!];
      const steps: Step[] = [reset];
      if (!a.remote) steps.push({ t: 'go', to: r.edge, leave: this.leaving(a), exits: true, who: 'worker' }, { t: 'go', to: r.away, who: 'worker' });
      steps.push({ t: 'remote', stops: workshopStops(assignment), anim: 'use', face: FACILITY_SITES[assignment].rotY + Math.PI });
      return steps;
    }
    // In the barn, the mill or the sambal kitchen: in through the door to the spots inside.
    const id = (w.kind === 'warehouse' ? 'barn' : assignment) as BuildingId;
    const spots = (WORK_SPOTS[id] ?? []).map((s) => ({ ...groundFrame(id).toWorld(s.x, s.z), face: groundFrame(id).yaw(s.yaw) }));
    if (spots.length === 0) return [reset, { t: 'wait', seconds: FOREVER }];
    const first = spots[a.slot % spots.length]!;
    const steps: Step[] = [reset];
    if (a.inside === id) steps.push({ t: 'go', to: first, face: first.face, direct: true });
    else {
      const d = doorway(id);
      steps.push({ t: 'go', to: d.stand, leave: this.leaving(a), exits: true, who: 'worker' }, { t: 'go', to: first, face: first.face, via: [d.out, d.in], enters: id, who: 'worker' });
    }
    if (phase === 'break') {
      steps.push({ t: 'gear', carry: 'bowl' }, { t: 'sit', seat: this.groundSeat(first, first.face), standYaw: first.face, anim: 'eat', every: 3.5 });
      return steps;
    }
    const loopFrom = steps.length;
    for (const s of [...spots.slice(a.slot % spots.length), ...spots.slice(0, a.slot % spots.length)]) {
      steps.push({ t: 'go', to: s, face: s.face, direct: true }, { t: 'wait', seconds: 10 + a.rng() * 6, face: s.face, anim: 'use', every: 3 });
    }
    steps.push({ t: 'loop', to: loopFrom });
    return steps;
  }

  private nearestIndex(list: readonly Point2[], p: Point2): number {
    let best = 0;
    let bestD = Infinity;
    list.forEach((q, i) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  /** Sitting on the ground (or a floor) where one stands, legs out. */
  private groundSeat(p: Point2, yaw: number): SeatPose {
    return { x: p.x, y: this.heightAt(p.x, p.z) - 0.5, z: p.z, yaw, legs: -1.45 };
  }

  private hourNow = 8;

  private startPlan(a: Actor, key: string, steps: Step[]): void {
    a.planKey = key;
    a.steps = steps;
    a.si = 0;
    a.route = null;
    a.timer = 0;
    a.animTimer = 0;
    a.replans = 0;
    a.holdOff = 0;
    a.chat = null;
    if (a.bubble) a.bubble.visible = false;
    // Off a seat or out of bed first (standing up or getting up plays as the next plan starts).
    if (a.body.seated) a.body.standUp(a.body.facing);
    if (a.body.inBed) a.body.getUp(a.body.facing);
  }

  /**
   * Puts someone straight where their plan has them (after a load or a long skip): the first
   * place they would walk to, seated or lying down if that comes next.
   */
  private snap(a: Actor): void {
    a.body.clearBed();
    a.body.clearSeat();
    a.route = null;
    const first = a.steps.findIndex((s) => s.t === 'go' || s.t === 'vanish' || s.t === 'remote' || s.t === 'sit' || s.t === 'lie' || s.t === 'wait' || s.t === 'sweep');
    // Gear up to that point.
    for (let i = 0; i < (first < 0 ? a.steps.length : first); i++) this.applyGear(a, a.steps[i]!);
    if (first < 0) {
      a.si = a.steps.length;
      return;
    }
    let i = first;
    // Skip walking legs: land at the last place walked to before something is done there.
    let landed: Point2 | null = null;
    let face = a.body.facing;
    let enters: BuildingId | null | undefined;
    while (i >= 0 && i < a.steps.length) {
      const s = a.steps[i]!;
      if (s.t === 'go') {
        landed = s.to;
        face = s.face ?? face;
        if (s.enters) enters = s.enters;
        else if (s.exits || s.leave) enters = null;
        i++;
      } else if (s.t === 'gear') {
        this.applyGear(a, s);
        i++;
      } else break;
    }
    const s = a.steps[i];
    if (s?.t === 'vanish') {
      this.setStage(a, false);
      a.remote = false;
      a.inside = null;
      a.si = i + 1;
      return;
    }
    if (s?.t === 'remote') {
      const stop = s.stops[0];
      if (stop) {
        a.remote = true;
        this.setStage(a, true);
        a.inside = null;
        a.body.place(stop.x, stop.z, face, this.heightAt(stop.x, stop.z));
        a.si = i + 1;
        a.steps = [...a.steps.slice(0, i + 1), ...this.remoteLoop(s.stops)];
        return;
      }
      // Coming back from a far region at once: land at the hut.
      a.remote = false;
      i++;
      while (i < a.steps.length && a.steps[i]!.t === 'go') {
        const g = a.steps[i] as Extract<Step, { t: 'go' }>;
        landed = g.to;
        if (g.enters) enters = g.enters;
        i++;
      }
    }
    this.setStage(a, true);
    if (landed) a.body.place(landed.x, landed.z, face, this.heightAt(landed.x, landed.z));
    if (enters !== undefined) a.inside = enters;
    a.si = i;
    const next = a.steps[i];
    if (next?.t === 'sit') {
      a.body.sitDown(next.seat, 0.01);
      a.body.idle(0.02);
    } else if (next?.t === 'lie') {
      a.body.lieDown(next.pose, 0.01);
      a.body.idle(0.02);
    }
  }

  private remoteLoop(stops: readonly Point2[], anim: ActionAnimation = 'harvest', face?: number): Step[] {
    const steps: Step[] = [];
    for (const p of stops) steps.push({ t: 'go', to: p, direct: true }, { t: 'wait', seconds: 9 + Math.random() * 5, anim, every: anim === 'use' ? 3 : 2.6, ...(face !== undefined ? { face } : {}) });
    steps.push({ t: 'loop', to: 0 });
    return steps;
  }

  private applyGear(a: Actor, s: Step): void {
    if (s.t !== 'gear') return;
    if (s.tool !== undefined) a.body.setTool(s.tool);
    if (s.carry !== undefined) a.body.setCarry(s.carry);
  }

  private setStage(a: Actor, on: boolean): void {
    a.onStage = on;
    a.body.object.visible = on;
    if (!on) {
      a.chat = null;
      if (a.bubble) a.bubble.visible = false;
    }
  }

  // ------------------------------------------------------------------ the frame

  update(dt: number, f: NpcFrame): void {
    const hour = dayPhase(f.now) * 24;
    this.hourNow = hour;
    const day = Math.floor(f.now / DAY_MS);
    // After a load, a night's sleep or a skip, everyone is simply where their day has them.
    const jumped = this.lastNow === null || Math.abs(f.now - this.lastNow - dt * 1000) > 30_000;
    this.lastNow = f.now;
    const grid = this.gridFor(f.colliders);

    // Whose plan changes this frame: everyone gives up their seat first, then takes a new one.
    const changes: Array<{ a: Actor; key: string; make: () => Step[]; home: boolean; snap: boolean }> = [];
    for (const a of this.actors.values()) {
      if (a.kind === 'villager' && !SCHEDULES[a.def!.id]) continue;
      const snap = jumped || a.fresh;
      a.fresh = false;
      if (a.kind === 'villager') {
        const plan = this.villagerPlan(a, hour, f.raining);
        if (plan.key !== a.planKey || snap) changes.push({ a, key: plan.key, make: () => this.villagerSteps(a, plan.activity!, day, f.raining), home: plan.activity?.kind === 'home', snap });
      } else {
        const plan = this.workerPlan(a, hour);
        if (plan.key !== a.planKey || snap) changes.push({ a, key: plan.key, make: () => this.workerSteps(a, plan.phase), home: false, snap });
      }
    }
    for (const c of changes) this.release(c.a);
    // Workers leaving the same building at once go out one after another, nearest the door first
    // (v1.7: two used to walk out of the hut's door inside each other).
    const leaving = new Map<BuildingId, Actor[]>();
    for (const c of changes) {
      if (c.a.kind !== 'worker' || !c.a.inside || c.snap) continue;
      const list = leaving.get(c.a.inside) ?? [];
      list.push(c.a);
      leaving.set(c.a.inside, list);
    }
    const order = new Map<Actor, number>();
    for (const [id, list] of leaving) {
      const door = doorway(id).in;
      list.sort((p, q) => Math.hypot(p.body.position.x - door.x, p.body.position.z - door.z) - Math.hypot(q.body.position.x - door.x, q.body.position.z - door.z));
      list.forEach((a, i) => order.set(a, i));
    }
    for (const c of changes) {
      this.startPlan(c.a, c.key, c.make());
      const rank = order.get(c.a);
      if (rank && c.a.steps.some((x) => x.t === 'go' && x.leave)) c.a.holdOff = rank * LEAVE_STAGGER;
      if (c.snap) this.snap(c.a);
      else if (!c.a.onStage && c.a.kind === 'villager' && !c.home) this.arrive(c.a);
    }
    for (const a of this.actors.values()) {
      const region = a.kind === 'villager' ? REGION_DAYS[a.def!.id] : undefined;
      if (region) this.updateRegional(a, region, dt, f);
      else if (a.kind === 'villager' && !SCHEDULES[a.def!.id]) this.updateStatic(a, dt, f);
      else this.step(a, dt, f, grid);
    }
    this.chatClock -= dt;
    if (this.chatClock <= 0) {
      this.chatClock = 0.5;
      this.pairChats(f);
    }
    const asep = this.actors.get('npc:kang-asep');
    if (asep) {
      const show = asep.onStage;
      if (show && !this.goats.visible) this.goats.place(asep.body.position, asep.body.facing, f.colliders, f.bounds, this.heightAt);
      this.goats.setVisible(show);
      this.goats.update(dt, asep.body.position, f.colliders, f.bounds, this.heightAt);
    }
  }

  /** Someone coming back from home walks in along their road. */
  private arrive(a: Actor): void {
    const road = a.def ? ROADS_HOME[SCHEDULES[a.def.id]!.road] : ROADS_HOME.west;
    a.body.place(road.away.x, road.away.z, faceTowards(road.away, road.edge), this.heightAt(road.away.x, road.away.z));
    a.inside = null;
    this.setStage(a, true);
  }

  /**
   * The villagers of the outer regions (v1.9) between home, their field and their workshop, along
   * straight lines kept clear (regionDay.ts). Out of sight and far from the farmer they are simply
   * where their day has them; near the farmer they stop and turn to him.
   */
  private updateRegional(a: Actor, d: RegionDay, dt: number, f: NpcFrame): void {
    const act = regionActivityAt(this.hourNow);
    if (act !== a.regionAct) {
      a.regionAct = act;
      a.best = Infinity;
      a.stuck = 0;
    }
    const spot = d.spots[act];
    const pos = a.body.position;
    const farmerD = Math.hypot(f.player.x - pos.x, f.player.z - pos.z);
    const dx = spot.x - pos.x;
    const dz = spot.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.05 && farmerD > REGION_UNSEEN && !f.visible(pos) && !f.visible(spot)) {
      a.body.place(spot.x, spot.z, spot.face, this.heightAt(spot.x, spot.z));
      a.regionWalking = false;
      return;
    }
    const near = farmerD < 3.2;
    const farmerOnSpot = Math.hypot(spot.x - f.player.x, spot.z - f.player.z) < 0.8 && dist < 1.5;
    if (dist > 0.12 && !near && !farmerOnSpot && a.stuck < 4) {
      a.regionWalking = true;
      const heading = Math.atan2(dx, dz);
      if (Math.abs(Math.atan2(Math.sin(heading - a.body.facing), Math.cos(heading - a.body.facing))) > 1.6) {
        a.body.faceTowards(spot.x, spot.z, dt, 9);
        a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
        return;
      }
      a.body.update(dt, { x: (dx / dist) * REGION_PACE, z: (dz / dist) * REGION_PACE }, false, f.colliders, f.bounds, this.heightAt);
      if (dist < a.best - 0.05) {
        a.best = dist;
        a.stuck = 0;
      } else a.stuck += dt;
      return;
    }
    a.regionWalking = false;
    if (near) a.body.faceTowards(f.player.x, f.player.z, dt, 6);
    else a.body.faceTowards(pos.x + Math.sin(spot.face), pos.z + Math.cos(spot.face), dt, 4);
    a.animTimer -= dt;
    if (!near && spot.anim && dist < 0.6 && a.animTimer <= 0) {
      a.animTimer = (spot.anim === 'use' ? 4 : 6) + a.rng() * 5;
      a.body.playAction(spot.anim);
    }
    a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
  }

  /** Villagers far off in the other regions keep to their place, working now and then. */
  private updateStatic(a: Actor, dt: number, f: NpcFrame): void {
    const pos = a.body.position;
    const near = Math.hypot(f.player.x - pos.x, f.player.z - pos.z) < 3.2;
    if (near) a.body.faceTowards(f.player.x, f.player.z, dt, 6);
    else a.body.faceTowards(pos.x + Math.sin(a.def!.home.facing), pos.z + Math.cos(a.def!.home.facing), dt, 3);
    a.animTimer -= dt;
    if (!near && a.animTimer <= 0) {
      a.animTimer = 6 + a.rng() * 6;
      a.body.playAction('harvest');
    }
    a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
  }

  private step(a: Actor, dt: number, f: NpcFrame, grid: NavGrid): void {
    if (!a.onStage) return;
    const pos = a.body.position;
    // Picking things up and starting a round again take no time: done before anything else.
    for (let guard = 0; guard < 8; guard++) {
      const now = a.steps[a.si];
      if (now?.t === 'gear') {
        this.applyGear(a, now);
        a.si++;
      } else if (now?.t === 'loop') a.si = now.to;
      else break;
    }
    const s = a.steps[a.si];
    // Banana leaf over the head while out in the rain (v1.6).
    const indoors = a.inside !== null || a.remote;
    const coveredNow = a.kind === 'worker' ? indoors : indoors || (s?.t !== 'go' && (isCovered(a.label as ActivityKind) || movesUnderCover(a.label as ActivityKind) || a.label === 'shelter'));
    // (A caping is a rain hat already.)
    if (f.raining && !coveredNow && a.body.carrying === 'none' && a.body.rig.hat !== 'caping') a.body.setCarry('leaf');
    else if ((!f.raining || coveredNow) && a.body.carrying === 'leaf') a.body.setCarry('none');

    const playerD = Math.hypot(f.player.x - pos.x, f.player.z - pos.z);
    // Gone home along the road: out of the world once out of sight (or well away from the farmer).
    if (s?.t === 'vanish') {
      if (!f.visible(pos) || playerD > 8) {
        this.setStage(a, false);
        a.si++;
      } else a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
      return;
    }
    // Villagers stop and turn to the farmer when they come close; walkers carry on after a moment,
    // and those at work go back to it after a few seconds (v1.7: they used to stare for as long
    // as the farmer stood there). Talking to them, they keep facing the farmer.
    if (a.kind === 'villager' && playerD < 3.2 && !a.body.inBed) a.greetFor += dt;
    else if (playerD > 4.2) a.greetFor = 0;
    const walking = s?.t === 'go' || s?.t === 'sweep';
    // Sitting down (at the warung, say) goes ahead even with the farmer standing right there.
    const sitting = s?.t === 'sit' || s?.t === 'lie';
    const talking = f.talkingTo === a.id && playerD < 4.2;
    a.greeting = a.kind === 'villager' && !a.body.inBed && !sitting && (talking || (playerD < 3.2 && a.greetFor < (walking ? GREET_WALKING : GREET_STILL)));
    if (a.greeting && !a.body.seated) {
      a.body.faceTowards(f.player.x, f.player.z, dt, 6);
      a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
      return;
    }
    if (a.chat) {
      this.stepChat(a, dt, f);
      return;
    }
    if (!s) {
      a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
      return;
    }
    switch (s.t) {
      case 'gear':
        this.applyGear(a, s);
        a.si++;
        break;
      case 'loop':
        a.si = s.to;
        break;
      case 'remote':
        this.stepRemote(a, s, f);
        break;
      case 'go':
        this.stepGo(a, s, dt, f, grid);
        break;
      case 'sweep':
        this.stepSweep(a, s, dt, f);
        break;
      case 'wait':
        this.stepWait(a, s, dt, f);
        break;
      case 'sit':
        if (!a.body.seated) {
          a.body.sitDown(s.seat);
          a.animTimer = 1.5 + a.rng() * 2;
        }
        a.animTimer -= dt;
        if (s.anim && a.body.isSitting && !a.body.isBusy && a.animTimer <= 0) {
          a.animTimer = (s.every ?? 5) * (0.7 + a.rng() * 0.6);
          a.body.playAction(s.anim);
        }
        a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
        break;
      case 'lie':
        if (!a.body.inBed) a.body.lieDown(s.pose);
        a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
        break;
    }
  }

  /** Workers far away: they leave or reach the far region only where nobody can see. */
  private stepRemote(a: Actor, s: Extract<Step, { t: 'remote' }>, f: NpcFrame): void {
    if (s.stops.length > 0) {
      const first = s.stops[0]!;
      if (f.visible(first)) return;
      a.remote = true;
      a.inside = null;
      a.body.place(first.x, first.z, a.body.facing, this.heightAt(first.x, first.z));
      this.setStage(a, true);
      a.steps = [...a.steps.slice(0, a.si + 1), ...this.remoteLoop(s.stops, s.anim, s.face)];
      a.si++;
      return;
    }
    // Coming back: from the far region to the road's end in the lowland, unseen.
    if (f.visible(a.body.position)) return;
    const road = ROADS_HOME[REGION_ROADS[farRegion(a.worker?.assignment) ?? 'spice-garden'] ?? 'west'];
    a.remote = false;
    a.body.place(road.away.x, road.away.z, faceTowards(road.away, road.edge), this.heightAt(road.away.x, road.away.z));
    a.si++;
  }

  private stepWait(a: Actor, s: Extract<Step, { t: 'wait' }>, dt: number, f: NpcFrame): void {
    a.timer += dt;
    a.animTimer -= dt;
    const pos = a.body.position;
    let face = s.face;
    let anim = s.anim;
    let every = s.every ?? 5;
    if (s.mode === 'vendor') {
      // Bu Sari turns to whoever is at her counter or bringing a sack, and serves them.
      const visitor = this.visitorNear([...MARKET.customers, MARKET.delivery], a);
      // The farmer at the stall is served too (v1.7).
      const farmer = Math.hypot(f.player.x - pos.x, f.player.z - pos.z) < 2.6 ? f.player : null;
      if (visitor || farmer) {
        face = faceTowards(pos, visitor ? visitor.body.position : farmer!);
        anim = 'give';
        every = 3.2;
      } else {
        anim = 'use';
        every = 6;
      }
    } else if (s.mode === 'cook') {
      // Mbok Ijah stirs the wok, serving whoever sits down or stops by for a chat.
      const guest = this.visitorNear([...WARUNG.seats.map((x) => x.stand), WARUNG.side], a, 0.9);
      // The farmer at the warung gets a word now and then too (v1.7).
      const farmer = !guest && Math.hypot(f.player.x - pos.x, f.player.z - pos.z) < 2.4;
      const serve = (guest || farmer) && a.timer % 14 < 4;
      face = serve ? faceTowards(pos, guest ? guest.body.position : f.player) : s.face;
      anim = serve ? (guest && guest.steps[guest.si]?.t === 'sit' ? 'give' : 'talk') : 'stir';
      every = serve ? 2.4 : 1.6;
    } else if (s.mode === 'talk') {
      anim = 'talk';
      every = 3.2;
    }
    if (face !== undefined) a.body.faceTowards(pos.x + Math.sin(face), pos.z + Math.cos(face), dt, 5);
    if (anim && !a.body.isBusy && a.animTimer <= 0) {
      a.animTimer = every * (0.7 + a.rng() * 0.6);
      a.body.playAction(anim);
    }
    a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
    if (a.timer >= s.seconds) {
      a.si++;
      a.timer = 0;
    }
  }

  /** Someone standing at one of these spots (within `r`), other than `self`. */
  private visitorNear(spots: readonly Point2[], self: Actor, r = 0.7): Actor | null {
    for (const other of this.actors.values()) {
      if (other === self || !other.onStage) continue;
      const p = other.body.position;
      if (spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < r) && other.steps[other.si]?.t !== 'go') return other;
    }
    return null;
  }

  private stepSweep(a: Actor, s: Extract<Step, { t: 'sweep' }>, dt: number, f: NpcFrame): void {
    const pos = a.body.position;
    const dx = s.to.x - pos.x;
    const dz = s.to.z - pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) {
      a.si++;
      a.timer = 0;
      return;
    }
    // The farmer standing on the line ahead: that stretch is swept (v1.7: not through them).
    const fx = f.player.x - pos.x;
    const fz = f.player.z - pos.z;
    if (Math.hypot(fx, fz) < FARMER_ROOM && fx * dx + fz * dz > 0) {
      a.si++;
      a.timer = 0;
      return;
    }
    // A stroke of the broom, then a short step along the line.
    if (a.body.isBusy) {
      a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
      return;
    }
    a.timer += dt;
    if (a.timer > 0.55) {
      a.timer = 0;
      a.body.faceTowards(pos.x + dx, pos.z + dz, 1, 30);
      a.body.playAction('sweep');
      return;
    }
    a.body.update(dt, { x: (dx / d) * 0.22, z: (dz / d) * 0.22 }, false, f.colliders, f.bounds, this.heightAt);
  }

  private stepGo(a: Actor, s: Extract<Step, { t: 'go' }>, dt: number, f: NpcFrame, grid: NavGrid): void {
    // Standing up or getting out of bed finishes first.
    if (a.body.seated || a.body.inBed) {
      a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
      return;
    }
    if (a.holdOff > 0) {
      a.holdOff -= dt;
      a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
      return;
    }
    const pos = a.body.position;
    if (!a.route) {
      const route = this.plan(a, s, grid);
      if (!route) {
        this.cannotGo(a, s, f);
        return;
      }
      a.route = route;
      a.ri = 0;
      a.best = Infinity;
      a.stuck = 0;
    }
    // The farmer is someone too (v1.7): a point on the way that they stand on is passed by, and
    // a spot they stand on is reached as near as there is room (people used to walk into them).
    const farmerD = Math.hypot(f.player.x - pos.x, f.player.z - pos.z);
    const goalAt = a.route[a.route.length - 1]!;
    const goalTaken = Math.hypot(goalAt.x - f.player.x, goalAt.z - f.player.z) < FARMER_ON_SPOT;
    if (goalTaken && farmerD < FARMER_ROOM + 0.1 && Math.hypot(goalAt.x - pos.x, goalAt.z - pos.z) < 1.6) {
      this.arrived(a, s);
      return;
    }
    while (a.ri < a.route.length - 1) {
      const p = a.route[a.ri]!;
      if (Math.hypot(p.x - f.player.x, p.z - f.player.z) < FARMER_ON_SPOT && Math.hypot(p.x - pos.x, p.z - pos.z) < 1.4) {
        a.ri++;
        // Passing by the step outside a door (the farmer on it) is being out of the door too.
        if (a.outAt >= 0 && a.ri >= a.outAt) {
          a.inside = null;
          a.outAt = -1;
        }
      } else break;
    }
    const target = a.route[a.ri]!;
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const d = Math.hypot(dx, dz);
    const last = a.ri === a.route.length - 1;
    if (d < (last ? 0.12 : 0.3)) {
      a.ri++;
      a.best = Infinity;
      a.stuck = 0;
      // Through the door and outside: out on the farm now (and a new plan starts from here).
      if (a.outAt >= 0 && a.ri >= a.outAt) {
        a.inside = null;
        a.outAt = -1;
      }
      if (a.ri >= a.route.length) {
        this.arrived(a, s);
        return;
      }
      return;
    }
    // A sharp turn (the way back, a corner inside a building): turn first, then walk (v1.7: they
    // used to set off backwards for a moment while turning).
    const heading = Math.atan2(dx, dz);
    if (Math.abs(Math.atan2(Math.sin(heading - a.body.facing), Math.cos(heading - a.body.facing))) > 1.6) {
      a.body.faceTowards(target.x, target.z, dt, 9);
      a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
      return;
    }
    // Keep a little apart from others walking by, and fall in behind someone just ahead going the
    // same way rather than walking into them (v1.7).
    let mx = dx / d;
    let mz = dz / d;
    let yieldTo = 1;
    const goal = a.route[a.route.length - 1]!;
    const apart = a.inside === null && !s.direct && Math.hypot(goal.x - pos.x, goal.z - pos.z) > 1.5;
    for (const o of this.actors.values()) {
      if (o === a || !o.onStage || o.remote || o.body.inBed) continue;
      const ox = pos.x - o.body.position.x;
      const oz = pos.z - o.body.position.z;
      const od = Math.hypot(ox, oz);
      if (od < 0.01 || od > 1.1) continue;
      const oWalking = o.steps[o.si]?.t === 'go';
      if (oWalking) {
        const ahead = -(ox * dx + oz * dz) / d;
        const side = Math.abs(ox * dz - oz * dx) / d;
        const sameWay = Math.sin(o.body.facing) * dx + Math.cos(o.body.facing) * dz > 0.5 * d;
        if (sameWay && ahead > 0 && ahead < 1.0 && side < 0.5) yieldTo = Math.min(yieldTo, Math.max(0, (ahead - 0.55) / 0.45));
      }
      if (apart && od < 0.85 && (oWalking || !o.body.seated)) {
        mx += (ox / od) * (0.85 - od) * 0.9;
        mz += (oz / od) * (0.85 - od) * 0.9;
      }
    }
    // Round the farmer, anywhere (inside buildings too). One standing in a doorway or a narrow
    // way is waited for a moment, then squeezed past.
    if (a.squeeze > 0) a.squeeze -= dt;
    else if (farmerD < FARMER_ROOM && a.stuck > 1.2) a.squeeze = 2.5;
    if (a.squeeze <= 0 && farmerD > 0.01 && farmerD < FARMER_ROOM) {
      mx -= ((f.player.x - pos.x) / farmerD) * (FARMER_ROOM - farmerD) * 1.4;
      mz -= ((f.player.z - pos.z) / farmerD) * (FARMER_ROOM - farmerD) * 1.4;
    }
    // Never backwards: at most a step to the side.
    const along = (mx * dx + mz * dz) / d;
    if (along < 0.1) {
      mx += (dx / d) * (0.1 - along);
      mz += (dz / d) * (0.1 - along);
    }
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml;
    mz /= ml;
    const speed = (s.speed ?? WALK) * Math.min(1, 0.35 + d / 0.6) * yieldTo;
    a.body.update(dt, { x: mx * speed, z: mz * speed }, false, f.colliders, f.bounds, this.heightAt);
    // Stuck against something (a building put down in the way, a gate): plan again. Waiting
    // behind someone counts for less.
    if (d < a.best - 0.06) {
      a.best = d;
      a.stuck = 0;
    } else {
      a.stuck += yieldTo < 0.3 ? dt * 0.4 : dt;
      // Pressed against something right by the spot: close enough.
      if (last && d < 0.6 && a.stuck > 0.8) {
        this.arrived(a, s);
        return;
      }
      if (a.stuck > 2.2) {
        a.stuck = 0;
        a.replans++;
        a.route = null;
        if (a.replans > 3) this.cannotGo(a, s, f);
      }
    }
  }

  private plan(a: Actor, s: Extract<Step, { t: 'go' }>, grid: NavGrid): Point2[] | null {
    const pos = { x: a.body.position.x, z: a.body.position.z };
    // Already out through the door (nearer the step outside than the point inside it): out.
    if (a.inside && s.leave) {
      const d = doorway(a.inside);
      if (Math.hypot(pos.x - d.stand.x, pos.z - d.stand.z) < Math.hypot(pos.x - d.in.x, pos.z - d.in.z)) a.inside = null;
    }
    const leave = a.inside && s.leave ? s.leave : [];
    // The doorway's points are inside, outside the door, in front: past the second, out.
    a.outAt = leave.length >= 2 ? leave.length - 1 : -1;
    const from = leave.length ? leave[leave.length - 1]! : pos;
    const via = s.via ?? [];
    let middle: Point2[];
    if (s.direct || a.remote) middle = [s.to];
    else {
      const goal = via.length ? via[0]! : s.to;
      const path = grid.findPath(from, goal, s.who ?? (a.kind === 'worker' ? 'worker' : 'villager'));
      if (!path) return null;
      middle = via.length ? [...path, ...via.slice(1), s.to] : path;
    }
    if (via.length && (s.direct || a.remote)) middle = [...via, s.to];
    return [...leave, ...middle];
  }

  /**
   * No way there (shut in by buildings, say): wait a moment and try again, or, where the camera
   * can't see either end, simply be there.
   */
  private cannotGo(a: Actor, s: Extract<Step, { t: 'go' }>, f: NpcFrame): void {
    if (!f.visible(a.body.position) && !f.visible(s.to)) {
      this.warps++;
      a.body.place(s.to.x, s.to.z, s.face ?? a.body.facing, this.heightAt(s.to.x, s.to.z));
      this.arrived(a, s);
      return;
    }
    a.route = null;
    a.holdOff = 3;
    a.replans = Math.min(a.replans, 2);
  }

  private arrived(a: Actor, s: Extract<Step, { t: 'go' }>): void {
    a.route = null;
    a.replans = 0;
    if (s.enters) a.inside = s.enters;
    else if (s.exits || s.leave) a.inside = null;
    a.si++;
    a.timer = 0;
    a.animTimer = 0.8 + a.rng() * 1.5;
  }

  // ------------------------------------------------------------------ chats

  private chatReady(a: Actor): boolean {
    if (a.kind !== 'villager' || !a.onStage || a.chat || a.greeting || a.chatCooldown > 0 || a.body.seated || a.body.isBusy) return false;
    if (!SCHEDULES[a.def!.id]) return false;
    const s = a.steps[a.si];
    if (!s || (s.t !== 'go' && s.t !== 'wait')) return false;
    if (s.t === 'wait' && (s.mode === 'vendor' || s.mode === 'cook')) return false;
    return a.label !== 'carry' && a.label !== 'sweep' && a.label !== 'home' && a.label !== 'shelter';
  }

  private pairChats(f: NpcFrame): void {
    const list = [...this.actors.values()];
    for (const a of list) if (a.chatCooldown > 0) a.chatCooldown -= 0.5;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      if (!this.chatReady(a)) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (!this.chatReady(b)) continue;
        const d = Math.hypot(a.body.position.x - b.body.position.x, a.body.position.z - b.body.position.z);
        if (d > 2.3 || d < 0.5) continue;
        if (a.rng() > 0.6) {
          a.chatCooldown = b.chatCooldown = 25;
          continue;
        }
        const length = 6 + a.rng() * 4;
        a.chat = { partner: b, left: length, speakFor: 1.8, speaking: true };
        b.chat = { partner: a, left: length, speakFor: 1.8, speaking: false };
        a.chatCooldown = b.chatCooldown = 90 + a.rng() * 60;
        break;
      }
    }
    void f;
  }

  private stepChat(a: Actor, dt: number, f: NpcFrame): void {
    const c = a.chat!;
    const other = c.partner;
    c.left -= dt;
    c.speakFor -= dt;
    if (c.speakFor <= 0) {
      c.speaking = !c.speaking;
      c.speakFor = 1.6 + a.rng() * 1.2;
    }
    a.body.faceTowards(other.body.position.x, other.body.position.z, dt, 6);
    if (c.speaking && !a.body.isBusy) a.body.playAction('talk');
    if (a.bubble) a.bubble.visible = c.speaking;
    a.body.update(dt, { x: 0, z: 0 }, false, f.colliders, f.bounds, this.heightAt);
    if (c.left <= 0 || !other.onStage || other.chat?.partner !== a) {
      a.chat = null;
      if (a.bubble) a.bubble.visible = false;
      a.route = null;
    }
  }
}
