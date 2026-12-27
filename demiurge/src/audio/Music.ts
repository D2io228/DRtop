import { MOODS, MUSIC, SKY_MUSIC, type Mood, type Season } from '../engine/config';
import type { Mixer } from './Mixer';
import type { Synth } from './Synth';

/** C3; roots are semitones above it. */
const C3 = 130.81;

export const hertz = (semitones: number): number => C3 * 2 ** (semitones / 12);

/** Semitones of a degree of the mode; the scale goes on in both directions. */
export function pitchOf(mood: Mood, degree: number): number {
  const n = mood.scale.length;
  const octave = Math.floor(degree / n);
  return mood.scale[degree - octave * n] + octave * 12;
}

/** A note of the melody: half beats after the start of the phrase, and a step of the five notes. */
interface Step {
  readonly at: number;
  readonly step: number;
}

/** What the sky adds: darkness, the light of a dawn, clouds with rain or snow in them, and snow on the ground; 0..1 each. */
export interface Sky {
  readonly night: number;
  readonly dawn: number;
  readonly gloom: number;
  readonly frost: number;
}

/** 1 = as the season has it. */
export function skyFactor(kind: Partial<Record<keyof Sky, number>>, sky: Sky): number {
  let factor = 1;
  for (const key of ['night', 'dawn', 'gloom', 'frost'] as const) factor *= 1 + (kind[key] ?? 0) * sky[key];
  return factor;
}

/**
 * Endless quiet music: four slow chords in the mode of the season, a few plucked notes above them,
 * and now and then nothing but their echo. By night the notes become a music box, at dawn there are
 * more of them, dark clouds bring a low tone, snow bells of ice. A low, uneasy layer joins while disasters last.
 */
export class Music {
  private readonly pads: BiquadFilterNode;
  private readonly plucks: GainNode;
  private readonly dread: GainNode;
  private readonly drones: OscillatorNode[] = [];
  /** Context time at which the next chord begins. */
  private next = -1;
  private chord = 0;
  private cycle = 0;
  private root = 0;
  private progression: readonly number[] = [];
  private phrase: readonly Step[] = [];
  private melody = 4;
  private tension = 0;
  private sky: Sky = { night: 0, dawn: 0, gloom: 0, frost: 0 };
  /** The low tone under dark clouds, and the clouds it was tuned for. */
  private dark = 0;
  private readonly cloud: GainNode;
  private readonly rumble: OscillatorNode;

