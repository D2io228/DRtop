import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What loose bodies sound like. */
export const THING_VOICES = {
  /** A stone turns over once: grit under it, and two dull knocks that are never the same. */
  roll(s, out, at, p) {
    const deep = s.rng.range(62, 84) * p;
    s.tone(out, at, { from: deep * 1.5, to: deep * 0.8, gain: 0.75, rise: 0.006, fall: 0.13 });
    s.tone(out, at + s.rng.range(0.13, 0.2), { from: deep * 1.25, to: deep * 0.7, gain: 0.5, rise: 0.006, fall: 0.12 });
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 460 * p, to: 210 * p }, gain: 1.1, rise: 0.05, hold: 0.16, fall: 0.2, tremolo: [13, 0.55] });
  },
  /** Wood on wood: a short hollow tone with a click on top. */
  knock(s, out, at, p) {
    const f = s.rng.range(230, 290) * p;
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 1700 * p, q: 1.6 }, gain: 0.55, rise: 0.001, fall: 0.025 });
    s.tone(out, at, { wave: 'triangle', from: f * 1.12, to: f, gain: 0.95, rise: 0.001, fall: 0.09, filter: { type: 'bandpass', f: f * 1.7, q: 1.4 } });
    return s.tone(out, at + 0.004, { from: f * 0.5, to: f * 0.42, gain: 0.5, rise: 0.002, fall: 0.11 });
  },
} satisfies Record<string, Voice>;
