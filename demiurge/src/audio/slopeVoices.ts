import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What comes down a slope. */
export const SLOPE_VOICES = {
  /** Wet earth on the move: a long, uneven roar with thuds in it, and roots that tear. */
  landslide(s, out, at, p) {
    s.tone(out, at, { from: 52 * p, to: 30 * p, gain: 0.75, rise: 0.25, hold: 0.7, fall: 1.4, tremolo: [6, 0.5] });
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 330 * p, to: 150 * p, q: 0.8 }, gain: 1.8, rise: 0.22, hold: 0.9, fall: 1.7, tremolo: [7, 0.5] });
    for (let k = 0; k < 7; k++) {
      const when = at + 0.15 + k * s.rng.range(0.14, 0.27);
      s.tone(out, when, { from: s.rng.range(70, 120) * p, to: 38 * p, gain: s.rng.range(0.2, 0.5), rise: 0.004, fall: s.rng.range(0.1, 0.22) });
      if (k % 2 === 0) s.hiss(out, when, { filter: { type: 'bandpass', f: s.rng.range(900, 2200) * p, q: 1.8 }, gain: s.rng.range(0.1, 0.24), rise: 0.002, fall: 0.06 });
    }
    return s.hiss(out, at + 0.2, { color: 'pink', filter: { type: 'bandpass', f: 520 * p, to: 260 * p, q: 0.7 }, gain: 0.45, rise: 0.4, hold: 0.6, fall: 1.5, tremolo: [11, 0.6] });
  },
  /** Thunder wrapped in wool, and a wind of ice that runs ahead of it. */
  avalanche(s, out, at, p) {
    s.tone(out, at, { from: 44 * p, to: 24 * p, gain: 0.95, rise: 0.35, hold: 0.8, fall: 2, tremolo: [3.4, 0.4] });
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 260 * p, to: 120 * p, q: 0.7 }, gain: 1.8, rise: 0.4, hold: 1, fall: 2.2, tremolo: [4.5, 0.4] });
    s.hiss(out, at + 0.15, { filter: { type: 'highpass', f: 3600 * p, to: 2400 * p, q: 0.4 }, gain: 0.09, rise: 0.8, hold: 0.5, fall: 1.8 });
    return s.hiss(out, at + 0.1, { color: 'pink', filter: { type: 'bandpass', f: 460 * p, to: 900 * p, q: 0.5 }, gain: 0.55, rise: 0.9, hold: 0.5, fall: 1.9, tremolo: [2.2, 0.3] });
  },
  /** Boulders that leap from ledge to ledge, each blow a little farther away. */
  rocks(s, out, at, p) {
    let when = at;
    for (let k = 0; k < 8; k++) {
      const loud = 0.95 - k * 0.085;
      const f = s.rng.range(0.8, 1.25) * p;
      s.tone(out, when, { wave: 'triangle', from: 210 * f, to: 70 * f, gain: 0.6 * loud, rise: 0.002, fall: 0.13 });
      s.hiss(out, when, { filter: { type: 'bandpass', f: 1500 * f, to: 480 * f, q: 1.1 }, gain: 0.75 * loud, rise: 0.001, fall: 0.09 });
      when += s.rng.range(0.09, 0.24);
    }
    return s.hiss(out, at + 0.1, { color: 'brown', filter: { type: 'lowpass', f: 620 * p, to: 210 * p, q: 0.7 }, gain: 1, rise: 0.15, hold: 0.7, fall: 1.2, tremolo: [13, 0.7] });
  },
} satisfies Record<string, Voice>;
