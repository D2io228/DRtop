import { CALLS, CHORUS, type CallId } from '../engine/config';
import type { Mixer } from './Mixer';
import type { Scene } from './Scene';
import type { Synth } from './Synth';

/** The hour as the ear knows it: how dark it is, and how much of a dusk or a dawn there is. */
export interface Hour {
  readonly night: number;
  readonly dusk: number;
  readonly dawn: number;
}

/** Plays a call into `out` from `at` on. */
type Voice = (s: Synth, out: AudioNode, at: number) => void;

const IDS = Object.keys(CALLS) as CallId[];

/** How much there is of what each of them needs, 0..1 and more: its place, its hour, and dry, quiet air. */
export function chanceOf(id: CallId, scene: Scene, { night, dusk, dawn }: Hour): number {
  const { rain, gale, forest, ocean, marsh, people, snow, meadow, flakes } = scene;
  const fair = (1 - Math.min(1, rain * 1.4)) * (1 - 0.7 * gale) * (1 - flakes);
  const day = 1 - night;
  switch (id) {
    case 'bird':
      return forest * day * (1 + (CHORUS.dawn - 1) * dawn + (CHORUS.dusk - 1) * dusk) * fair;
    case 'owl':
      return forest * night * (1 - dawn) * fair;
    case 'frog':
      // They like the rain.
      return marsh * Math.max(night, dusk) * meadow * (1 - 0.6 * gale);
    case 'rooster':
      return people > 0 && scene.town ? dawn * fair : 0;
    case 'gull':
      return Math.min(1, 4 * ocean * (1 - ocean)) * day * (1 - 0.6 * rain);
    case 'goose':
      return day * fair;
    case 'crow':
      return Math.min(1, forest + 0.6 * (1 - ocean)) * day * Math.min(1, 0.4 + snow + dusk) * fair;
  }
}

/** Animals nobody sees: a call now and then, never twice the same, from anywhere on screen. */
export class Calls {
  constructor(
    private readonly mixer: Mixer,
    private readonly synth: Synth,
  ) {}

  update(scene: Scene, season: number, hour: Hour, zoom: number, seconds: number): void {
    const { rng } = this.synth;
    for (const id of IDS) {
      const { rate, zoom: from } = CALLS[id];
      if (zoom < from || rng.float() > rate[season] * chanceOf(id, scene, hour) * seconds) continue;
      this.call(id, scene.close);
    }
  }

  private call(id: CallId, close: number): void {
    const { ctx, rng } = this.synth;
    const pan = new StereoPannerNode(ctx, { pan: rng.range(-0.8, 0.8) });
    const out = new GainNode(ctx, { gain: CALLS[id].gain * rng.range(0.35, 1) * (0.4 + 0.6 * close) });
    out.connect(pan).connect(this.mixer.air);
    pan.connect(new GainNode(ctx, { gain: 0.35 })).connect(this.mixer.ambience.wet);
    // A flock crosses the sky.
    if (id === 'goose') pan.pan.linearRampToValueAtTime(-pan.pan.value, ctx.currentTime + 4);
    VOICES[id](this.synth, out, ctx.currentTime + 0.02);
  }
}

const VOICES: Record<CallId, Voice> = {
  /** A few quick notes. */
  bird(s, out, at) {
    const { rng } = s;
    const base = rng.range(2300, 4300);
    const bend = rng.pick([1.35, 1.18, 0.8, 0.7]);
    const beat = rng.range(0.07, 0.16);
    for (let k = rng.int(2, 6); k > 0; k--) {
      const f = base * rng.pick([1, 1, 1.12, 0.89, 1.26]);
      s.tone(out, at, { from: f, to: f * bend, gain: rng.range(0.5, 1), rise: 0.008, fall: beat * 0.75, vibrato: rng.chance(0.3) ? [34, 90] : undefined });
      at += beat * rng.pick([1, 1, 1, 2]);
    }
  },
  /** Hoo — hoo-hoo, hooo. */
  owl(s, out, at) {
    const f = s.rng.range(330, 410);
    for (const [when, long, step] of [[0, 0.3, 1], [0.62, 0.12, 1], [0.85, 0.12, 1.02], [1.12, 0.55, 0.97]] as const) {
      s.tone(out, at + when, { from: f * step * 1.04, to: f * step * 0.94, gain: 1, rise: 0.05, hold: long * 0.4, fall: long, vibrato: [6, 14] });
      s.hiss(out, at + when, { color: 'pink', filter: { type: 'bandpass', f: f * 1.6, q: 4 }, gain: 0.25, rise: 0.04, fall: long });
    }
  },
  frog(s, out, at) {
    const f = s.rng.range(96, 150);
    const pace = s.rng.range(0.2, 0.34);
    for (let k = s.rng.int(2, 5); k > 0; k--, at += pace) {
      s.tone(out, at, { wave: 'sawtooth', from: f, to: f * 1.5, gain: 1.6, rise: 0.02, hold: 0.05, fall: 0.1, tremolo: [38, 0.9], filter: { type: 'bandpass', f: f * 7, to: f * 9, q: 4 } });
    }
  },
  /** Three short notes, and a long one that falls. */
  rooster(s, out, at) {
    const p = s.rng.range(0.88, 1.1);
    for (const [when, from, to, hold, fall] of [[0, 560, 720, 0.05, 0.08], [0.19, 720, 860, 0.05, 0.08], [0.37, 700, 940, 0.06, 0.1], [0.6, 1020, 690, 0.42, 0.4]] as const) {
      s.tone(out, at + when, { wave: 'sawtooth', from: from * p, to: to * p, gain: 1, rise: 0.025, hold, fall, vibrato: [9, 28], filter: { type: 'bandpass', f: 1650 * p, q: 1.6 } });
      s.tone(out, at + when, { from: from * p * 2, to: to * p * 2, gain: 0.3, rise: 0.02, hold, fall });
    }
  },
  gull(s, out, at) {
    const f = s.rng.range(1250, 1650);
    for (let k = s.rng.int(2, 6); k > 0; k--, at += s.rng.range(0.24, 0.36)) {
      s.tone(out, at, { wave: 'triangle', from: f * 1.18, to: f * 0.74, gain: 1, rise: 0.02, hold: 0.04, fall: 0.17, vibrato: [22, 60], filter: { type: 'bandpass', f: f * 1.5, q: 1.2 } });
    }
  },
  /** Many voices, near and far, that answer each other. */
  goose(s, out, at) {
    for (let k = s.rng.int(9, 16); k > 0; k--, at += s.rng.range(0.12, 0.42)) {
      const f = s.rng.pick([410, 455, 520, 560]) * s.rng.range(0.97, 1.03);
      s.tone(out, at, { wave: 'sawtooth', from: f, to: f * 0.8, gain: s.rng.range(0.25, 1), rise: 0.015, hold: 0.05, fall: 0.11, filter: { type: 'bandpass', f: f * 2.6, q: 3 } });
    }
  },
  crow(s, out, at) {
    const f = s.rng.range(410, 500);
    for (let k = s.rng.int(1, 4); k > 0; k--, at += s.rng.range(0.42, 0.56)) {
      s.tone(out, at, { wave: 'sawtooth', from: f * 1.08, to: f * 0.86, gain: 1, rise: 0.02, hold: 0.1, fall: 0.14, tremolo: [61, 0.85], filter: { type: 'bandpass', f: 1500, to: 1150, q: 1.8 } });
      s.hiss(out, at, { filter: { type: 'bandpass', f: 1900, q: 1.5 }, gain: 0.35, rise: 0.02, hold: 0.08, fall: 0.13, tremolo: [61, 0.8] });
    }
  },
};
