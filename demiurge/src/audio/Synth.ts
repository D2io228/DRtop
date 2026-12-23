import { AUDIO } from '../engine/config';
import type { Rng } from '../engine/Rng';

export type NoiseColor = 'white' | 'pink' | 'brown';

export interface Tone {
  wave?: OscillatorType;
  /** Hertz at the start and at the end, and the seconds in between. */
  from: number;
  to?: number;
  glide?: number;
  gain: number;
  /** Seconds until full loudness, at it, and until silence. */
  rise?: number;
  hold?: number;
  fall: number;
  /** Times per second, and cents (pitch) or share (loudness). */
  vibrato?: readonly [hz: number, cents: number];
  tremolo?: readonly [hz: number, depth: number];
  filter?: Filter;
}

export interface Filter {
  type: BiquadFilterType;
  f: number;
  /** Where the filter moves until the sound ends. */
  to?: number;
  q?: number;
}

export interface Hiss {
  color?: NoiseColor;
  filter: Filter;
  gain: number;
  rise?: number;
  hold?: number;
  fall: number;
  tremolo?: readonly [hz: number, depth: number];
}

const SILENCE = 0.0001;

/** The end runs into the beginning, so a loop has no seam. */
function seamless(source: Float32Array, out: Float32Array): void {
  const n = out.length;
  const blend = source.length - n;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const k = i < blend ? i / blend : 1;
    out[i] = source[i] * Math.sqrt(k) + (k < 1 ? source[n + i] * Math.sqrt(1 - k) : 0);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] /= peak;
}

function noise(color: NoiseColor, n: number, rng: Rng): Float32Array {
  const out = new Float32Array(n);
  let a = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < n; i++) {
    const white = rng.float() * 2 - 1;
    if (color === 'white') out[i] = white;
    else if (color === 'brown') out[i] = a = (a + 0.02 * white) / 1.02;
    else {
      // Three one-pole filters: close enough to 3 dB per octave.
      a = 0.99765 * a + white * 0.099046;
      b = 0.963 * b + white * 0.2965164;
      c = 0.57 * c + white * 1.0526913;
      out[i] = a + b + c + white * 0.1848;
    }
  }
  return out;
}

/** Short sounds from oscillators and noise. Every note cleans up after itself. */
export class Synth {
  private readonly noises: Record<NoiseColor, AudioBuffer>;

  constructor(
    readonly ctx: BaseAudioContext,
    readonly rng: Rng,
  ) {
    const make = (color: NoiseColor): AudioBuffer => {
      const n = Math.floor(ctx.sampleRate * AUDIO.noiseSeconds);
      const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
      seamless(noise(color, n + (ctx.sampleRate >> 2), rng), buffer.getChannelData(0));
      return buffer;
    };
    this.noises = { white: make('white'), pink: make('pink'), brown: make('brown') };
  }

  /** Endless noise, started at a random place. The caller stops it. */
  loop(color: NoiseColor, at = this.ctx.currentTime): AudioBufferSourceNode {
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.noises[color], loop: true });
    source.start(at, this.rng.float() * AUDIO.noiseSeconds);
    return source;
  }

  /** A slow wave that moves `param` up and down by `depth`. */
  sway(param: AudioParam, hz: number, depth: number, at = this.ctx.currentTime): OscillatorNode {
    const wave = new OscillatorNode(this.ctx, { frequency: hz });
    wave.connect(new GainNode(this.ctx, { gain: depth })).connect(param);
    wave.start(at);
    return wave;
  }

  /** Returns when the note has ended. */
  tone(out: AudioNode, at: number, o: Tone): number {
    const { ctx } = this;
    const end = at + (o.rise ?? 0.004) + (o.hold ?? 0) + o.fall;
    const osc = new OscillatorNode(ctx, { type: o.wave ?? 'sine', frequency: o.from });
    osc.frequency.setValueAtTime(o.from, at);
    if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.glide ?? end - at));
    if (o.vibrato) this.sway(osc.detune, o.vibrato[0], o.vibrato[1], at).stop(end);
    osc.connect(this.shape(out, at, end, o));
    osc.start(at);
    osc.stop(end);
    return end;
  }

  hiss(out: AudioNode, at: number, o: Hiss): number {
    const end = at + (o.rise ?? 0.004) + (o.hold ?? 0) + o.fall;
    const source = this.loop(o.color ?? 'white', at);
    source.connect(this.shape(out, at, end, o));
    source.stop(end);
    return end;
  }

  /** Filter and envelope; returns where the source goes in. */
  private shape(out: AudioNode, at: number, end: number, o: Tone | Hiss): AudioNode {
    const { ctx } = this;
    const envelope = new GainNode(ctx, { gain: 0 });
    const { gain } = envelope;
    const top = at + (o.rise ?? 0.004);
    gain.setValueAtTime(SILENCE, at);
    gain.linearRampToValueAtTime(o.gain, top);
    if (o.hold) gain.setValueAtTime(o.gain, top + o.hold);
    gain.exponentialRampToValueAtTime(SILENCE, end);
    if (o.tremolo) {
      const waver = new GainNode(ctx, { gain: 1 - o.tremolo[1] / 2 });
      this.sway(waver.gain, o.tremolo[0], o.tremolo[1] / 2, at).stop(end);
      envelope.connect(waver).connect(out);
    } else envelope.connect(out);
    if (!o.filter) return envelope;
    const { type, f, to, q = 0.7 } = o.filter;
    const filter = new BiquadFilterNode(ctx, { type, frequency: f, Q: q });
    if (to !== undefined) {
      filter.frequency.setValueAtTime(f, at);
      filter.frequency.exponentialRampToValueAtTime(to, end);
    }
    filter.connect(envelope);
    return filter;
  }
}
