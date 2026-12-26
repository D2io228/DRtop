import type { Synth } from './Synth';
import { bell } from './townVoices';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What is heard when a plague goes round, and when those come back who should lie still. */
export const PLAGUE_VOICES = {
  /** A cracked bell, twice, and between the strokes nothing but wind. */
  plague(s, out, at, p) {
    for (const [when, gain] of [[0, 0.6], [1.15, 0.46]] as const) {
      bell(s, out, at + when, 233 * p, gain);
      s.tone(out, at + when, { wave: 'square', from: 247 * p, gain: gain * 0.12, rise: 0.002, fall: 0.5, tremolo: [17, 0.7], filter: { type: 'bandpass', f: 1100 * p, q: 2 } });
    }
    return s.hiss(out, at + 0.3, { color: 'pink', filter: { type: 'bandpass', f: 340 * p, to: 210 * p, q: 1.6 }, gain: 0.3, rise: 0.7, hold: 0.4, fall: 1.1 });
  },
  /** The same bell, whole again, and others answer it: whoever is left comes out of the houses. */
  relief(s, out, at, p) {
    let end = at;
    for (const [when, f, gain] of [[0, 233, 0.5], [0.7, 349, 0.36], [1.05, 466, 0.3], [1.3, 587, 0.26], [1.55, 698, 0.24]] as const) end = bell(s, out, at + when, f * p, gain);
    return end;
  },
  /** Two barks out of a sore chest. */
  cough(s, out, at, p) {
    let end = at;
    for (const [when, gain] of [[0, 0.8], [0.2, 0.55]] as const) {
      s.tone(out, at + when, { wave: 'sawtooth', from: 210 * p, to: 120 * p, gain: gain * 0.5, rise: 0.006, fall: 0.09, filter: { type: 'bandpass', f: 640 * p, q: 2 } });
      end = s.hiss(out, at + when, { color: 'pink', filter: { type: 'bandpass', f: 1250 * p, to: 700 * p, q: 1.4 }, gain, rise: 0.005, fall: 0.12 });
    }
    return end;
  },
  /** Earth gives way from below, and something draws a breath. */
  rise(s, out, at, p) {
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 320 * p, to: 900 * p, q: 0.7 }, gain: 0.9, rise: 0.3, fall: 0.3, tremolo: [13, 0.8] });
    s.tone(out, at + 0.35, { wave: 'sawtooth', from: 71 * p, to: 98 * p, gain: 0.5, rise: 0.25, hold: 0.15, fall: 0.5, tremolo: [23, 0.6], filter: { type: 'bandpass', f: 420 * p, to: 680 * p, q: 2.4 } });
    return s.hiss(out, at + 0.4, { color: 'pink', filter: { type: 'bandpass', f: 520 * p, to: 1300 * p, q: 2 }, gain: 0.4, rise: 0.35, fall: 0.25 });
  },
  /** A voice without anybody behind it. */
  groan(s, out, at, p) {
    s.tone(out, at, { wave: 'sawtooth', from: 104 * p, to: 74 * p, gain: 0.7, rise: 0.18, hold: 0.3, fall: 0.6, vibrato: [4.3, 28], tremolo: [21, 0.45], filter: { type: 'bandpass', f: 520 * p, to: 330 * p, q: 3 } });
    return s.hiss(out, at + 0.1, { color: 'brown', filter: { type: 'bandpass', f: 460 * p, to: 260 * p, q: 1.4 }, gain: 0.4, rise: 0.2, hold: 0.2, fall: 0.6 });
  },
  /** Teeth. */
  bite(s, out, at, p) {
    s.tone(out, at, { wave: 'triangle', from: 260 * p, to: 110 * p, gain: 0.6, rise: 0.003, fall: 0.08 });
    s.hiss(out, at, { filter: { type: 'bandpass', f: 1900 * p, q: 1.6 }, gain: 0.5, rise: 0.001, fall: 0.03 });
    return s.hiss(out, at + 0.05, { color: 'brown', filter: { type: 'lowpass', f: 800 * p, to: 260 * p }, gain: 0.7, rise: 0.008, fall: 0.14 });
  },
  /** Dry bones fall over each other. */
  crumble(s, out, at, p) {
    for (const [n, f] of [880, 1170, 740, 990, 620, 830].entries()) s.tone(out, at + n * 0.052 + (n % 2) * 0.02, { wave: 'triangle', from: f * p, to: f * p * 0.86, gain: 0.5 - n * 0.05, rise: 0.001, fall: 0.05, filter: { type: 'bandpass', f: f * 1.6 * p, q: 3 } });
    return s.hiss(out, at + 0.12, { color: 'pink', filter: { type: 'lowpass', f: 1500 * p, to: 400 * p }, gain: 0.34, rise: 0.05, fall: 0.4 });
  },
  /** Wood closes on wood, and a bar falls into its place. */
  latch(s, out, at, p) {
    s.tone(out, at, { from: 118 * p, to: 64 * p, gain: 0.9, rise: 0.004, fall: 0.24 });
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 900 * p, to: 200 * p }, gain: 0.7, rise: 0.004, fall: 0.2 });
    s.tone(out, at + 0.32, { wave: 'triangle', from: 210 * p, to: 150 * p, gain: 0.6, rise: 0.002, fall: 0.12 });
    return s.hiss(out, at + 0.32, { filter: { type: 'bandpass', f: 1400 * p, q: 1.4 }, gain: 0.34, rise: 0.001, fall: 0.06 });
  },
} satisfies Record<string, Voice>;
