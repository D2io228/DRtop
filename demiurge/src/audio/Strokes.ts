import { STROKE_SOUNDS, type StrokeSoundId } from '../engine/config';
import type { Ear } from './Ear';
import type { Mixer } from './Mixer';
import type { Synth } from './Synth';

/** One running loop. */
interface Loop {
  readonly id: StrokeSoundId;
  readonly gain: GainNode;
  readonly pan: StereoPannerNode;
  readonly sources: AudioScheduledSourceNode[];
}

/** Seconds to swell and to fade. */
const SWELL = 0.07;
const FADE = 0.16;

/** The sound of the brush on its material, as long as it works. */
export class Strokes {
  private loop: Loop | null = null;

  constructor(
    private readonly mixer: Mixer,
    private readonly synth: Synth,
    private readonly ear: Ear,
  ) {}

  /** Once per frame: what the brush works on, or null; `level` 0..1 is how hard. */
  update(id: StrokeSoundId | null, x: number, level: number): void {
    if (this.loop && this.loop.id !== id) this.stop(this.loop);
    if (id === null) return;
    this.loop ??= this.start(id);
    const now = this.synth.ctx.currentTime;
    this.loop.gain.gain.setTargetAtTime(STROKE_SOUNDS[id].gain * level, now, SWELL);
    this.loop.pan.pan.setTargetAtTime(this.ear.panOf(x), now, SWELL);
  }

  private start(id: StrokeSoundId): Loop {
    const { synth } = this;
    const { ctx, rng } = synth;
    const { noise, type, f, q, hz, depth } = STROKE_SOUNDS[id];
    const source = synth.loop(noise);
    const filter = new BiquadFilterNode(ctx, { type, frequency: f * rng.range(0.92, 1.08), Q: q });
    const waver = new GainNode(ctx, { gain: 1 - depth / 2 });
    const gain = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx);
    source.connect(filter).connect(waver).connect(gain).connect(pan).connect(this.mixer.effects.dry);
    // Two waves that never meet, so the ear finds no beat.
    const sources = [
      source,
      synth.sway(waver.gain, hz, depth / 3),
      synth.sway(waver.gain, hz * 1.73, depth / 4),
      synth.sway(filter.frequency, hz * 0.31, f * 0.22),
    ];
    return { id, gain, pan, sources };
  }

  private stop({ gain, sources }: Loop): void {
    const now = this.synth.ctx.currentTime;
    gain.gain.setTargetAtTime(0, now, FADE / 3);
    for (const source of sources) source.stop(now + FADE * 2);
    this.loop = null;
  }
}