  constructor(
    private readonly mixer: Mixer,
    private readonly synth: Synth,
  ) {
    const { ctx } = synth;
    this.pads = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 700, Q: 0.4 });
    this.pads.connect(mixer.music.dry);
    synth.sway(this.pads.frequency, 0.045, 190);
    this.plucks = new GainNode(ctx);
    this.plucks.connect(mixer.music.dry);
    this.dread = new GainNode(ctx, { gain: 0 });
    this.send(this.pads, 0.5);
    this.send(this.plucks, 0.8);
    this.root = synth.rng.int(MUSIC.root[0], MUSIC.root[1]);
    this.drone();
    this.cloud = new GainNode(ctx, { gain: 0 });
    this.rumble = new OscillatorNode(ctx, { type: 'triangle', frequency: hertz(this.root - 12) });
    this.rumble.connect(this.cloud).connect(mixer.music.dry);
    synth.sway(this.rumble.detune, 0.09, 14);
    this.rumble.start();
  }

  /** `danger` 0..1. Plans one chord at a time, shortly before it is due. */
  update(season: Season, danger: number, sky: Sky, dtMs: number): void {
    const { ctx } = this.synth;
    const now = ctx.currentTime;
    if (Math.abs(sky.gloom - this.dark) > 0.02) {
      this.dark = sky.gloom;
      this.cloud.gain.setTargetAtTime(this.dark ** 2 * SKY_MUSIC.gloom * MUSIC.pad, now, MUSIC.rise);
    }
    this.sky = sky;
    if (Math.abs(danger - this.tension) > 0.01) {
      const seconds = danger > this.tension ? MUSIC.rise : MUSIC.calm;
      this.tension += (danger - this.tension) * Math.min(1, dtMs / 1000 / seconds) * 2.5;
      this.dread.gain.setTargetAtTime(this.tension * MUSIC.tension, now, 0.2);
    }
    if (this.next < 0) this.next = now + 0.8;
    // After a long break (a hidden tab, a busy moment) the music goes on from here.
    if (this.next < now - 1) this.next = now + 0.2;
    if (now < this.next - MUSIC.ahead) return;
    this.play(MOODS[season], this.next);
  }

  private play(mood: Mood, at: number): void {
    const { rng } = this.synth;
    if (this.chord === 0) this.turn(mood);
    const beats = rng.int(MUSIC.chord[0], MUSIC.chord[1]);
    const seconds = beats * MUSIC.half;
    const degree = this.progression[this.chord];
    this.pads.frequency.setTargetAtTime(mood.warmth * skyFactor(SKY_MUSIC.warmth, this.sky) * rng.range(0.85, 1.15), at, 3);
    // Root and fifth below, ninth and third above: open and never thick.
    const voicing = [degree - 7, degree - 3, degree, degree + 4, degree + 8, degree + 9];
    for (const [k, note] of voicing.entries()) this.pad(hertz(this.root + pitchOf(mood, note)), at, seconds, k);
    for (const drone of this.drones) {
      drone.frequency.setTargetAtTime(hertz(this.root - 12) * (drone === this.drones[1] ? 2 ** (1 / 12) : 1), at, 0.8);
    }
    this.rumble.frequency.setTargetAtTime(hertz(this.root - 12), at, 1.5);
    const notes = mood.notes * skyFactor(SKY_MUSIC.notes, this.sky);
    this.sing(mood, at, beats, notes * rng.range(0.4, 1.5));
    this.next = at + seconds;
    this.chord = (this.chord + 1) % this.progression.length;
    if (this.chord === 0 && ++this.cycle % MUSIC.restEvery === 0) {
      const rest = rng.int(MUSIC.rest[0], MUSIC.rest[1]);
      this.sing(mood, this.next, rest, notes * 0.6);
      this.next += rest * MUSIC.half;
    }
  }

  /** A new round: other chords, perhaps another key. */
  private turn(mood: Mood): void {
    const { rng } = this.synth;
    const others = mood.progressions.filter((p) => p !== this.progression);
    this.progression = rng.pick(others);
    const root = this.root + rng.pick(MUSIC.drift);
    if (root >= MUSIC.root[0] && root <= MUSIC.root[1]) this.root = root;
  }

  /** Two voices slightly out of tune, on both sides. */
  private pad(f: number, at: number, seconds: number, k: number): void {
    const { ctx, rng } = this.synth;
    const end = at + seconds + MUSIC.fade;
    const swell = MUSIC.swell * rng.range(0.7, 1.3);
    const loud = MUSIC.pad * skyFactor(SKY_MUSIC.pads, this.sky) * (k === 0 ? 1.5 : k > 3 ? 0.6 : 1);
    for (const side of [-1, 1]) {
      const osc = new OscillatorNode(ctx, { type: k < 2 ? 'triangle' : 'sawtooth', frequency: f, detune: side * rng.range(4, 9) });
      const envelope = new GainNode(ctx, { gain: 0 });
      const pan = new StereoPannerNode(ctx, { pan: k === 0 ? 0 : side * 0.55 });
      const top = loud * (k < 2 ? 1.3 : 0.55);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(top, at + swell);
      envelope.gain.setValueAtTime(top, at + seconds);
      envelope.gain.linearRampToValueAtTime(0, end);
      osc.connect(envelope).connect(pan).connect(this.pads);
      osc.start(at);
      osc.stop(end);
    }
  }

  /** Sparse notes; sometimes the last phrase comes back, a little higher or lower. */
  private sing(mood: Mood, at: number, beats: number, chance: number): void {
    const { rng } = this.synth;
    const again = this.phrase.length > 1 && rng.chance(MUSIC.echo);
    if (!again) {
      const steps: Step[] = [];
      for (let k = rng.int(1, 5); k < beats - 1; k++) {
        if (!rng.chance(chance)) continue;
        // A walk with small steps, pulled back to the middle.
        this.melody += rng.pick([-2, -1, -1, 1, 1, 2]) - Math.sign(this.melody - 5) * (Math.abs(this.melody - 5) > 4 ? 2 : 0);
        steps.push({ at: k, step: this.melody });
      }
      this.phrase = steps;
    }
    const shift = again ? rng.pick([0, 1, -1]) : 0;
    for (const { at: beat, step } of this.phrase) {
      if (beat < beats) this.pluck(mood, at + beat * MUSIC.half + rng.range(0, 0.03), step + shift);
    }
  }

  private pluck(mood: Mood, at: number, step: number): void {
    const { synth } = this;
    const { rng, ctx } = synth;
    const octave = Math.floor(step / 5);
    // A music box by night: higher, softer, and it rings longer.
    const box = this.sky.night > SKY_MUSIC.box;
    const f = hertz(this.root + (box ? 24 : 12) + mood.five[step - octave * 5] + octave * 12);
    const loud = MUSIC.pluck * rng.range(0.45, 1) * (box ? 0.6 : 1);
    const pan = new StereoPannerNode(ctx, { pan: rng.range(-0.6, 0.6) });
    pan.connect(this.plucks);
    synth.tone(pan, at, { from: f, gain: loud, rise: 0.006, fall: 2.2 });
    synth.tone(pan, at, { from: f * 2, gain: loud * 0.3, rise: 0.004, fall: 0.9 });
    synth.tone(pan, at, { from: f * 5.4, gain: loud * (box ? 0.12 : 0.05), rise: 0.002, fall: box ? 0.5 : 0.12 });
    if (this.sky.frost > 0.3) synth.tone(pan, at + 0.09, { from: f * 4.02, gain: loud * SKY_MUSIC.glass * this.sky.frost, rise: 0.003, fall: 1.6, vibrato: [5.5, 9] });
  }

  /** Two low voices a semitone apart, which beat against each other, and one an octave above. */
  private drone(): void {
    const { ctx } = this.synth;
    const dark = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420, Q: 1.2 });
    const pulse = new GainNode(ctx, { gain: 0.65 });
    this.synth.sway(pulse.gain, 0.83, 0.35);
    for (const step of [-12, -11, 0]) {
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hertz(this.root + step) });
      osc.connect(new GainNode(ctx, { gain: step === -11 ? 0.3 : 0.5 })).connect(dark);
      osc.start();
      if (step !== 0) this.drones.push(osc);
    }
    dark.connect(pulse).connect(this.dread).connect(this.mixer.music.dry);
  }

  private send(from: AudioNode, share: number): void {
    from.connect(new GainNode(this.synth.ctx, { gain: share })).connect(this.mixer.music.wet);
  }
}
