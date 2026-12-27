import { AMBIENCE, AUDIO, type VolumeId } from '../engine/config';
import type { Rng } from '../engine/Rng';

/** Straight up to the ceiling, then an ever flatter curve that never reaches 1. */
function softCurve(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const curve = new Float32Array(n);
  const knee = AUDIO.ceiling;
  for (let i = 0; i < n; i++) {
    // The shaper sees -1..1, which stands for -2..2 here.
    const x = ((i / (n - 1)) * 2 - 1) * 2;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= knee ? a : knee + (0.99 - knee) * Math.tanh((a - knee) / (0.99 - knee)));
  }
  return curve;
}

/** Echoes of a large hall: noise that dies away, and grows darker as it does. */
function hall(ctx: BaseAudioContext, rng: Rng): AudioBuffer {
  const { seconds, decay } = AUDIO.room;
  const n = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const out = buffer.getChannelData(c);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const dark = 0.25 + 0.7 * t;
      last += (rng.float() * 2 - 1 - last) * (1 - dark);
      out[i] = last * (1 - t) ** decay * Math.min(1, i / 200);
    }
  }
  return buffer;
}

/** A bus with its volume; what goes into `wet` comes back as echoes. */
export interface Bus {
  readonly dry: GainNode;
  readonly wet: GainNode;
}

/** Buses → master → compressor → soft ceiling → loudspeakers, with one shared reverb. */
export class Mixer {
  readonly music: Bus;
  readonly effects: Bus;
  readonly ui: Bus;
  readonly ambience: Bus;
  /** All that sounds outside goes through it into `ambience`: snow swallows what is high. */
  readonly air: BiquadFilterNode;
  private readonly master: GainNode;

  constructor(readonly ctx: BaseAudioContext, rng: Rng) {
    const { threshold, knee, ratio, attack, release } = AUDIO.compressor;
    this.master = ctx.createGain();
    const compressor = new DynamicsCompressorNode(ctx, { threshold, knee, ratio, attack, release });
    const half = new GainNode(ctx, { gain: 0.5 });
    const ceiling = new WaveShaperNode(ctx, { curve: softCurve() });
    this.master.connect(compressor).connect(half).connect(ceiling).connect(ctx.destination);
    const echoes = new ConvolverNode(ctx, { buffer: hall(ctx, rng) });
    echoes.connect(new GainNode(ctx, { gain: AUDIO.room.gain })).connect(this.master);
    const bus = (): Bus => {
      const dry = new GainNode(ctx, { gain: 0 });
      const wet = new GainNode(ctx, { gain: 0 });
      dry.connect(this.master);
      wet.connect(echoes);
      return { dry, wet };
    };
    this.master.gain.value = 0;
    this.music = bus();
    this.effects = bus();
    this.ui = bus();
    this.ambience = bus();
    this.air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: AMBIENCE.hush[0], Q: 0.5 });
    this.air.connect(this.ambience.dry);
  }

  setVolumes(volume: Readonly<Record<VolumeId, number>>, muted: boolean): void {
    const at = this.ctx.currentTime;
    const set = (node: GainNode, value: number): void => {
      node.gain.setTargetAtTime(value ** AUDIO.taper, at, AUDIO.glide);
    };
    set(this.master, muted ? 0 : volume.master);
    const both = ({ dry, wet }: Bus, value: number): void => {
      set(dry, value);
      set(wet, value);
    };
    both(this.music, volume.music);
    both(this.effects, volume.effects);
    both(this.ui, volume.effects);
    both(this.ambience, volume.ambience);
  }
}
