import { METEOR, type UiSoundId } from '../engine/config';
import type { SoundId } from '../engine/Effects';
import { COURT_VOICES } from './courtVoices';
import { FAITH_VOICES } from './faithVoices';
import { FATE_VOICES } from './fateVoices';
import { DRAGON_VOICES } from './dragonVoices';
import { EARTH_VOICES } from './earthVoices';
import { PLAGUE_VOICES } from './plagueVoices';
import { SEA_VOICES } from './seaVoices';
import { WAR_VOICES } from './warVoices';
import { SKY_VOICES } from './skyVoices';
import { SLOPE_VOICES } from './slopeVoices';
import type { Synth } from './Synth';
import { FOLK_VOICES } from './folkVoices';
import { THING_VOICES } from './thingVoices';
import { TOWN_VOICES } from './townVoices';

/**
 * How one sound is made: plays into `out` from `at` on, `p` times higher than normal, and returns
 * when it has ended. Peaks are near 1; loudness, place and variation come from the rules.
 */
type Voice = (s: Synth, out: AudioNode, at: number, p: number) => number;

const FLIGHT = METEOR.warning + METEOR.flight;

export const VOICES: Record<SoundId, Voice> = {
  ...TOWN_VOICES,
  ...FOLK_VOICES,
  ...FAITH_VOICES,
  ...COURT_VOICES,
  ...FATE_VOICES,
  ...DRAGON_VOICES,
  ...EARTH_VOICES,
  ...PLAGUE_VOICES,
  ...SKY_VOICES,
  ...SLOPE_VOICES,
  ...WAR_VOICES,
  ...SEA_VOICES,
  ...THING_VOICES,
  ignite(s, out, at, p) {
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 260 * p, to: 1500 * p, q: 0.9 }, gain: 1.1, rise: 0.08, fall: 0.38 });
    s.tone(out, at, { from: 130 * p, to: 58, gain: 0.45, rise: 0.02, fall: 0.22 });
    return VOICES.crackle(s, out, at + 0.12, p);
  },
  crackle(s, out, at, p) {
    let end = at;
    for (let k = s.rng.int(1, 4); k > 0; k--) {
      const snap = { type: 'bandpass', f: s.rng.range(1100, 4200) * p, q: 2.4 } as const;
      end = s.hiss(out, at + s.rng.float() * 0.16, { filter: snap, gain: s.rng.range(0.5, 1.2), rise: 0.001, fall: s.rng.range(0.012, 0.05) });
    }
    return Math.max(end, at + 0.2);
  },
  thunder(s, out, at, p) {
    for (let k = 0; k < 4; k++) {
      const tear = { type: 'highpass', f: 900 - 150 * k } as const;
      s.hiss(out, at + k * s.rng.range(0.03, 0.07), { filter: tear, gain: 0.8 - k * 0.14, rise: 0.001, fall: 0.09 + k * 0.03 });
    }
    s.tone(out, at, { from: 95 * p, to: 38, gain: 0.8, fall: 0.6 });
    const roll = { type: 'lowpass', f: 420 * p, to: 90 } as const;
    return s.hiss(out, at + 0.05, { color: 'brown', filter: roll, gain: 1.4, rise: 0.12, hold: 0.35, fall: 2.6, tremolo: [3.2, 0.5] });
  },
  whistle(s, out, at, p) {
    s.tone(out, at, { from: 2100 * p, to: 330 * p, gain: 0.4, rise: 0.25, hold: FLIGHT - 0.4, fall: 0.15, vibrato: [11, 30] });
    s.tone(out, at, { wave: 'triangle', from: 1050 * p, to: 160 * p, gain: 0.25, rise: 0.5, hold: FLIGHT - 0.65, fall: 0.15 });
    const air = { type: 'bandpass', f: 2600 * p, to: 420, q: 1.2 } as const;
    return s.hiss(out, at, { color: 'pink', filter: air, gain: 0.9, rise: FLIGHT - 0.12, fall: 0.14 });
  },
  boom(s, out, at, p) {
    s.tone(out, at, { from: 135 * p, to: 45 * p, glide: 0.16, gain: 1.1, fall: 1.1 });
    s.tone(out, at, { wave: 'triangle', from: 62 * p, to: 30, gain: 0.7, rise: 0.02, fall: 1.7 });
    s.hiss(out, at, { filter: { type: 'lowpass', f: 5200, to: 240 }, gain: 1, rise: 0.002, fall: 0.5 });
    const tail = { type: 'lowpass', f: 260 * p, to: 70 } as const;
    return s.hiss(out, at + 0.12, { color: 'brown', filter: tail, gain: 1.5, rise: 0.15, hold: 0.5, fall: 3, tremolo: [5, 0.45] });
  },
  splash(s, out, at, p) {
    s.tone(out, at, { from: 210 * p, to: 90, gain: 0.5, fall: 0.12 });
    s.hiss(out, at, { filter: { type: 'bandpass', f: 1900 * p, to: 620, q: 0.7 }, gain: 1.1, rise: 0.006, fall: 0.34 });
    let end = at;
    for (let k = 0; k < 3; k++) {
      const f = s.rng.range(700, 1500) * p;
      end = s.tone(out, at + 0.12 + k * s.rng.range(0.05, 0.1), { from: f, to: f * 1.7, gain: 0.13, fall: 0.06 });
    }
    return end + 0.1;
  },
  thud(s, out, at, p) {
    s.hiss(out, at, { color: 'pink', filter: { type: 'lowpass', f: 900 * p }, gain: 0.8, rise: 0.002, fall: 0.09 });
    return s.tone(out, at, { from: 150 * p, to: 48 * p, gain: 1, rise: 0.002, fall: 0.2 });
  },
  whoosh(s, out, at, p) {
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 380 * p, to: 1500 * p, q: 1.5 }, gain: 1.3, rise: 0.13, fall: 0.1 });
    return s.hiss(out, at + 0.12, { color: 'pink', filter: { type: 'bandpass', f: 1500 * p, to: 300 * p, q: 1.3 }, gain: 1.2, rise: 0.05, fall: 0.32 });
  },
  spawn(s, out, at, p) {
    s.tone(out, at, { from: 290 * p, to: 760 * p, glide: 0.08, gain: 0.75, fall: 0.13 });
    s.tone(out, at + 0.07, { from: 1568 * p, gain: 0.16, fall: 0.3 });
    return s.tone(out, at + 0.13, { from: 2093 * p, gain: 0.12, fall: 0.4 });
  },
  poof(s, out, at, p) {
    s.tone(out, at, { from: 420 * p, to: 130 * p, gain: 0.3, fall: 0.14 });
    return s.hiss(out, at, { color: 'pink', filter: { type: 'lowpass', f: 2600 * p, to: 260 }, gain: 1.2, rise: 0.012, fall: 0.3 });
  },
  sheep(s, out, at, p) {
    const f = 345 * p;
    const throat = { type: 'bandpass', f: 1050 * p, q: 1.4 } as const;
    s.tone(out, at, { wave: 'sawtooth', from: f * 1.08, to: f * 0.9, gain: 1, rise: 0.05, hold: 0.32, fall: 0.2, tremolo: [8.5, 0.75], vibrato: [8.5, 55], filter: throat });
    return s.tone(out, at, { wave: 'square', from: f * 1.08, to: f * 0.9, gain: 0.22, rise: 0.05, hold: 0.3, fall: 0.18, tremolo: [8.5, 0.7], filter: { type: 'bandpass', f: 2300 * p, q: 2 } });
  },
  deer(s, out, at, p) {
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 900 * p, q: 1.2 }, gain: 0.6, rise: 0.02, fall: 0.18 });
    return s.tone(out, at, { wave: 'sawtooth', from: 255 * p, to: 165 * p, gain: 1, rise: 0.03, hold: 0.06, fall: 0.2, filter: { type: 'bandpass', f: 620 * p, q: 1.3 } });
  },
  // A neigh: it climbs, breaks, and trembles all the way down.
  horse(s, out, at, p) {
    s.hiss(out, at + 0.55, { color: 'pink', filter: { type: 'bandpass', f: 760 * p, q: 1.1 }, gain: 0.5, rise: 0.03, fall: 0.22 });
    s.tone(out, at, { wave: 'sawtooth', from: 420 * p, to: 980 * p, gain: 0.7, rise: 0.04, hold: 0.04, fall: 0.12, vibrato: [11, 60], filter: { type: 'bandpass', f: 1300 * p, q: 0.9 } });
    return s.tone(out, at + 0.14, { wave: 'sawtooth', from: 960 * p, to: 360 * p, gain: 0.9, rise: 0.03, hold: 0.14, fall: 0.34, tremolo: [13, 0.7], vibrato: [13, 90], filter: { type: 'bandpass', f: 1150 * p, q: 0.9 } });
  },
  rabbit(s, out, at, p) {
    s.tone(out, at, { wave: 'triangle', from: 1500 * p, to: 2050 * p, gain: 0.8, rise: 0.012, fall: 0.07 });
    return s.tone(out, at + 0.11, { wave: 'triangle', from: 1750 * p, to: 1350 * p, gain: 0.7, rise: 0.012, fall: 0.09 });
  },
  wolf(s, out, at, p) {
    s.tone(out, at, { wave: 'sawtooth', from: 210 * p, to: 330 * p, glide: 0.05, gain: 1, rise: 0.012, hold: 0.03, fall: 0.13, filter: { type: 'bandpass', f: 760 * p, q: 1.1 } });
    return s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 1100 * p, q: 0.8 }, gain: 0.7, rise: 0.012, fall: 0.15 });
  },
  howl(s, out, at, p) {
    const rise = at + 0.6;
    s.tone(out, at, { from: 255 * p, to: 520 * p, gain: 0.55, rise: 0.25, hold: 0.3, fall: 0.25 });
    s.tone(out, rise, { from: 520 * p, to: 455 * p, gain: 0.7, rise: 0.2, hold: 1.1, fall: 1, vibrato: [4.6, 22] });
    return s.tone(out, rise, { wave: 'triangle', from: 1040 * p, to: 910 * p, gain: 0.12, rise: 0.3, hold: 0.9, fall: 0.8, vibrato: [4.6, 22] });
  },
  bear(s, out, at, p) {
    s.hiss(out, at, { color: 'brown', filter: { type: 'bandpass', f: 380 * p, q: 0.8 }, gain: 0.9, rise: 0.12, hold: 0.25, fall: 0.35 });
    return s.tone(out, at, { wave: 'sawtooth', from: 96 * p, to: 68 * p, gain: 1, rise: 0.1, hold: 0.3, fall: 0.4, tremolo: [23, 0.7], filter: { type: 'lowpass', f: 620 * p, to: 260 } });
  },
  fish(s, out, at, p) {
    s.tone(out, at, { from: 320 * p, to: 880 * p, gain: 0.8, fall: 0.07 });
    return s.tone(out, at + 0.09, { from: 420 * p, to: 1150 * p, gain: 0.6, fall: 0.06 });
  },
  hurt(s, out, at, p) {
    return s.tone(out, at, { wave: 'triangle', from: 720 * p, to: 350 * p, gain: 1, rise: 0.01, hold: 0.03, fall: 0.15, vibrato: [28, 40] });
  },
  hiss(s, out, at, p) {
    return s.hiss(out, at, { filter: { type: 'highpass', f: 2400 * p, to: 5200 }, gain: 0.9, rise: 0.03, fall: 0.55 });
  },
  chime(s, out, at, p) {
    s.tone(out, at, { from: 1046 * p, gain: 0.7, fall: 1.3 });
    s.tone(out, at, { from: 1046 * 2.76 * p, gain: 0.16, fall: 0.5 });
    return s.tone(out, at + 0.05, { from: 1568 * p, gain: 0.3, fall: 1.1 });
  },
  treefall(s, out, at, p) {
    const creak = { type: 'bandpass', f: 720 * p, q: 3 } as const;
    s.tone(out, at, { wave: 'sawtooth', from: 74 * p, to: 41 * p, gain: 1.2, rise: 0.05, hold: 0.12, fall: 0.25, tremolo: [19, 0.9], filter: creak });
    s.hiss(out, at + 0.2, { filter: { type: 'bandpass', f: 2600, to: 900, q: 0.6 }, gain: 0.5, rise: 0.16, fall: 0.3 });
    return VOICES.thud(s, out, at + 0.45, p * 0.8);
  },
  rumble(s, out, at, p) {
    return s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 240 * p, to: 120 }, gain: 1.6, rise: 0.12, hold: 0.2, fall: 0.6, tremolo: [9, 0.6] });
  },
  blip(s, out, at, p) {
    s.tone(out, at, { from: 196 * p, to: 175 * p, gain: 0.8, rise: 0.006, fall: 0.09 });
    return s.tone(out, at + 0.09, { from: 147 * p, to: 131 * p, gain: 0.8, rise: 0.006, fall: 0.14 });
  },
  // Peoples murmur in syllables without words: a buzzing throat through one vowel after the other.
  human: (s, out, at, p) => murmur(s, out, at, 150 * p, [[620, 1], [440, 1.12], [700, 0.92]], 0.1),
  elf: (s, out, at, p) => murmur(s, out, at, 235 * p, [[520, 1], [900, 1.26], [640, 1.12], [480, 1.5]], 0.13),
  dwarf: (s, out, at, p) => murmur(s, out, at, 104 * p, [[420, 1], [560, 0.94], [380, 0.84]], 0.11),
  orc(s, out, at, p) {
    s.hiss(out, at, { color: 'brown', filter: { type: 'bandpass', f: 520 * p, q: 1 }, gain: 0.5, rise: 0.02, fall: 0.22 });
    return murmur(s, out, at, 88 * p, [[480, 1], [360, 0.8]], 0.15);
  },
  hit(s, out, at, p) {
    s.tone(out, at, { from: 190 * p, to: 70 * p, gain: 1, rise: 0.002, fall: 0.1 });
    return s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 1700 * p, q: 0.9 }, gain: 0.8, rise: 0.001, fall: 0.055 });
  },
  chop(s, out, at, p) {
    // The blade bites, the hollow trunk answers.
    s.hiss(out, at, { filter: { type: 'bandpass', f: 2400 * p, q: 1.1 }, gain: 0.9, rise: 0.001, fall: 0.03 });
    s.tone(out, at, { wave: 'triangle', from: 420 * p, to: 250 * p, gain: 0.8, rise: 0.001, fall: 0.06 });
    return s.tone(out, at + 0.004, { from: 170 * p, to: 120 * p, gain: 0.7, rise: 0.002, fall: 0.13 });
  },
  hammer(s, out, at, p) {
    s.hiss(out, at, { filter: { type: 'bandpass', f: 3100 * p, q: 1.6 }, gain: 0.6, rise: 0.001, fall: 0.018 });
    s.tone(out, at, { wave: 'triangle', from: 760 * p, to: 610 * p, gain: 0.8, rise: 0.001, fall: 0.045 });
    return s.tone(out, at, { from: 260 * p, to: 190 * p, gain: 0.6, rise: 0.001, fall: 0.08 });
  },
  dig(s, out, at, p) {
    s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 950 * p, to: 420 * p, q: 0.8 }, gain: 1, rise: 0.006, fall: 0.11 });
    return s.tone(out, at, { from: 120 * p, to: 70 * p, gain: 0.5, rise: 0.002, fall: 0.07 });
  },
  rustle(s, out, at, p) {
    s.hiss(out, at, { filter: { type: 'highpass', f: 3200 * p }, gain: 0.5, rise: 0.02, fall: 0.08 });
    return s.hiss(out, at + 0.07, { filter: { type: 'bandpass', f: 4200 * p, q: 0.8 }, gain: 0.6, rise: 0.02, fall: 0.12 });
  },
  musket(s, out, at, p) {
    // A dry crack, and the hiss of the pan before it.
    s.hiss(out, at, { filter: { type: 'highpass', f: 3800 * p }, gain: 0.25, rise: 0.004, fall: 0.05 });
    s.tone(out, at + 0.03, { from: 260 * p, to: 70 * p, glide: 0.04, gain: 0.8, rise: 0.001, fall: 0.12 });
    return s.hiss(out, at + 0.03, { filter: { type: 'lowpass', f: 6200 * p, to: 500 }, gain: 1, rise: 0.001, fall: 0.22 });
  },
  cannon(s, out, at, p) {
    s.tone(out, at, { from: 120 * p, to: 38 * p, glide: 0.12, gain: 1.1, rise: 0.001, fall: 0.6 });
    s.hiss(out, at, { filter: { type: 'lowpass', f: 4200 * p, to: 200 }, gain: 1, rise: 0.001, fall: 0.35 });
    return s.hiss(out, at + 0.08, { color: 'brown', filter: { type: 'lowpass', f: 320 * p, to: 80 }, gain: 1.2, rise: 0.08, hold: 0.15, fall: 1.4 });
  },
  bow(s, out, at, p) {
    s.tone(out, at, { wave: 'triangle', from: 330 * p, to: 250 * p, gain: 0.7, rise: 0.001, fall: 0.09, vibrato: [38, 60] });
    return s.hiss(out, at + 0.02, { color: 'pink', filter: { type: 'bandpass', f: 1200 * p, to: 2600 * p, q: 1.4 }, gain: 0.7, rise: 0.03, fall: 0.12 });
  },
  pick(s, out, at, p) {
    // Iron on rock: a short click with a stony ring and a trickle of gravel.
    s.hiss(out, at, { filter: { type: 'bandpass', f: 4200 * p, q: 2 }, gain: 0.8, rise: 0.001, fall: 0.02 });
    s.tone(out, at, { wave: 'triangle', from: 1480 * p, to: 1390 * p, gain: 0.45, rise: 0.001, fall: 0.07 });
    return s.hiss(out, at + 0.05, { color: 'pink', filter: { type: 'bandpass', f: 1500 * p, to: 900 * p, q: 1.2 }, gain: 0.35, rise: 0.01, fall: 0.1 });
  },
  anvil(s, out, at, p) {
    // The bell of a struck anvil: partials that do not fit together.
    s.hiss(out, at, { filter: { type: 'highpass', f: 5200 }, gain: 0.4, rise: 0.001, fall: 0.014 });
    s.tone(out, at, { from: 1170 * p, to: 1165 * p, gain: 0.6, rise: 0.001, fall: 0.3 });
    s.tone(out, at, { from: 2830 * p, to: 2820 * p, gain: 0.32, rise: 0.001, fall: 0.2 });
    return s.tone(out, at, { from: 4410 * p, to: 4400 * p, gain: 0.16, rise: 0.001, fall: 0.11 });
  },
  coin(s, out, at, p) {
    s.tone(out, at, { from: 2350 * p, to: 2340 * p, gain: 0.5, rise: 0.001, fall: 0.09 });
    s.tone(out, at + 0.07, { from: 3140 * p, to: 3130 * p, gain: 0.5, rise: 0.001, fall: 0.16 });
    return s.tone(out, at + 0.13, { from: 2790 * p, to: 2780 * p, gain: 0.3, rise: 0.001, fall: 0.14 });
  },
  horn(s, out, at, p) {
    // A cow horn: two long calls, a fifth apart, with breath in them.
    let end = at;
    for (const [k, f] of [98, 147].entries()) {
      const from = at + k * 0.62;
      const throat = { type: 'lowpass', f: 420 * p, to: 900 * p, q: 1.6 } as const;
      s.hiss(out, from, { color: 'pink', filter: { type: 'bandpass', f: 700 * p, q: 0.8 }, gain: 0.18, rise: 0.08, hold: 0.3, fall: 0.3 });
      s.tone(out, from, { wave: 'sawtooth', from: f * 0.96 * p, to: f * p, glide: 0.09, gain: 0.7, rise: 0.07, hold: 0.36, fall: 0.3 + k * 0.4, filter: throat });
      end = s.tone(out, from, { wave: 'triangle', from: f * 1.92 * p, to: f * 2 * p, glide: 0.09, gain: 0.35, rise: 0.09, hold: 0.34, fall: 0.3 + k * 0.4 });
    }
    return end;
  },
  clash(s, out, at, p) {
    // Blade on blade: a bright scrape and two rings that beat against each other.
    s.hiss(out, at, { filter: { type: 'highpass', f: 4200 * p }, gain: 0.7, rise: 0.001, fall: 0.05 });
    s.tone(out, at, { wave: 'triangle', from: 1890 * p, to: 1840 * p, gain: 0.5, rise: 0.001, fall: 0.16 });
    return s.tone(out, at + 0.006, { from: 3170 * p, to: 3120 * p, gain: 0.35, rise: 0.001, fall: 0.22 });
  },
  bless(s, out, at, p) {
    // A choir on one open chord, and a glint far above it.
    let end = at;
    for (const [k, f] of [262, 392, 523, 659].entries()) {
      end = s.tone(out, at + k * 0.05, { wave: 'triangle', from: f * p, gain: 0.34, rise: 0.22, hold: 0.35, fall: 1.3, vibrato: [5.2, 9 + k * 2] });
    }
    s.tone(out, at + 0.3, { from: 2093 * p, gain: 0.12, rise: 0.02, fall: 1 });
    s.tone(out, at + 0.44, { from: 2637 * p, gain: 0.09, rise: 0.02, fall: 1.1 });
    return end;
  },
  curse(s, out, at, p) {
    // Two low voices that do not get along, sinking, with a cold breath over them.
    const throat = { type: 'lowpass', f: 700 * p, to: 180 * p, q: 2 } as const;
    s.tone(out, at, { wave: 'sawtooth', from: 116 * p, to: 82 * p, gain: 0.7, rise: 0.08, hold: 0.45, fall: 1, filter: throat, tremolo: [6, 0.35] });
    s.tone(out, at, { wave: 'sawtooth', from: 123 * p, to: 87 * p, gain: 0.6, rise: 0.12, hold: 0.45, fall: 1, filter: throat });
    s.tone(out, at + 0.1, { from: 466 * p, to: 311 * p, gain: 0.16, rise: 0.1, hold: 0.2, fall: 0.8, vibrato: [7, 24] });
    return s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 1500 * p, to: 300 * p, q: 1.6 }, gain: 0.55, rise: 0.25, hold: 0.2, fall: 1.1 });
  },
  fertility(s, out, at, p) {
    // A harp runs upward, and leaves unfold.
    let end = at;
    for (const [k, f] of [392, 440, 523, 587, 784, 880].entries()) {
      end = s.tone(out, at + k * 0.075, { wave: 'triangle', from: f * p, gain: 0.5 - k * 0.04, rise: 0.002, fall: 0.55 + k * 0.08 });
    }
    s.hiss(out, at + 0.1, { filter: { type: 'bandpass', f: 2800 * p, to: 4600 * p, q: 1 }, gain: 0.22, rise: 0.2, fall: 0.45 });
    return end;
  },
  gift(s, out, at, p) {
    // One great bell, and the answer of a small one.
    s.tone(out, at, { from: 294 * p, gain: 0.6, rise: 0.002, fall: 2.2 });
    s.tone(out, at, { from: 294 * 2.4 * p, gain: 0.24, rise: 0.002, fall: 1 });
    s.tone(out, at, { from: 294 * 3.01 * p, gain: 0.14, rise: 0.002, fall: 0.6 });
    s.tone(out, at + 0.28, { from: 880 * p, gain: 0.3, rise: 0.002, fall: 1.3 });
    return s.tone(out, at + 0.42, { from: 1175 * p, gain: 0.26, rise: 0.002, fall: 1.6 });
  },
};

