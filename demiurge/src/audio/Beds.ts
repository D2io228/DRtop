import type { Mixer } from './Mixer';
import type { NoiseColor, Synth } from './Synth';

/** An endless sound whose loudness and place follow the view. */
export interface Bed {
  readonly gain: GainNode;
  readonly pan: StereoPannerNode;
}

/** Three people who talk at the same time: pitch in hertz, where the mouth resonates, and how fast the syllables come. */
const TALKERS = [[112, 560, 3.1], [164, 840, 4.3], [221, 1150, 3.7]] as const;
/** The same three when they shout. */
const SHOUTERS = [[188, 820, 5.3], [246, 1080, 6.7], [310, 1420, 6.1]] as const;
/** Crickets: hertz, trills per second within a chirp, chirps per second, and where they sit. */
const CRICKETS = [[4150, 31, 2.1, -0.7], [4480, 36, 1.7, 0.6], [4870, 29, 2.6, 0.1]] as const;

/** What is tuned while it sounds. */
export interface Knobs {
  readonly wind: AudioParam;
  readonly leaves: AudioParam;
  /** Of the talkers: what follows the people in view, and its frequency for humans. */
  readonly voices: ReadonlyArray<readonly [param: AudioParam, hertz: number]>;
}

/** Builds everything that never stops: noise and hum, shaped by filters and slow waves. */
export function makeBeds(synth: Synth, mixer: Mixer) {
  const { ctx } = synth;
  const voices: Array<readonly [AudioParam, number]> = [];
  const filtered = (color: NoiseColor, type: BiquadFilterType, frequency: number, Q = 0.7): BiquadFilterNode => {
    const filter = new BiquadFilterNode(ctx, { type, frequency, Q });
    synth.loop(color).connect(filter);
    return filter;
  };
  const wavering = (source: AudioNode, base: number, ...waves: ReadonlyArray<readonly [hz: number, depth: number]>): GainNode => {
    const node = new GainNode(ctx, { gain: base });
    for (const [hz, depth] of waves) synth.sway(node.gain, hz, depth);
    source.connect(node);
    return node;
  };
  const into = (out: AudioNode, ...sources: readonly AudioNode[]): Bed => {
    const gain = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx);
    for (const source of sources) source.connect(gain);
    gain.connect(pan).connect(out);
    return { gain, pan };
  };
  const bed = (...sources: readonly AudioNode[]): Bed => into(mixer.air, ...sources);
  /** A voice in a crowd: no words, only the rise and fall of them. */
  const talker = (hertz: number, mouth: number, pace: number, tuned: boolean): AudioNode => {
    const throat = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hertz });
    synth.sway(throat.detune, pace * 0.23, 160);
    synth.sway(throat.detune, pace * 0.61, 90);
    const lips = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: mouth, Q: 3.2 });
    synth.sway(lips.frequency, pace * 0.83, mouth * 0.3);
    throat.connect(lips);
    throat.start();
    if (tuned) voices.push([throat.frequency, hertz], [lips.frequency, mouth]);
    return wavering(wavering(lips, 0.42, [pace, 0.34]), 0.55, [pace * 0.093, 0.45]);
  };
  const cricket = ([hertz, trill, pace, side]: (typeof CRICKETS)[number]): AudioNode => {
    const wing = new OscillatorNode(ctx, { frequency: hertz });
    wing.start();
    const place = new StereoPannerNode(ctx, { pan: side });
    // Trills within chirps, and now and then a rest.
    wavering(wavering(wavering(wing, 0.5, [trill, 0.5]), 0.3, [pace, 0.7]), 0.6, [pace * 0.037, 0.4]).connect(place);
    return place;
  };

  const wind = filtered('brown', 'bandpass', 380, 0.6);
  synth.sway(wind.frequency, 0.07, 110);
  synth.sway(wind.frequency, 0.19, 50);
  const howl = filtered('pink', 'bandpass', 560, 11);
  synth.sway(howl.frequency, 0.13, 130);
  synth.sway(howl.frequency, 0.31, 60);
  const whine = filtered('pink', 'bandpass', 930, 16);
  synth.sway(whine.frequency, 0.17, 210);
  const leaves = filtered('white', 'bandpass', 3300, 0.6);
  const babble = filtered('white', 'bandpass', 1500, 2.2);
  synth.sway(babble.frequency, 3.7, 420);
  synth.sway(babble.frequency, 5.9, 260);

  const beds = {
    wind: bed(wavering(wind, 0.75, [0.11, 0.25], [0.043, 0.16])),
    howl: bed(wavering(howl, 1.5, [0.23, 0.7], [0.09, 0.4]), wavering(whine, 1, [0.19, 0.6], [0.37, 0.3])),
    // Swells every 7.3 and 8.9 seconds; the foam comes with the first of them.
    ocean: bed(wavering(filtered('pink', 'lowpass', 520), 0.55, [1 / 7.3, 0.3], [1 / 8.9, 0.14]), wavering(filtered('pink', 'bandpass', 2300, 0.5), 0.16, [1 / 7.3, 0.12], [1 / 6.1, 0.035])),
    brook: bed(wavering(babble, 0.7, [2.3, 0.2], [0.7, 0.12]), wavering(filtered('pink', 'bandpass', 640, 1.4), 0.6, [4.1, 0.25])),
    leaves: bed(wavering(leaves, 0.6, [0.11, 0.26], [0.27, 0.12])),
    fire: bed(wavering(filtered('brown', 'lowpass', 340), 0.8, [3.1, 0.12], [0.6, 0.15])),
    rain: bed(wavering(filtered('white', 'bandpass', 2100, 0.5), 0.8, [0.31, 0.1]), wavering(filtered('white', 'highpass', 5200), 0.35)),
    downpour: bed(wavering(filtered('brown', 'bandpass', 520, 0.4), 0.9, [0.21, 0.2], [0.53, 0.1]), wavering(filtered('pink', 'bandpass', 1300, 0.5), 0.3, [0.4, 0.1])),
    // Needles on frozen ground: all that is left of the high tones in snow.
    flakes: into(mixer.ambience.dry, wavering(filtered('white', 'highpass', 6500), 0.5, [0.37, 0.25], [7.3, 0.2])),
    crickets: bed(...CRICKETS.map(cricket)),
    cicadas: bed(wavering(wavering(filtered('white', 'bandpass', 5700, 15), 2.6, [88, 2.2]), 0.6, [0.21, 0.3], [0.083, 0.15])),
    crowd: bed(...TALKERS.map(([hertz, mouth, pace]) => talker(hertz, mouth, pace, true))),
    din: bed(
      ...SHOUTERS.map(([hertz, mouth, pace]) => talker(hertz, mouth, pace, false)),
      wavering(filtered('pink', 'bandpass', 760, 0.7), 0.42, [2.3, 0.16], [0.7, 0.12]),
      // Steel on steel, never in step.
      wavering(filtered('white', 'bandpass', 3700, 5), 0.3, [7.9, 0.2], [5.3, 0.16]),
    ),
  } as const satisfies Record<string, Bed>;
  const knobs: Knobs = { wind: wind.frequency, leaves: leaves.frequency, voices };
  return { beds, knobs };
}
