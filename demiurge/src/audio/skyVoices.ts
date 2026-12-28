import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What the climate sounds like when it turns. */
export const SKY_VOICES = {
  /** Ice that spreads over a lake: glassy cracks above a cold wind. */
  freeze(s, out, at, p) {
    for (let k = 0; k < 7; k++) {
      const when = at + 0.1 + k * s.rng.range(0.07, 0.19);
      s.tone(out, when, { wave: 'triangle', from: s.rng.range(2200, 4100) * p, to: s.rng.range(900, 1500) * p, gain: 0.2, rise: 0.001, fall: s.rng.range(0.08, 0.3) });
      s.hiss(out, when, { filter: { type: 'highpass', f: 4200 * p }, gain: 0.3, rise: 0.001, fall: 0.03 });
    }
    s.tone(out, at, { from: 220 * p, to: 82 * p, gain: 0.35, rise: 0.4, hold: 0.6, fall: 2.2, vibrato: [4, 6] });
    return s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 460 * p, to: 1500 * p, q: 3 }, gain: 0.9, rise: 0.9, hold: 0.7, fall: 2.4, tremolo: [1.3, 0.4] });
  },
  /** Air that shimmers: a slow swell with insects in it. */
  swelter(s, out, at, p) {
    s.tone(out, at, { wave: 'sawtooth', from: 98 * p, to: 110 * p, gain: 0.3, rise: 0.7, hold: 0.6, fall: 1.8, filter: { type: 'lowpass', f: 300 * p, to: 900 * p, q: 2 } });
    s.tone(out, at + 0.2, { wave: 'square', from: 4300 * p, to: 4550 * p, gain: 0.05, rise: 0.5, hold: 0.8, fall: 1, tremolo: [38, 0.95] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 240 * p, to: 800 * p, q: 0.8 }, gain: 1, rise: 0.8, hold: 0.5, fall: 2, tremolo: [2.1, 0.35] });
  },
  /** A river that has found another way. */
  surge(s, out, at, p) {
    s.tone(out, at, { from: 70 * p, to: 44 * p, gain: 0.5, rise: 0.5, hold: 0.8, fall: 1.4, tremolo: [5, 0.4] });
    s.hiss(out, at + 0.2, { filter: { type: 'bandpass', f: 1700 * p, to: 900 * p, q: 0.6 }, gain: 0.35, rise: 0.5, hold: 0.9, fall: 1.5, tremolo: [7, 0.5] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 380 * p, to: 700 * p, q: 0.7 }, gain: 1.2, rise: 0.7, hold: 0.9, fall: 1.8, tremolo: [3.1, 0.3] });
  },
  /** Wind that howls around corners, with needles of ice in it. */
  blizzard(s, out, at, p) {
    s.hiss(out, at + 0.3, { filter: { type: 'highpass', f: 5200 * p }, gain: 0.16, rise: 0.8, hold: 1.4, fall: 1.6, tremolo: [9, 0.6] });
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 380 * p, to: 760 * p, q: 7 }, gain: 1.5, rise: 0.9, hold: 0.5, fall: 1.5, tremolo: [0.9, 0.4] });
    s.hiss(out, at + 1.1, { color: 'pink', filter: { type: 'bandpass', f: 900 * p, to: 520 * p, q: 9 }, gain: 1.2, rise: 0.8, hold: 0.4, fall: 1.7, tremolo: [1.4, 0.4] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 420 * p, to: 640 * p, q: 0.7 }, gain: 1, rise: 0.8, hold: 1.3, fall: 1.9, tremolo: [1.1, 0.35] });
  },
  /** Sand that hisses over stones, with a low wind below it. */
  sandstorm(s, out, at, p) {
    s.hiss(out, at + 0.2, { filter: { type: 'bandpass', f: 4200 * p, to: 2900 * p, q: 0.9 }, gain: 0.26, rise: 0.9, hold: 1.3, fall: 1.7, tremolo: [13, 0.5] });
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 260 * p, to: 470 * p, q: 4 }, gain: 1.1, rise: 1, hold: 0.7, fall: 1.6, tremolo: [0.7, 0.4] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 340 * p, to: 520 * p, q: 0.7 }, gain: 0.9, rise: 0.9, hold: 1.2, fall: 1.9, tremolo: [0.9, 0.3] });
  },
  /** Stones of ice on roofs and hard ground: many short knocks, thick at first, then fewer. */
  hail(s, out, at, p) {
    let when = at;
    for (let k = 0; k < 22; k++) {
      when += s.rng.range(0.012, 0.05) * (1 + k * 0.05);
      s.tone(out, when, { wave: 'triangle', from: s.rng.range(900, 2300) * p, to: s.rng.range(300, 700) * p, gain: s.rng.range(0.06, 0.2), rise: 0.001, fall: s.rng.range(0.02, 0.06) });
    }
    return s.hiss(out, at, { filter: { type: 'bandpass', f: 3100 * p, to: 2100 * p, q: 0.8 }, gain: 0.3, rise: 0.05, hold: 0.7, fall: 0.6, tremolo: [23, 0.7] });
  },
  /** Ice gives way: a deep crack that runs across the lake, splinters, and water that slaps against floes. */
  icebreak(s, out, at, p) {
    s.tone(out, at, { from: 190 * p, to: 46 * p, gain: 0.7, rise: 0.002, fall: 0.5 });
    s.hiss(out, at, { filter: { type: 'bandpass', f: 1900 * p, to: 500 * p, q: 3 }, gain: 0.7, rise: 0.001, fall: 0.16 });
    for (let k = 0; k < 6; k++) {
      const when = at + 0.12 + k * s.rng.range(0.05, 0.16);
      s.tone(out, when, { wave: 'triangle', from: s.rng.range(1500, 3300) * p, to: s.rng.range(600, 1100) * p, gain: 0.14, rise: 0.001, fall: s.rng.range(0.05, 0.2) });
    }
    return s.hiss(out, at + 0.5, { color: 'pink', filter: { type: 'lowpass', f: 900 * p, to: 380 * p, q: 1 }, gain: 0.5, rise: 0.15, fall: 0.8, tremolo: [3.1, 0.6] });
  },
  /** One long breath over the land, with leaves in it. */
  gust(s, out, at, p) {
    s.hiss(out, at + 0.15, { filter: { type: 'highpass', f: 3600 * p }, gain: 0.12, rise: 0.4, hold: 0.2, fall: 0.8, tremolo: [11, 0.6] });
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 300 * p, to: 640 * p, q: 3 }, gain: 1.2, rise: 0.45, hold: 0.15, fall: 1.1, tremolo: [1.6, 0.35] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 260 * p, to: 520 * p, q: 0.8 }, gain: 0.9, rise: 0.4, hold: 0.3, fall: 1.2 });
  },
  /** A great storm gathers: thunder below the edge of hearing, and a wind that keeps rising. */
  tempest(s, out, at, p) {
    s.tone(out, at, { from: 38 * p, to: 58 * p, gain: 0.6, rise: 1.4, hold: 1.2, fall: 2.4, tremolo: [1.7, 0.4] });
    s.hiss(out, at + 0.4, { color: 'pink', filter: { type: 'bandpass', f: 260 * p, to: 720 * p, q: 5 }, gain: 1.4, rise: 1.6, hold: 0.8, fall: 2.2, tremolo: [0.7, 0.4] });
    s.hiss(out, at + 1.5, { color: 'pink', filter: { type: 'bandpass', f: 620 * p, to: 1150 * p, q: 9 }, gain: 0.8, rise: 1.2, hold: 0.4, fall: 1.9, tremolo: [1.3, 0.5] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 190 * p, to: 460 * p, q: 0.8 }, gain: 1.3, rise: 1.2, hold: 1.8, fall: 2.8, tremolo: [0.9, 0.3] });
  },
  /** The roar of a tornado, a breath longer than the pause until the next one: together they never stop. */
  twister(s, out, at, p) {
    s.tone(out, at, { wave: 'sawtooth', from: 46 * p, to: 52 * p, gain: 0.34, rise: 0.35, hold: 0.8, fall: 0.7, filter: { type: 'lowpass', f: 210 * p, to: 320 * p, q: 3 }, tremolo: [8.5, 0.5] });
    s.hiss(out, at, { filter: { type: 'bandpass', f: 620 * p, to: 980 * p, q: 2.4 }, gain: 0.4, rise: 0.4, hold: 0.7, fall: 0.8, tremolo: [3.4, 0.6] });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 330 * p, to: 520 * p, q: 0.8 }, gain: 1.3, rise: 0.35, hold: 0.9, fall: 0.8, tremolo: [5.2, 0.35] });
  },
} as const satisfies Record<string, Voice>;