/** Short syllables, each a vowel (the filter) and a step of the melody. Returns the end. */
function murmur(s: Synth, out: AudioNode, at: number, pitch: number, syllables: readonly (readonly [number, number])[], length: number): number {
  let end = at;
  for (const [k, [vowel, step]] of syllables.entries()) {
    const f = pitch * step;
    end = s.tone(out, at + k * length * 1.15, {
      wave: 'sawtooth', from: f * 1.04, to: f * 0.96, gain: 1, rise: 0.018, hold: length * 0.45, fall: length * 0.5,
      filter: { type: 'bandpass', f: vowel, q: 2.4 },
    });
  }
  return end;
}

export const UI_VOICES: Record<UiSoundId, Voice> = {
  hover: (s, out, at, p) => s.tone(out, at, { from: 1900 * p, to: 1500 * p, gain: 0.7, rise: 0.002, fall: 0.022 }),
  click(s, out, at, p) {
    s.hiss(out, at, { filter: { type: 'bandpass', f: 2600 * p, q: 1 }, gain: 0.7, rise: 0.001, fall: 0.016 });
    return s.tone(out, at, { from: 620 * p, to: 330 * p, gain: 0.8, rise: 0.001, fall: 0.05 });
  },
  tick: (s, out, at, p) => s.tone(out, at, { wave: 'triangle', from: 880 * p, gain: 0.9, rise: 0.001, fall: 0.04 }),
  select(s, out, at, p) {
    s.tone(out, at, { from: 784 * p, gain: 0.8, rise: 0.003, fall: 0.22 });
    s.tone(out, at, { from: 2160 * p, gain: 0.12, rise: 0.003, fall: 0.1 });
    return s.tone(out, at + 0.06, { from: 1175 * p, gain: 0.75, rise: 0.003, fall: 0.5 });
  },
  pick: (s, out, at, p) => s.tone(out, at, { from: 520 * p, to: 1040 * p, glide: 0.07, gain: 0.8, rise: 0.003, fall: 0.14 }),
  pause(s, out, at, p) {
    s.tone(out, at, { from: 587 * p, gain: 0.7, fall: 0.2 });
    return s.tone(out, at + 0.09, { from: 392 * p, gain: 0.7, fall: 0.45 });
  },
  resume(s, out, at, p) {
    s.tone(out, at, { from: 392 * p, gain: 0.7, fall: 0.2 });
    return s.tone(out, at + 0.09, { from: 587 * p, gain: 0.7, fall: 0.45 });
  },
  open: (s, out, at, p) => s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 500 * p, to: 2200 * p, q: 1.2 }, gain: 1.4, rise: 0.06, fall: 0.1 }),
  close: (s, out, at, p) => s.hiss(out, at, { color: 'pink', filter: { type: 'bandpass', f: 1900 * p, to: 420 * p, q: 1.2 }, gain: 1.4, rise: 0.02, fall: 0.13 }),
  note(s, out, at, p) {
    s.tone(out, at, { from: 880 * p, gain: 0.7, fall: 0.35 });
    return s.tone(out, at + 0.11, { from: 1175 * p, gain: 0.6, fall: 0.7 });
  },
  alert(s, out, at, p) {
    s.tone(out, at, { wave: 'triangle', from: 440 * p, gain: 0.8, fall: 0.3 });
    return s.tone(out, at + 0.16, { wave: 'triangle', from: 349 * p, gain: 0.8, fall: 0.8 });
  },
  deny: (s, out, at, p) => VOICES.blip(s, out, at, p),
  begin(s, out, at, p) {
    let end = at;
    for (const [k, f] of [196, 294, 440, 587, 880].entries()) {
      end = s.tone(out, at + k * 0.13, { from: f * p, gain: 0.42 - k * 0.04, rise: 0.05 + k * 0.02, fall: 2.2 });
    }
    return end;
  },
  /** One stroke of a great gong, and three voices that rise out of it: a page is turned. */
  age(s, out, at, p) {
    s.hiss(out, at, { color: 'brown', filter: { type: 'lowpass', f: 420 * p, q: 0.8 }, gain: 0.9, rise: 0.004, fall: 0.5 });
    for (const [f, gain] of [[98, 0.8], [147, 0.4], [233, 0.22], [331, 0.12]] as const) s.tone(out, at, { from: f * p * 1.01, to: f * p, glide: 0.4, gain, rise: 0.006, fall: 3 });
    let end = at;
    for (const [k, f] of [294, 370, 440].entries()) {
      end = s.tone(out, at + 0.5 + k * 0.22, { wave: 'triangle', from: f * p, gain: 0.2, rise: 0.5, hold: 0.5, fall: 1.4, vibrato: [4.6, 9], filter: { type: 'lowpass', f: 1300, q: 0.6 } });
    }
    return end;
  },
};
