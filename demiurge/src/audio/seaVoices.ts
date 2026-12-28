import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What is heard in a harbor. */
export const SEA_VOICES = {
  /** The bottom of the sea springs up: a blow from very deep, and a roar that runs away in all directions. */
  greatWave(s, out, at, p) {
    s.tone(out, at, { from: 58 * p, to: 27 * p, gain: 0.95, rise: 0.02, hold: 0.3, fall: 2.2, tremolo: [4.2, 0.3] });
    s.hiss(out, at + 0.15, { color: 'brown', filter: { type: 'lowpass', f: 180 * p, to: 620 * p, q: 0.8 }, gain: 1.5, rise: 0.9, hold: 1, fall: 2.4, tremolo: [1.3, 0.3] });
    return s.hiss(out, at + 1, { color: 'pink', filter: { type: 'bandpass', f: 500 * p, to: 1300 * p, q: 0.7 }, gain: 0.5, rise: 1.2, hold: 0.6, fall: 2.2, tremolo: [2.3, 0.35] });
  },
  /** A wave falls over on a coast: a low thump, the crash, and water that runs back through the pebbles. */
  breaker(s, out, at, p) {
    s.tone(out, at + 0.12, { from: 88 * p, to: 42 * p, gain: 0.55, rise: 0.05, fall: 0.5 });
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 520 * p, to: 260 * p, q: 0.7 }, gain: 1.1, rise: 0.22, hold: 0.12, fall: 0.9 });
    s.hiss(out, at + 0.1, { color: 'pink', filter: { type: 'bandpass', f: 1500 * p, to: 700 * p, q: 0.6 }, gain: 0.8, rise: 0.16, hold: 0.1, fall: 1.1 });
    return s.hiss(out, at + 0.9, { filter: { type: 'highpass', f: 2600 * p, to: 4200 * p }, gain: 0.14, rise: 0.4, hold: 0.2, fall: 1, tremolo: [17, 0.5] });
  },
  /** Old wood under load: a slow, rough slide up, and a shorter one back. */
  creak(s, out, at, p) {
    const body = { type: 'bandpass', f: 520 * p, to: 760 * p, q: 5 } as const;
    s.tone(out, at, { wave: 'sawtooth', from: 74 * p, to: 112 * p, gain: 0.5, rise: 0.06, hold: 0.16, fall: 0.12, vibrato: [23, 9], filter: body });
    return s.tone(out, at + 0.42, { wave: 'sawtooth', from: 96 * p, to: 70 * p, gain: 0.34, rise: 0.04, hold: 0.1, fall: 0.16, vibrato: [19, 8], filter: body });
  },
  /** Three cries, each a little lower. */
  gull(s, out, at, p) {
    let end = at;
    for (let k = 0; k < 3; k++) {
      const f = (1180 - k * 90) * p;
      end = s.tone(out, at + k * 0.27, { wave: 'triangle', from: f, to: f * 0.62, glide: 0.2, gain: 0.42 - k * 0.09, rise: 0.02, hold: 0.07, fall: 0.13, vibrato: [27, 40], filter: { type: 'bandpass', f: 1500 * p, q: 1.1 } });
    }
    return end;
  },
} satisfies Record<string, Voice>;
