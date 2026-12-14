import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { DAY_MS } from '../../src/config/environment';
import type { WorkerState } from '../../src/game/state';
import { World } from '../../src/world/World';

/**
 * v1.7: villagers and workers watched frame by frame over a whole day (with the farmer standing
 * at different places, and a shower), looking for movements that look wrong: jumping while seen,
 * walking backwards, turning on the spot, a walk cycle standing still or gliding without one,
 * two people inside each other, someone inside the farmer, walking without getting anywhere,
 * and staring at the farmer for as long as they stand there.
 */
type A = { id: string; body: { position: { x: number; z: number; y: number }; facing: number; seated: boolean; inBed: boolean; rig: { root: { position: { x: number; y: number; z: number }; rotation: { x: number; y: number } } }; walkPhase: number; carrying: string }; onStage: boolean; remote: boolean; greeting: boolean; steps: Array<{ t: string }>; si: number; inside: string | null; chat: unknown };
const worker = (id: string, kind: string, assignment: string | null) => ({ id, kind, name: id, level: 1, assignment, replant: false, recipeId: null, keep: 10, lastRoundAt: 0, rounds: 0 }) as unknown as WorkerState;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function audit(opts: { player: { x: number; z: number }; rain?: (h: number) => boolean; from?: number; to?: number }) {
  const world = new World(new AssetCache(), 1);
  world.npcs.syncWorkers([worker('w1', 'field', 'tropical-lowland'), worker('w2', 'production', 'corn-mill'), worker('w3', 'warehouse', 'barn'), worker('w4', 'field', null)]);
  const actors = [...((world.npcs as unknown as { actors: Map<string, A> }).actors.values())];
  const dt = 1 / 30;
  let now = 3 * DAY_MS + ((opts.from ?? 4.5) / 24) * DAY_MS;
  const end = 3 * DAY_MS + ((opts.to ?? 23.5) / 24) * DAY_MS;
  const prev = new Map<string, { x: number; z: number; f: number; rx: number; rz: number; ry: number; wp: number; present: boolean; dx: number; dz: number }>();
  const issues = new Map<string, string[]>();
  const add = (kind: string, msg: string) => { const l = issues.get(kind) ?? []; if (l.length < 6) l.push(msg); issues.set(kind, l); counts.set(kind, (counts.get(kind) ?? 0) + 1); };
  const counts = new Map<string, number>();
  const spin = new Map<string, number>();
  const flips = new Map<string, number[]>();
  const stuckAt = new Map<string, { x: number; z: number; t: number }>();
  const greetT = new Map<string, number>();
  const moonT = new Map<string, number>();
  const overlapT = new Map<string, number>();
  let t = 0;
  while (now < end) {
    const hour = ((now % DAY_MS) / DAY_MS) * 24;
    world.npcs.update(dt, { now, player: opts.player, colliders: world.npcColliders, bounds: world.bounds, raining: opts.rain?.(hour) ?? false, visible: () => true });
    now += dt * 1000; t += dt;
    const h = hour.toFixed(2);
    for (const a of actors) {
      const b = a.body; const present = a.onStage && !a.remote;
      const r = b.rig.root;
      const cur = { x: b.position.x, z: b.position.z, f: b.facing, rx: r.position.x, rz: r.position.z, ry: r.rotation.y, wp: b.walkPhase, present, dx: 0, dz: 0 };
      const p = prev.get(a.id);
      const step = a.steps[a.si]?.t ?? 'none';
      const tag = `${a.id} h${h} ${step}${a.inside ? ' in ' + a.inside : ''}`;
      if (p && p.present && present) {
        const dx = cur.x - p.x, dz = cur.z - p.z; const d = Math.hypot(dx, dz);
        cur.dx = dx; cur.dz = dz;
        const v = d / dt;
        if (d > 0.25) add('teleport (logical)', `${tag} jump ${d.toFixed(2)}m`);
        const vr = Math.hypot(cur.rx - p.rx, cur.rz - p.rz);
        if (vr > 0.25) add('teleport (visual root)', `${tag} root jump ${vr.toFixed(2)}m seated=${b.seated} bed=${b.inBed}`);
        if (v > 0.25 && !b.seated && !b.inBed) {
          const mf = Math.atan2(dx, dz);
          const off = Math.abs(wrap(mf - b.facing));
          if (off > 1.75) add('backwards/sideways walk', `${tag} v=${v.toFixed(2)} off=${off.toFixed(2)}rad`);
          const pd = Math.hypot(p.dx, p.dz);
          if (pd > 1e-4 && (dx * p.dx + dz * p.dz) / (d * pd) < -0.3) {
            const l = (flips.get(a.id) ?? []).filter((x) => t - x < 2); l.push(t); flips.set(a.id, l);
            if (l.length >= 4) { add('jitter (direction flips)', `${tag} ${l.length} flips in 2s at ${cur.x.toFixed(2)},${cur.z.toFixed(2)}`); flips.set(a.id, []); }
          }
        }
        if ((b.seated || b.inBed) && v > 0.6) add('sliding while seated/lying', `${tag} v=${v.toFixed(2)}`);
        const df = Math.abs(wrap(cur.ry - p.ry)) / dt;
        const s = df > 7 ? (spin.get(a.id) ?? 0) + dt : 0; spin.set(a.id, s);
        if (s > 0.35) { add('spinning', `${tag} turn ${df.toFixed(1)}rad/s for ${s.toFixed(2)}s`); spin.set(a.id, -5); }
        const wpd = Math.abs(cur.wp - p.wp);
        const m = wpd > 1e-3 && v < 0.05 && !b.seated && !b.inBed ? (moonT.get(a.id) ?? 0) + dt : 0; moonT.set(a.id, m);
        if (m > 1.2) { add('walk animation standing still', `${tag} for ${m.toFixed(1)}s at ${cur.x.toFixed(2)},${cur.z.toFixed(2)}`); moonT.set(a.id, -30); }
        if (v > 0.3 && wpd < 1e-4 && !b.seated && !b.inBed) add('gliding (moving without walk anim)', `${tag} v=${v.toFixed(2)}`);
      }
      if (present && step === 'go' && !a.chat && !a.greeting) {
        const st = stuckAt.get(a.id);
        if (!st || Math.hypot(cur.x - st.x, cur.z - st.z) > 0.4) stuckAt.set(a.id, { x: cur.x, z: cur.z, t });
        else if (t - st.t > 8) { add('stuck walking', `${tag} at ${cur.x.toFixed(2)},${cur.z.toFixed(2)} for 8s`); stuckAt.set(a.id, { x: cur.x, z: cur.z, t: t + 1e9 }); }
      } else stuckAt.delete(a.id);
      const g = a.greeting ? (greetT.get(a.id) ?? 0) + dt : 0; greetT.set(a.id, g);
      if (g > 8) { add('greeting stuck', `${tag} greeting ${g.toFixed(0)}s`); greetT.set(a.id, -1e9); }
      prev.set(a.id, cur);
    }
    for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
      const a = actors[i]!, c = actors[j]!;
      if (!(a.onStage && !a.remote && c.onStage && !c.remote)) continue;
      if (a.body.inBed || c.body.inBed) continue;
      const ra = a.body.rig.root.position, rc = c.body.rig.root.position;
      const d = Math.hypot(ra.x - rc.x, ra.z - rc.z);
      const key = a.id + '|' + c.id;
      const o = d < 0.45 ? (overlapT.get(key) ?? 0) + dt : 0; overlapT.set(key, o);
      if (o > 1.5) { add('overlapping figures', `${key} h${h} d=${d.toFixed(2)} ${a.steps[a.si]?.t}/${c.steps[c.si]?.t} at ${a.body.position.x.toFixed(2)},${a.body.position.z.toFixed(2)}`); overlapT.set(key, -60); }
    }
    for (const a of actors) {
      if (!(a.onStage && !a.remote) || a.body.inBed) continue;
      const r = a.body.rig.root.position;
      const d = Math.hypot(r.x - opts.player.x, r.z - opts.player.z);
      const k = a.id;
      const o = d < 0.55 ? (overlapT.get(k) ?? 0) + dt : 0; overlapT.set(k, o);
      if (o > 0.6) { add('inside the farmer', `${a.id} h${h} d=${d.toFixed(2)} ${a.steps[a.si]?.t} seated=${a.body.seated} greet=${a.greeting}`); overlapT.set(k, -30); }
    }
  }
  return { counts, issues };
}

