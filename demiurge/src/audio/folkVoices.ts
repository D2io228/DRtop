import type { Synth } from './Synth';
import { bell } from './townVoices';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What is heard when people love each other, or cannot stand each other. */
export const FOLK_VOICES = {
  /** Small bells running up and down, and one that stays. */
  wedding(s, out, at, p) {
    for (const [k, f] of [784, 988, 1175, 988, 1319].entries()) bell(s, out, at + k * 0.13, f * p, 0.26);
    return bell(s, out, at + 0.72, 1568 * p, 0.3);
  },
  /** Two voices, one over the other. */
  quarrel(s, out, at, p) {
    let end = at;
    for (const [when, f, up] of [[0, 210, 1.3], [0.13, 150, 1.2], [0.24, 235, 1.4], [0.4, 140, 0.8]] as const) {
      end = s.tone(out, at + when, { wave: 'sawtooth', from: f * p, to: f * up * p, gain: 0.4, rise: 0.012, hold: 0.05, fall: 0.07, filter: { type: 'bandpass', f: 900 * p, to: 1500 * p, q: 2.4 } });
    }
    return end;
  },
} satisfies Record<string, Voice>;
