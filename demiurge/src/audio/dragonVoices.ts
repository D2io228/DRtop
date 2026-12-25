import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** What a dragon sounds like. */
export const DRAGON_VOICES = {
  /** Three throats at once: a deep growl, a scream above it, and the air it is torn out of. */
  roar(s, out, at, p) {
    s.tone(out, at, { wave: 'sawtooth', from: 62 * p, to: 41 * p, gain: 0.9, rise: 0.14, hold: 0.8, fall: 1.2, tremolo: [27, 0.65], filter: { type: 'lowpass', f: 480 * p, to: 180 * p, q: 1.4 } });
    s.tone(out, at + 0.05, { wave: 'sawtooth', from: 168 * p, to: 96 * p, gain: 0.55, rise: 0.12, hold: 0.55, fall: 1, vibrato: [19, 90], filter: { type: 'bandpass', f: 900 * p, to: 420 * p, q: 1.6 } });
    s.tone(out, at + 0.1, { wave: 'square', from: 390 * p, to: 205 * p, gain: 0.16, rise: 0.1, hold: 0.4, fall: 0.8, vibrato: [31, 130], filter: { type: 'bandpass', f: 1500 * p, to: 700 * p, q: 2 } });
    return s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 700 * p, to: 260 * p, q: 0.8 }, gain: 0.8, rise: 0.12, hold: 0.7, fall: 1.4, tremolo: [23, 0.5] });
  },
  /** A sail that fills. */
  wingbeat(s, out, at, p) {
    s.tone(out, at + 0.04, { from: 74 * p, to: 38 * p, gain: 0.5, rise: 0.05, fall: 0.24 });
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 190 * p, to: 620 * p, q: 0.8 }, gain: 0.7, rise: 0.14, fall: 0.1 });
    return s.hiss(out, at + 0.2, { color: 'brown', filter: { type: 'lowpass', f: 700 * p, to: 160 * p, q: 0.7 }, gain: 0.9, rise: 0.05, fall: 0.36 });
  },
  /** A furnace with its door open. */
  dragonfire(s, out, at, p) {
    s.tone(out, at, { wave: 'sawtooth', from: 54 * p, to: 47 * p, gain: 0.3, rise: 0.08, hold: 0.3, fall: 0.3, tremolo: [33, 0.8], filter: { type: 'lowpass', f: 260 * p, q: 0.8 } });
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 900 * p, to: 420 * p, q: 0.6 }, gain: 1.1, rise: 0.08, hold: 0.32, fall: 0.35 });
    return s.hiss(out, at, { filter: { type: 'bandpass', f: 2300 * p, to: 1200 * p, q: 0.7 }, gain: 0.34, rise: 0.06, hold: 0.28, fall: 0.3, tremolo: [41, 0.6] });
  },
  /** In, and out. */
  snore(s, out, at, p) {
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 170 * p, to: 330 * p, q: 1.6 }, gain: 0.6, rise: 0.7, fall: 0.4, tremolo: [17, 0.7] });
    return s.hiss(out, at + 1.35, { color: 'brown', filter: { type: 'lowpass', f: 420 * p, to: 130 * p, q: 0.8 }, gain: 0.8, rise: 0.3, hold: 0.2, fall: 1.1 });
  },
  chomp(s, out, at, p) {
    s.hiss(out, at, { filter: { type: 'bandpass', f: 1300 * p, q: 1.2 }, gain: 0.6, rise: 0.002, fall: 0.05 });
    s.tone(out, at, { wave: 'triangle', from: 150 * p, to: 62 * p, gain: 0.8, rise: 0.004, fall: 0.12 });
    return s.hiss(out, at + 0.09, { color: 'brown', filter: { type: 'bandpass', f: 520 * p, to: 240 * p, q: 1 }, gain: 0.7, rise: 0.01, fall: 0.16 });
  },
  /** Steel slides off something harder. */
  scales(s, out, at, p) {
    s.tone(out, at, { wave: 'triangle', from: 1480 * p, to: 1120 * p, gain: 0.34, rise: 0.001, fall: 0.16 });
    s.tone(out, at, { wave: 'square', from: 610 * p, to: 540 * p, gain: 0.12, rise: 0.001, fall: 0.1 });
    return s.hiss(out, at, { filter: { type: 'highpass', f: 2600 * p, to: 4200 * p }, gain: 0.5, rise: 0.001, fall: 0.08 });
  },
  /** A mountain of flesh hits the ground. */
  impact(s, out, at, p) {
    s.tone(out, at, { from: 96 * p, to: 27 * p, gain: 1.1, rise: 0.003, fall: 0.7 });
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 700 * p, to: 90 * p, q: 0.6 }, gain: 1.2, rise: 0.004, hold: 0.08, fall: 1.1 });
    return s.hiss(out, at + 0.08, { color: 'pink', filter: { type: 'bandpass', f: 900 * p, to: 300 * p, q: 0.7 }, gain: 0.4, rise: 0.02, fall: 0.8 });
  },
} satisfies Record<string, Voice>;
