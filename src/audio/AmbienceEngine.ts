import type { AmbienceMix } from '../environment/environment';

/**
 * Environmental audio synthesized with WebAudio: no audio files, so nothing to license.
 * Layers: birdsong by day, crickets at night, rain and wind. Starts on the first user
 * gesture, as browsers require, and does nothing where WebAudio is unavailable.
 */
export class AmbienceEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambience: GainNode | null = null;
  /** Effects go straight to the master volume, not through the nature-sounds volume. */
  private effects: GainNode | null = null;
  private rain: GainNode | null = null;
  private wind: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  /** The mill's engine and huller (v1.5), built on first use. */
  private machine: GainNode | null = null;
  private nextBird = 0;
  private nextCricket = 0;
  private volumes = { master: 0.7, ambience: 0.8, muted: false };
  private readonly cleanup: Array<() => void> = [];

  constructor() {
    const start = (): void => this.start();
    window.addEventListener('pointerdown', start);
    window.addEventListener('keydown', start);
    this.cleanup.push(() => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    });
  }

  private start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.ambience = ctx.createGain();
    this.ambience.connect(this.master);
    this.effects = ctx.createGain();
    this.effects.gain.value = 0.9;
    this.effects.connect(this.master);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;

    const loop = (filterType: BiquadFilterType, freq: number, q: number): GainNode => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.ambience!);
      src.start();
      return gain;
    };
    this.rain = loop('bandpass', 1800, 0.6);
    this.wind = loop('lowpass', 380, 0.7);
    this.applyVolumes();
  }

  setVolumes(master: number, ambience: number, muted: boolean): void {
    this.volumes = { master, ambience, muted };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.ambience) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.muted ? 0 : this.volumes.master, t, 0.1);
    this.ambience.gain.setTargetAtTime(this.volumes.ambience, t, 0.1);
  }

  /**
   * The mill running nearby (v1.5): the thump of a small diesel engine and the rattle of the
   * huller, `level` 0 (silent, or far away) to 1 (standing beside it).
   */
  setMachine(level: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.effects || !this.noise) return;
    if (!this.machine) {
      if (level <= 0) return;
      const out = ctx.createGain();
      out.gain.value = 0;
      out.connect(this.effects);
      // Engine: a low sawtooth, muffled, pulsing like a single-cylinder diesel.
      const engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 46;
      const muffle = ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      muffle.frequency.value = 200;
      const pulse = ctx.createGain();
      pulse.gain.value = 0.6;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 9;
      const depth = ctx.createGain();
      depth.gain.value = 0.4;
      lfo.connect(depth).connect(pulse.gain);
      engine.connect(muffle).connect(pulse).connect(out);
      // Huller: grain rattling through steel, a band of noise.
      const rattle = ctx.createBufferSource();
      rattle.buffer = this.noise;
      rattle.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      band.Q.value = 0.9;
      const rattleGain = ctx.createGain();
      rattleGain.gain.value = 0.35;
      rattle.connect(band).connect(rattleGain).connect(out);
      engine.start();
      lfo.start();
      rattle.start();
      this.machine = out;
    }
    this.machine.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.12, ctx.currentTime, 0.25);
  }

  /** Called a few times per second with the current mix. */
  update(mix: AmbienceMix): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    this.rain?.gain.setTargetAtTime(mix.rain * 0.22, t, 1.5);
    this.wind?.gain.setTargetAtTime(mix.wind * 0.06, t, 2);
    if (mix.birds > 0.05 && t >= this.nextBird) {
      this.chirp(t, mix.birds);
      this.nextBird = t + 0.8 + Math.random() * (5 / mix.birds);
    }
    if (mix.crickets > 0.05 && t >= this.nextCricket) {
      this.cricket(t, mix.crickets);
      this.nextCricket = t + 0.35 + Math.random() * 0.9;
    }
  }

  private tone(t: number, from: number, to: number, duration: number, gain: number, type: OscillatorType = 'sine', bus: GainNode | null = this.ambience): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + duration * 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(bus!);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  /** A short songbird phrase: two to four rising and falling notes. */
  private chirp(t: number, level: number): void {
    const base = 2200 + Math.random() * 1800;
    const notes = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      const start = t + i * (0.09 + Math.random() * 0.05);
      const up = Math.random() > 0.5;
      this.tone(start, base * (up ? 0.9 : 1.15), base * (up ? 1.2 : 0.85), 0.08 + Math.random() * 0.05, 0.05 * level);
    }
  }

  /** A cricket: a quick burst of high pulses. */
  private cricket(t: number, level: number): void {
    const f = 4200 + Math.random() * 600;
    for (let i = 0; i < 3; i++) this.tone(t + i * 0.045, f, f * 1.02, 0.03, 0.018 * level, 'triangle');
  }

  /** A short burst of filtered noise: the crack of an axe or the hiss of a sickle. */
  private burst(t: number, filterType: BiquadFilterType, from: number, to: number, q: number, duration: number, gain: number): void {
    const ctx = this.ctx!;
    if (!this.noise || !this.effects) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(g).connect(this.effects);
    src.start(t, Math.random() * 1.5);
    src.stop(t + duration + 0.02);
  }

  /** Small feedback sounds. */
  playEffect(kind: 'harvest' | 'coin' | 'place' | 'chop' | 'swish' | 'fill' | 'pump' | 'rattle' | 'chirp' | 'flutter' | 'splash' | 'reel' | 'snap'): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.master) return;
    const t = ctx.currentTime;
    const fx = this.effects;
    if (kind === 'chop') {
      // A woody knock: a sharp crack over a low, quickly damped body.
      this.burst(t, 'bandpass', 1900, 700, 2.2, 0.09, 0.32);
      this.tone(t, 190, 95, 0.14, 0.2, 'triangle', fx);
    } else if (kind === 'swish') {
      // A sickle through grass: a soft, falling hiss.
      this.burst(t, 'bandpass', 5200, 1500, 0.9, 0.26, 0.1);
    } else if (kind === 'fill') {
      // The bucket drops into the water with a plop and a splash, then the can fills: a low
      // gurgle rising as it gets full, with a few bubbles.
      this.tone(t + 0.55, 320, 110, 0.12, 0.16, 'sine', fx);
      this.burst(t + 0.55, 'lowpass', 2600, 500, 0.7, 0.22, 0.14);
      this.burst(t + 0.85, 'bandpass', 380, 900, 3, 0.5, 0.12);
      for (let i = 0; i < 4; i++) {
        const f = 520 + i * 90 + Math.random() * 60;
        this.tone(t + 0.88 + i * 0.1, f, f * 1.6, 0.05, 0.05, 'sine', fx);
      }
    } else if (kind === 'pump') {
      // A small diesel pulled into life: a few uneven coughs, then a steady putter with the
      // water gushing (v1.7).
      for (let i = 0; i < 3; i++) this.burst(t + i * 0.22, 'lowpass', 420, 160, 1.2, 0.12, 0.22);
      for (let i = 0; i < 22; i++) this.tone(t + 0.7 + i * 0.11, 70, 52, 0.07, 0.14, 'square', fx);
      this.burst(t + 1.0, 'bandpass', 900, 600, 0.6, 1.6, 0.08);
    } else if (kind === 'rattle') {
      // Tin cans on a rope, shaken: bright metallic clanks, scattered.
      for (let i = 0; i < 12; i++) {
        const at = t + i * 0.07 + Math.random() * 0.05;
        this.burst(at, 'bandpass', 2600 + Math.random() * 1800, 1200, 6, 0.06, 0.14);
        this.tone(at, 1400 + Math.random() * 900, 1100, 0.05, 0.03, 'triangle', fx);
      }
    } else if (kind === 'chirp') {
      // A flock of small birds arriving: quick high chirps.
      for (let i = 0; i < 9; i++) {
        const at = t + i * 0.09 + Math.random() * 0.06;
        const f = 3200 + Math.random() * 1400;
        this.tone(at, f, f * 1.25, 0.05, 0.035, 'sine', fx);
      }
    } else if (kind === 'flutter') {
      // Wings: a soft rushing flutter.
      for (let i = 0; i < 6; i++) this.burst(t + i * 0.05, 'bandpass', 1800, 900, 1.4, 0.08, 0.09);
    } else if (kind === 'splash') {
      // A fish thrashing at the surface, or dropped back in (v1.11): a plop and a spray.
      this.tone(t, 260 + Math.random() * 80, 120, 0.1, 0.12, 'sine', fx);
      this.burst(t, 'bandpass', 1800 + Math.random() * 600, 900, 0.8, 0.22, 0.13);
    } else if (kind === 'reel') {
      // The reel's ratchet: one small click.
      this.burst(t, 'highpass', 3800, 500, 1.5, 0.025, 0.07);
    } else if (kind === 'snap') {
      // The line snaps: a sharp twang falling away.
      this.tone(t, 1250, 420, 0.22, 0.14, 'sawtooth', fx);
      this.burst(t, 'highpass', 4200, 900, 2, 0.05, 0.12);
    } else if (kind === 'harvest') this.tone(t, 420, 760, 0.16, 0.12, 'sine', fx);
    else if (kind === 'coin') {
      this.tone(t, 1320, 1320, 0.09, 0.07, 'triangle', fx);
      this.tone(t + 0.08, 1760, 1760, 0.14, 0.07, 'triangle', fx);
    } else this.tone(t, 220, 140, 0.18, 0.12, 'triangle', fx);
  }

  dispose(): void {
    for (const fn of this.cleanup) fn();
    void this.ctx?.close();
    this.ctx = null;
  }
}
