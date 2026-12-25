import type { Synth } from './Synth';
import { bell, drum } from './townVoices';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What a god sounds like when it touches minds and kingdoms. */
export const FATE_VOICES = {
  /** A music box that loses its way, over a voice that slides off its note. */
  madness(s, out, at, p) {
    let end = at;
    for (const [n, f] of [784, 740, 831, 622, 880, 587, 933, 554].entries()) {
      end = s.tone(out, at + n * 0.085 + (n % 3) * 0.018, { wave: 'triangle', from: f * p, to: f * 0.97 * p, gain: 0.34, rise: 0.002, fall: 0.34 });
    }
    s.tone(out, at, { wave: 'sawtooth', from: 196 * p, to: 139 * p, gain: 0.32, rise: 0.12, hold: 0.4, fall: 0.8, vibrato: [8, 40], filter: { type: 'lowpass', f: 900 * p, to: 300 * p, q: 3 } });
    return end;
  },
  /** One chord that comes apart: every voice slides its own way. */
  discord(s, out, at, p) {
    let end = at;
    for (const [from, to, gain] of [[220, 208, 0.42], [277, 294, 0.3], [330, 311, 0.32], [440, 466, 0.22]] as const) {
      end = s.tone(out, at, { wave: 'sawtooth', from: from * p, to: to * p, glide: 0.7, gain, rise: 0.03, hold: 0.55, fall: 0.7, filter: { type: 'lowpass', f: from * 6, to: from * 2.4, q: 1.2 } });
    }
    s.hiss(out, at + 0.35, { filter: { type: 'bandpass', f: 2600 * p, to: 900 * p, q: 1.5 }, gain: 0.3, rise: 0.01, fall: 0.4 });
    return end;
  },
  /** The last drum, a long breath, and a bell over the empty field. */
  calm(s, out, at, p) {
    drum(s, out, at, 58 * p, 0.8);
    s.hiss(out, at + 0.1, { color: 'pink', filter: { type: 'lowpass', f: 1200 * p, to: 260 * p, q: 0.5 }, gain: 0.34, rise: 0.3, hold: 0.2, fall: 1.1 });
    for (const [n, f] of [196, 294, 392, 494].entries()) s.tone(out, at + 0.3 + n * 0.04, { wave: 'triangle', from: f * p, gain: 0.24, rise: 0.3, hold: 0.5, fall: 1.3 });
    return bell(s, out, at + 0.4, 587 * p, 0.5);
  },
  /** Drums that quicken, and a fifth that opens above them. */
  inspire(s, out, at, p) {
    for (const [n, when] of [0, 0.2, 0.36, 0.49, 0.6].entries()) drum(s, out, at + when, (70 + n * 9) * p, 0.4 + n * 0.09);
    let end = at;
    for (const [n, f] of [294, 440, 587, 740, 880].entries()) {
      end = s.tone(out, at + 0.6 + n * 0.05, { wave: 'sawtooth', from: f * p, gain: 0.26 - n * 0.02, rise: 0.03, hold: 0.4, fall: 0.8, vibrato: [5.5, 7], filter: { type: 'lowpass', f: f * 2, to: f * 5, q: 0.8 } });
    }
    return end;
  },
  /** Three rising calls and a blade that is drawn. */
  heroic(s, out, at, p) {
    s.hiss(out, at, { filter: { type: 'highpass', f: 3200 * p, to: 6800 * p }, gain: 0.4, rise: 0.09, fall: 0.22 });
    s.tone(out, at + 0.08, { wave: 'triangle', from: 1760 * p, to: 2093 * p, gain: 0.2, rise: 0.01, fall: 0.5 });
    let end = at;
    for (const [when, f, hold] of [[0.26, 294, 0.08], [0.42, 440, 0.08], [0.58, 587, 0.7]] as const) {
      s.tone(out, at + when, { wave: 'square', from: f * 2.003 * p, gain: 0.08, rise: 0.02, hold, fall: 0.2, filter: { type: 'lowpass', f: f * 5, q: 0.7 } });
      end = s.tone(out, at + when, { wave: 'sawtooth', from: f * p, gain: 0.42, rise: 0.018, hold, fall: 0.35, filter: { type: 'lowpass', f: f * 2.2, to: f * 6, q: 1 } });
    }
    drum(s, out, at + 0.58, 84 * p, 0.7);
    return end;
  },
} satisfies Record<string, Voice>;
