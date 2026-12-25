import type { Synth } from './Synth';
import { bell, drum } from './townVoices';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** One brass note with a bright edge. */
function brass(s: Synth, out: AudioNode, at: number, f: number, hold: number, gain: number): number {
  s.tone(out, at, { wave: 'sawtooth', from: f, gain, rise: 0.018, hold, fall: 0.16, filter: { type: 'lowpass', f: f * 2.2, to: f * 6, q: 1 } });
  return s.tone(out, at, { wave: 'square', from: f * 2.004, gain: gain * 0.18, rise: 0.03, hold, fall: 0.14, filter: { type: 'lowpass', f: f * 5, q: 0.7 } });
}

/** What is heard around thrones. */
export const COURT_VOICES = {
  /** Trumpets for somebody who has just been crowned. */
  fanfare(s, out, at, p) {
    let end = at;
    for (const [when, f, hold] of [[0, 392, 0.05], [0.14, 392, 0.05], [0.28, 523, 0.12], [0.5, 659, 0.05], [0.64, 784, 0.55]] as const) {
      brass(s, out, at + when, f * p, hold, 0.42);
      end = brass(s, out, at + when, f * 0.75 * p, hold, 0.24);
    }
    drum(s, out, at + 0.64, 92 * p, 0.6);
    return end;
  },
  /** One slow bell, twice: somebody important is dead. */
  knell(s, out, at, p) {
    bell(s, out, at, 233 * p, 0.8);
    return bell(s, out, at + 1.5, 220 * p, 0.6);
  },
  /** Two voices find together: a pact. */
  accord(s, out, at, p) {
    let end = at;
    for (const [when, f, gain] of [[0, 330, 0.3], [0.02, 440, 0.24], [0.42, 415, 0.24], [0.44, 494, 0.3], [0.46, 659, 0.2], [0.48, 831, 0.12]] as const) {
      end = s.tone(out, at + when, { wave: 'triangle', from: f * p, gain, rise: 0.04, hold: when < 0.4 ? 0.22 : 0.5, fall: 0.5, filter: { type: 'lowpass', f: f * 5, q: 0.6 } });
    }
    return end;
  },
  /** War: a horn that climbs and stays, over beaten shields. */
  warhorn(s, out, at, p) {
    let end = at;
    for (const [when, f, hold] of [[0, 110, 0.3], [0.42, 147, 0.22], [0.76, 165, 1.1]] as const) {
      brass(s, out, at + when, f * p, hold, 0.5);
      end = brass(s, out, at + when, f * 1.5 * p, hold, 0.24);
    }
    for (const [n, when] of [0, 0.42, 0.76, 1.1, 1.27, 1.44].entries()) drum(s, out, at + when, (n % 3 === 2 ? 78 : 62) * p, 0.7);
    return end;
  },
  /** A door slammed in the face of an envoy. */
  spurn(s, out, at, p) {
    brass(s, out, at, 233 * p, 0.09, 0.34);
    brass(s, out, at + 0.17, 220 * p, 0.3, 0.36);
    return drum(s, out, at + 0.17, 70 * p, 0.7);
  },
} satisfies Record<string, Voice>;
