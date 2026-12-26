import type { Synth } from './Synth';
import { bell } from './townVoices';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** One sung vowel: a throat, and two hollows over it. */
function sing(s: Synth, out: AudioNode, at: number, f: number, hold: number, gain: number, vowel: readonly [number, number]): number {
  for (const [n, formant] of vowel.entries()) s.tone(out, at, { wave: 'sawtooth', from: f, gain: gain * (n === 0 ? 1 : 0.55), rise: 0.06, hold, fall: 0.22, vibrato: [5.1, 9], filter: { type: 'bandpass', f: formant, q: 4 } });
  return at + hold + 0.3;
}
const AH = [720, 1180] as const;
const OH = [450, 820] as const;
const OO = [320, 700] as const;

/** What is heard when people speak of what nobody can see, and when it speaks to them. */
export const FAITH_VOICES = {
  /** One voice calls three times, and a few answer. */
  sermon(s, out, at, p) {
    for (const [when, f, hold] of [[0, 147, 0.14], [0.26, 165, 0.1], [0.46, 196, 0.3]] as const) sing(s, out, at + when, f * p, hold, 0.75, when === 0.46 ? AH : OH);
    for (const f of [147, 220]) sing(s, out, at + 1, f * p, 0.34, 0.4, OH);
    return at + 1.9;
  },
  /** Humming behind a door, and one small bell. */
  prayer(s, out, at, p) {
    for (const [when, f, hold] of [[0, 131, 0.5], [0.62, 147, 0.4], [1.1, 131, 0.7]] as const) sing(s, out, at + when, f * p, hold, 0.42, OO);
    return bell(s, out, at + 0.3, 1047 * p, 0.2);
  },
  /** Voices rise out of nothing, one over the other, and a bell stays. */
  prophecy(s, out, at, p) {
    for (const [n, f] of [147, 220, 294, 370, 440].entries()) sing(s, out, at + n * 0.17, f * p, 1.4 - n * 0.17, 0.42 - n * 0.04, n > 2 ? AH : OH);
    return Math.max(at + 2, bell(s, out, at + 0.9, 587 * p, 0.4));
  },
  /** A whole town sings: four slow chords, the last one open. */
  hymn(s, out, at, p) {
    let end = at;
    for (const [n, chord] of [[147, 220], [165, 247], [147, 294], [196, 294, 392]].entries()) {
      for (const f of chord) end = sing(s, out, at + n * 0.42, f * p, n === 3 ? 0.9 : 0.26, 0.4, n === 3 ? AH : OH);
    }
    return end;
  },
  /** The last one who knew the tune hums it, and does not come to its end. */
  fading(s, out, at, p) {
    for (const [n, f] of [294, 262, 220, 247].entries()) sing(s, out, at + n * 0.5, f * p, 0.3 - n * 0.04, 0.5 - n * 0.12, OO);
    return bell(s, out, at + 2.1, 110 * p, 0.5);
  },
  /** One chant; then two that do not fit together any more, and something cracks between them. */
  schism(s, out, at, p) {
    sing(s, out, at, 196 * p, 0.5, 0.55, OH);
    s.hiss(out, at + 0.66, { filter: { type: 'highpass', f: 1800 * p, to: 700 * p }, gain: 0.6, rise: 0.002, fall: 0.18 });
    sing(s, out, at + 0.72, 220 * p, 0.8, 0.45, AH);
    return sing(s, out, at + 0.8, 185 * p, 0.9, 0.45, OH);
  },
  /** The sky opens: a deep bell, light running down, and a choir that breathes in. */
  revelation(s, out, at, p) {
    bell(s, out, at, 147 * p, 0.7);
    for (const [n, f] of [2349, 1976, 1760, 1480, 1175, 988].entries()) s.tone(out, at + 0.08 + n * 0.07, { wave: 'triangle', from: f * p, gain: 0.16, rise: 0.004, fall: 0.5 });
    for (const [n, f] of [147, 220, 294, 440].entries()) sing(s, out, at + 0.35 + n * 0.05, f * p, 1.2, 0.36 - n * 0.03, AH);
    return at + 2.4;
  },
} satisfies Record<string, Voice>;
