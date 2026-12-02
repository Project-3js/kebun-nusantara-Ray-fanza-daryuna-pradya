import * as THREE from 'three';

/** A torch flame or lantern that lights its surroundings at night (world position of the flame). */
export interface LightSource {
  id: string;
  x: number;
  y: number;
  z: number;
  /** How much the flame flickers (0 steady … 1 wild): torches more than lanterns. */
  flicker: number;
}

/**
 * Real lights per graphics quality. Every real light costs a little on every lit pixel, so
 * only the nearest flames get one; the others glow (flame halo and a soft pool of light on
 * the ground) without lighting what is around them.
 */
export const LIGHT_BUDGET: Readonly<Record<'high' | 'balanced' | 'low', number>> = { high: 4, balanced: 2, low: 1 };
/** Flames further than this from the farmer never take a real light. */
export const LIGHT_REACH = 32;
/** A flame that already has a light keeps it until another is this much nearer (no flip-flopping). */
const KEEP_MARGIN = 2;
/** Seconds for a light to fade in or out when it moves to another flame. */
const FADE_SECONDS = 0.6;
const COLOR = '#ffa04a';
const INTENSITY = 7;
const RANGE = 9;
const DECAY = 1.5;

/**
 * The flames that should have a real light: nearest to `from` first, within `reach`. Flames
 * in `keep` (they already have one) count as KEEP_MARGIN nearer, so a light only moves when
 * another flame is clearly closer.
 */
export function nearestSources(
  sources: readonly LightSource[],
  from: { x: number; z: number },
  count: number,
  keep: ReadonlySet<string> = new Set(),
  reach = LIGHT_REACH,
): LightSource[] {
  if (count <= 0) return [];
  return sources
    .map((s) => ({ s, d: Math.hypot(s.x - from.x, s.z - from.z) }))
    .filter((e) => e.d <= reach)
    .map((e) => ({ s: e.s, rank: e.d - (keep.has(e.s.id) ? KEEP_MARGIN : 0) }))
    .sort((a, b) => a.rank - b.rank || (a.s.id < b.s.id ? -1 : a.s.id > b.s.id ? 1 : 0))
    .slice(0, count)
    .map((e) => e.s);
}

interface Slot {
  light: THREE.PointLight;
  id: string | null;
  /** 0–1: how far the light has faded in on its flame. */
  level: number;
  flicker: number;
  phase: number;
}

export interface TorchLightState {
  id: string | null;
  level: number;
  intensity: number;
  x: number;
  y: number;
  z: number;
}

/**
 * A small fixed pool of shadowless point lights handed to the flames nearest the farmer at
 * night. The pool never grows or shrinks with the number of torches (that would make every
 * material rebuild its shader); unused lights simply stay dark.
 */
export class TorchLights {
  readonly group = new THREE.Group();
  private readonly slots: Slot[] = [];

  constructor(budget: number) {
    this.group.name = 'torch-lights';
    this.setBudget(budget);
  }

  get budget(): number {
    return this.slots.length;
  }

  /** Changes how many real lights there are (only when the graphics quality changes). */
  setBudget(count: number): void {
    while (this.slots.length > count) {
      const slot = this.slots.pop()!;
      this.group.remove(slot.light);
      slot.light.dispose();
    }
    while (this.slots.length < count) {
      const light = new THREE.PointLight(COLOR, 0, RANGE, DECAY);
      light.castShadow = false;
      light.name = `torch-light-${this.slots.length}`;
      this.group.add(light);
      this.slots.push({ light, id: null, level: 0, flicker: 0, phase: this.slots.length * 1.7 });
    }
  }

  /** How far a flame's real light has faded in (0 when it has none). */
  level(id: string): number {
    for (const slot of this.slots) if (slot.id === id) return slot.level;
    return 0;
  }

  update(dt: number, sources: readonly LightSource[], from: { x: number; z: number }, night: number, time: number): void {
    const byId = new Map(sources.map((s) => [s.id, s]));
    const held = new Set<string>();
    for (const slot of this.slots) if (slot.id !== null) held.add(slot.id);
    const wanted = night > 0 ? nearestSources(sources, from, this.slots.length, held) : [];
    const wantedIds = new Set(wanted.map((s) => s.id));
    const step = Math.max(0, dt) / FADE_SECONDS;

    for (const slot of this.slots) {
      if (slot.id === null) continue;
      const source = byId.get(slot.id);
      if (!source) {
        // Its torch was stored or sold: let go at once, nothing is left to light.
        slot.id = null;
        slot.level = 0;
        continue;
      }
      // Follows a torch that was moved.
      slot.light.position.set(source.x, source.y, source.z);
      slot.flicker = source.flicker;
      if (wantedIds.has(slot.id)) slot.level = Math.min(1, slot.level + step);
      else {
        slot.level = Math.max(0, slot.level - step);
        if (slot.level === 0) slot.id = null;
      }
    }

    for (const source of wanted) {
      if (this.slots.some((s) => s.id === source.id)) continue;
      const free = this.slots.find((s) => s.id === null);
      // Every light is still fading out somewhere else; this flame gets one next frame.
      if (!free) break;
      free.id = source.id;
      free.level = Math.min(1, step);
      free.flicker = source.flicker;
      free.light.position.set(source.x, source.y, source.z);
    }

    for (const slot of this.slots) {
      const wobble = 0.5 + 0.3 * Math.sin(time * 9.3 + slot.phase) + 0.2 * Math.sin(time * 23.7 + slot.phase * 2.3);
      const flicker = 1 - 0.22 * slot.flicker * wobble;
      slot.light.intensity = slot.id === null ? 0 : INTENSITY * slot.level * night * flicker;
    }
  }

  /** The lights as they are now, for diagnostics and tests. */
  state(): TorchLightState[] {
    return this.slots.map((s) => ({ id: s.id, level: s.level, intensity: s.light.intensity, x: s.light.position.x, y: s.light.position.y, z: s.light.position.z }));
  }
}