const days = [
  { name: 'the farmer far off', player: { x: -30, z: -30 } },
  { name: 'the farmer at the market', player: { x: -8.1, z: 9.4 } },
  { name: 'the farmer at the warung', player: { x: -15.0, z: 8.5 } },
  { name: 'the farmer at the barn, a shower in the morning', player: { x: -8.2, z: 3.2 }, rain: (h: number) => h > 8 && h < 10.5 },
  // Right in front of the workers' door: they wait a moment and squeeze past, out and back in.
  { name: 'the farmer on the step of the worker hut', player: { x: -15.2, z: 3.4 }, squeezes: 6 },
];

describe('villagers and workers move like people', () => {
  for (const day of days) {
    it(day.name, () => {
      const { counts, issues } = audit(day);
      const n = (k: string): number => counts.get(k) ?? 0;
      const why = (k: string): string => (issues.get(k) ?? []).join('; ');
      for (const k of ['teleport (logical)', 'teleport (visual root)', 'spinning', 'walk animation standing still', 'gliding (moving without walk anim)', 'sliding while seated/lying', 'jitter (direction flips)', 'overlapping figures', 'stuck walking', 'greeting stuck']) expect(n(k), `${k}: ${why(k)}`).toBe(0);
      // A step to the side for a frame or two is fine; walking backwards is not.
      expect(n('backwards/sideways walk'), why('backwards/sideways walk')).toBeLessThanOrEqual(3);
      // Someone may squeeze past a farmer standing in a doorway, once in a while.
      expect(n('inside the farmer'), why('inside the farmer')).toBeLessThanOrEqual(day.squeezes ?? 3);
    }, 120_000);
  }
});
