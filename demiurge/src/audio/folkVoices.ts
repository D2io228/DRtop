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
  /** Three steps up on a small anvil: now it is right. */
  mastery(s, out, at, p) {
    for (const [k, f] of [659, 880, 1109].entries()) s.tone(out, at + k * 0.1, { wave: 'triangle', from: f * p, gain: 0.3, rise: 0.002, fall: 0.22 });
    return bell(s, out, at + 0.32, 1319 * p, 0.34);
  },
  /** A few voices without words find a tune nobody has sung before. */
  songs(s, out, at, p) {
    let end = at;
    for (const [n, tune] of [[330, 392, 440, 523, 494], [220, 262, 294, 262, 247]].entries()) {
      for (const [k, f] of tune.entries()) {
        end = s.tone(out, at + k * 0.34 + n * 0.03, { wave: 'triangle', from: f * p, gain: 0.3 - n * 0.08, rise: 0.07, hold: 0.16, fall: k === tune.length - 1 ? 0.9 : 0.2, vibrato: [5.2, 14], filter: { type: 'lowpass', f: 1500, q: 0.7 } });
      }
    }
    return end;
  },
  /** A short call of horns, and a bell over it: remember this name. */
  acclaim(s, out, at, p) {
    let end = at;
    for (const [when, f, hold] of [[0, 294, 0.1], [0.17, 294, 0.06], [0.3, 440, 0.34]] as const) {
      end = s.tone(out, at + when, { wave: 'sawtooth', from: f * p, gain: 0.34, rise: 0.02, hold, fall: 0.16, filter: { type: 'lowpass', f: 900 * p, to: 2100 * p, q: 0.9 } });
    }
    return Math.max(end, bell(s, out, at + 0.34, 880 * p, 0.22));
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
