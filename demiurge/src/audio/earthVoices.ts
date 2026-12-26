import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What the ground sounds like when it moves. */
export const EARTH_VOICES = {
  /** So deep that it is felt first; then stone grinds on stone, and everything loose rattles. */
  quake(s, out, at, p) {
    s.tone(out, at, { from: 34 * p, to: 25 * p, gain: 1, rise: 0.4, hold: 1.5, fall: 2, tremolo: [7, 0.45] });
    s.tone(out, at + 0.1, { wave: 'sawtooth', from: 47 * p, to: 33 * p, gain: 0.5, rise: 0.3, hold: 1.2, fall: 1.7, tremolo: [11, 0.7], filter: { type: 'lowpass', f: 210 * p, to: 110 * p, q: 1 } });
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 190 * p, to: 110 * p, q: 0.8 }, gain: 1.9, rise: 0.25, hold: 1.7, fall: 2.3, tremolo: [8, 0.55] });
    for (let k = 0; k < 9; k++) {
      const rattle = { type: 'bandpass', f: s.rng.range(500, 1500) * p, q: 1.6 } as const;
      s.hiss(out, at + 0.25 + k * s.rng.range(0.13, 0.24), { color: 'pink', filter: rattle, gain: s.rng.range(0.12, 0.34), rise: 0.004, fall: s.rng.range(0.05, 0.14) });
    }
    return s.hiss(out, at + 0.4, { color: 'pink', filter: { type: 'bandpass', f: 420 * p, to: 210 * p, q: 0.9 }, gain: 0.42, rise: 0.5, hold: 0.9, fall: 1.8, tremolo: [13, 0.8] });
  },
  /** Rock splits. */
  crack(s, out, at, p) {
    s.hiss(out, at, { filter: { type: 'bandpass', f: 2600 * p, to: 700 * p, q: 0.8 }, gain: 1, rise: 0.001, fall: 0.07 });
    s.hiss(out, at + 0.05, { filter: { type: 'bandpass', f: 1700 * p, to: 500 * p, q: 0.9 }, gain: 0.7, rise: 0.001, fall: 0.1 });
    s.tone(out, at, { wave: 'triangle', from: 170 * p, to: 58 * p, gain: 0.8, rise: 0.002, fall: 0.2 });
    return s.hiss(out, at + 0.1, { color: 'brown', filter: { type: 'lowpass', f: 700 * p, to: 180 * p, q: 0.7 }, gain: 0.9, rise: 0.02, hold: 0.1, fall: 0.5, tremolo: [19, 0.6] });
  },
  /** A gun as large as a mountain, and what it throws rushing up behind it. */
  eruption(s, out, at, p) {
    s.tone(out, at, { from: 112 * p, to: 24 * p, gain: 1.25, rise: 0.004, hold: 0.06, fall: 1.3 });
    s.tone(out, at + 0.02, { wave: 'sawtooth', from: 58 * p, to: 30 * p, gain: 0.55, rise: 0.02, hold: 0.5, fall: 1.9, tremolo: [15, 0.6], filter: { type: 'lowpass', f: 340 * p, to: 120 * p, q: 1.1 } });
    s.hiss(out, at, { filter: { type: 'lowpass', f: 4200 * p, to: 260 }, gain: 0.85, rise: 0.002, fall: 0.45 });
    s.hiss(out, at + 0.06, { color: 'pink', filter: { type: 'bandpass', f: 380 * p, to: 1150 * p, q: 0.7 }, gain: 0.6, rise: 0.3, hold: 0.35, fall: 1.5 });
    return s.hiss(out, at + 0.1, { color: 'brown', filter: { type: 'lowpass', f: 480 * p, to: 95, q: 0.7 }, gain: 1.7, rise: 0.1, hold: 0.7, fall: 3.2, tremolo: [6, 0.5] });
  },
  /** Thick, slow bubbles in something much heavier than water. */
  magma(s, out, at, p) {
    for (let k = 0; k < 5; k++) {
      const low = s.rng.range(52, 92) * p;
      s.tone(out, at + k * s.rng.range(0.28, 0.44), { from: low, to: low * 1.9, gain: s.rng.range(0.35, 0.7), rise: 0.05, fall: s.rng.range(0.07, 0.14) });
    }
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 820 * p, to: 540 * p, q: 0.7 }, gain: 0.2, rise: 0.5, hold: 1, fall: 0.8, tremolo: [9, 0.5] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 310 * p, to: 190 * p, q: 0.8 }, gain: 1, rise: 0.5, hold: 1.1, fall: 0.9, tremolo: [4, 0.4] });
  },
} satisfies Record<string, Voice>;
