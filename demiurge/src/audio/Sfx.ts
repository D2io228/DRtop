import { AUDIO, SOUND_RULES, UI_RULES, UI_SOUNDS, type SoundRule, type UiSoundId } from '../engine/config';
import { SOUNDS, type SoundId } from '../engine/Effects';
import type { Ear } from './Ear';
import type { Bus, Mixer } from './Mixer';
import type { Synth } from './Synth';
import { UI_VOICES, VOICES } from './voices';

/** When the voices of one kind end, and when the last one began. */
interface Slots {
  readonly ends: Float64Array;
  last: number;
}

/** Quieter than this is not worth a voice. */
const INAUDIBLE = 0.012;

function slots<Id extends string>(ids: readonly Id[], rules: Record<Id, SoundRule>): Record<Id, Slots> {
  return Object.fromEntries(ids.map((id) => [id, { ends: new Float64Array(rules[id].voices), last: -1 }])) as Record<Id, Slots>;
}

/** Plays single sounds: place, variation, and the limits that keep many of them bearable. */
export class Sfx {
  private readonly world = slots(SOUNDS, SOUND_RULES);
  private readonly ui = slots(UI_SOUNDS, UI_RULES);
  /** Ends of all voices of the world. */
  private readonly all = new Float64Array(AUDIO.voices);

  constructor(
    private readonly mixer: Mixer,
    private readonly synth: Synth,
    private readonly ear: Ear,
  ) {}

  /** Voices that can be heard now. */
  get playing(): number {
    const now = this.synth.ctx.currentTime;
    return this.all.reduce((n, end) => n + (end > now ? 1 : 0), 0);
  }

  play(id: SoundId, x: number, y: number, gain: number, pitch: number): void {
    const rule = SOUND_RULES[id];
    const { ear, synth } = this;
    const loud = gain * ear.gainOf(x, y, rule);
    if (loud < INAUDIBLE) return;
    const now = synth.ctx.currentTime;
    const at = now + (rule.speed ? ear.distanceTo(x, y) / rule.speed : 0);
    const any = this.free(this.all, now);
    const slot = any < 0 ? -1 : this.claim(this.world[id], rule, now);
    if (slot < 0) return;
    const out = this.channel(this.mixer.effects, rule, loud, ear.panOf(x));
    this.all[any] = this.world[id].ends[slot] = VOICES[id](synth, out, at, pitch * this.vary());
  }

  playUi(id: UiSoundId, pitch: number): void {
    const rule = UI_RULES[id];
    const now = this.synth.ctx.currentTime;
    const slot = this.claim(this.ui[id], rule, now);
    if (slot < 0) return;
    const out = this.channel(this.mixer.ui, rule, 1, 0);
    this.ui[id].ends[slot] = UI_VOICES[id](this.synth, out, now, pitch * this.vary(0.3));
  }

  /** A free voice of this kind if it has rested long enough, or -1. */
  private claim(kind: Slots, rule: SoundRule, now: number): number {
    if (kind.last >= 0 && (now - kind.last) * 1000 < rule.restMs) return -1;
    const slot = this.free(kind.ends, now);
    if (slot >= 0) kind.last = now;
    return slot;
  }

  private free(ends: Float64Array, now: number): number {
    for (let k = 0; k < ends.length; k++) if (ends[k] <= now) return k;
    return -1;
  }

  /** No two sounds are quite the same. */
  private vary(share = 1): number {
    return 1 + this.synth.rng.range(-1, 1) * AUDIO.pitchJitter * share;
  }

  private channel(bus: Bus, rule: SoundRule, loud: number, pan: number): GainNode {
    const { ctx, rng } = this.synth;
    const jitter = 10 ** ((rng.range(-1, 1) * AUDIO.gainJitterDb) / 20);
    const out = new GainNode(ctx, { gain: rule.gain * loud * jitter });
    const placed = pan === 0 ? out : out.connect(new StereoPannerNode(ctx, { pan }));
    placed.connect(bus.dry);
    if (rule.room > 0) placed.connect(new GainNode(ctx, { gain: rule.room })).connect(bus.wet);
    return out;
  }
}
