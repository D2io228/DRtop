import type { Synth } from './Synth';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** A cast bell: partials that are not quite in tune, the high ones gone first. */
export function bell(s: Synth, out: AudioNode, at: number, f: number, gain: number): number {
  s.tone(out, at, { from: f * 2.74, gain: gain * 0.2, rise: 0.001, fall: 0.25 });
  s.tone(out, at, { from: f * 2.01, gain: gain * 0.32, rise: 0.001, fall: 0.7 });
  s.tone(out, at, { from: f * 1.19, gain: gain * 0.3, rise: 0.001, fall: 1 });
  s.tone(out, at, { from: f * 0.5, gain: gain * 0.4, rise: 0.003, fall: 1.8 });
  return s.tone(out, at, { from: f, gain: gain * 0.6, rise: 0.001, fall: 1.5 });
}

/** Low brass or a choir of beards: a soft start, a dark middle. */
function horn(s: Synth, out: AudioNode, at: number, f: number, hold: number, gain: number): number {
  const filter = { type: 'lowpass', f: f * 3.2, to: f * 5, q: 1.2 } as const;
  s.tone(out, at, { wave: 'sawtooth', from: f * 0.985, to: f, glide: 0.2, gain, rise: 0.12, hold, fall: 0.55, filter });
  return s.tone(out, at, { wave: 'triangle', from: f * 1.503, gain: gain * 0.45, rise: 0.2, hold, fall: 0.5, vibrato: [4.6, 8] });
}

export function drum(s: Synth, out: AudioNode, at: number, f: number, gain: number): number {
  s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 900, to: 160 }, gain: gain * 0.7, rise: 0.001, fall: 0.09 });
  return s.tone(out, at, { from: f * 1.9, to: f, glide: 0.05, gain, rise: 0.001, fall: 0.38 });
}

/** The sounds of settled life, and the instrument by which each people can be told with closed eyes. */
export const TOWN_VOICES = {
  /** Humans: three bells in a tower. */
  bells(s, out, at, p) {
    let end = at;
    for (const [k, f] of [659, 587, 523, 392, 523].entries()) end = bell(s, out, at + k * 0.42 + (k === 4 ? 0.2 : 0), f * p, 0.62);
    return end;
  },
  /** Elves: a harp climbs, and a flute answers from the trees. */
  harp(s, out, at, p) {
    for (const [k, f] of [440, 554, 659, 831, 988, 1109, 988].entries()) {
      s.tone(out, at + k * 0.13, { wave: 'triangle', from: f * p, gain: 0.55 - k * 0.03, rise: 0.002, fall: 1 });
    }
    s.tone(out, at + 0.95, { from: 1319 * p, gain: 0.3, rise: 0.12, hold: 0.35, fall: 0.3, vibrato: [5.4, 26] });
    return s.tone(out, at + 1.55, { from: 1109 * p, gain: 0.3, rise: 0.1, hold: 0.4, fall: 0.9, vibrato: [5.1, 22] });
  },
  /** Dwarves: a long horn under the mountain, and hammers that keep time. */
  deephorn(s, out, at, p) {
    for (let k = 0; k < 4; k++) {
      s.tone(out, at + 0.36 + k * 0.52, { wave: 'triangle', from: (k % 2 === 0 ? 1480 : 1245) * p, gain: 0.13, rise: 0.001, fall: 0.32 });
      s.hiss(out, at + 0.36 + k * 0.52, { filter: { type: 'bandpass', f: 4200, q: 3 }, gain: 0.12, rise: 0.001, fall: 0.03 });
    }
    horn(s, out, at, 98 * p, 0.55, 0.62);
    return horn(s, out, at + 1.05, 147 * p, 0.8, 0.6);
  },
  /** Orcs: skins and bones. */
  drums(s, out, at, p) {
    const beat = 0.19;
    let end = at;
    for (const [when, f, gain] of [[0, 62, 1], [2, 62, 0.8], [3, 98, 0.55], [4, 62, 0.95], [6, 98, 0.6], [7, 98, 0.5], [8, 58, 1.05]] as const) {
      end = drum(s, out, at + when * beat, f * p, gain * 0.95);
    }
    for (let k = 1; k < 8; k += 2) s.hiss(out, at + k * beat, { filter: { type: 'bandpass', f: 3600 * p, q: 2 }, gain: 0.24, rise: 0.004, fall: 0.07 });
    return end;
  },
  /** A people enters a new age. */
  dawn(s, out, at, p) {
    let end = at;
    for (const [k, chord] of [[196, 262, 330], [220, 294, 349], [262, 330, 392, 523]].entries()) {
      const last = k === 2;
      for (const f of chord) {
        end = s.tone(out, at + k * 0.3, { wave: 'sawtooth', from: f * p, gain: 0.2, rise: 0.05, hold: last ? 0.9 : 0.16, fall: last ? 1.1 : 0.2, filter: { type: 'lowpass', f: f * 2.4, to: f * 5, q: 0.8 }, vibrato: last ? [5, 9] : undefined });
      }
    }
    bell(s, out, at + 0.6, 1047 * p, 0.2);
    return end;
  },
  /** A child is born: a music box of three teeth. */
  cradle(s, out, at, p) {
    s.tone(out, at, { from: 1047 * p, gain: 0.5, rise: 0.001, fall: 0.5 });
    s.tone(out, at + 0.16, { from: 1319 * p, gain: 0.45, rise: 0.001, fall: 0.5 });
    return s.tone(out, at + 0.34, { from: 1568 * p, gain: 0.4, rise: 0.001, fall: 0.9 });
  },
  /** A feather runs over parchment, lifts, and runs on. */
  quill(s, out, at, p) {
    let end = at;
    for (const [when, long] of [[0, 0.09], [0.13, 0.05], [0.22, 0.12], [0.4, 0.07]] as const) {
      end = s.hiss(out, at + when, { filter: { type: 'bandpass', f: 4600 * p, to: 6200 * p, q: 1.8 }, gain: 0.6, rise: 0.012, hold: long, fall: 0.03, tremolo: [46, 0.7] });
    }
    return end;
  },
  /** Hinges, then wood on wood. */
  door(s, out, at, p) {
    s.tone(out, at, { wave: 'sawtooth', from: 190 * p, to: 300 * p, gain: 0.22, rise: 0.02, hold: 0.06, fall: 0.07, tremolo: [41, 0.9], filter: { type: 'bandpass', f: 950 * p, q: 3 } });
    s.hiss(out, at + 0.17, { color: 'brown', filter: { type: 'lowpass', f: 700 }, gain: 0.8, rise: 0.001, fall: 0.06 });
    return s.tone(out, at + 0.17, { from: 170 * p, to: 95 * p, gain: 0.7, rise: 0.001, fall: 0.12 });
  },
  /** Something is set down on the pile, and settles. */
  stow(s, out, at, p) {
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 640 * p, q: 1.2 }, gain: 0.7, rise: 0.001, fall: 0.06 });
    s.tone(out, at, { from: 250 * p, to: 165 * p, gain: 0.7, rise: 0.001, fall: 0.1 });
    return s.tone(out, at + 0.09, { from: 330 * p, to: 230 * p, gain: 0.3, rise: 0.001, fall: 0.07 });
  },
} satisfies Record<string, Voice>;
