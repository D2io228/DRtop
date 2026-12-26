import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What is heard in a harbor. */
export const SEA_VOICES = {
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
