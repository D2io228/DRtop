import { MUSIC } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Ear } from './Ear';
import type { Mixer } from './Mixer';
import type { Synth } from './Synth';
import { drum } from './townVoices';

/** Quieter than this nobody beats a drum. */
const SILENT = 0.03;

/** How near the fighting is, 0..1: a battle on screen is all of it, one far away only a rumble. */
export function strifeOf({ battles, sieges, cities }: Sim, ear: Ear): number {
  let most = 0;
  const hear = (x: number, y: number, loud: number): void => {
    const seen = Math.abs(x - ear.x) < ear.halfW && Math.abs(y - ear.y) < ear.halfH;
    most = Math.max(most, seen ? loud : loud * MUSIC.afar);
  };
  for (const { x, y } of battles.list) hear(x, y, 1);
  for (const { city, begun } of sieges.list) {
    const c = begun > 0 ? cities.get(city) : null;
    if (c) hear(c.x, c.y, MUSIC.siege);
  }
  return most;
}

/** Drums under the music as long as people fight. They are planned one bar at a time. */
export class WarDrums {
  private readonly out: GainNode;
  /** Context time at which the next bar begins, or -1 while there is peace. */
  private next = -1;
  private bar = 0;
  private level = 0;

  constructor(
    mixer: Mixer,
    private readonly synth: Synth,
  ) {
    this.out = new GainNode(synth.ctx, { gain: 0 });
    this.out.connect(mixer.music.dry);
    this.out.connect(new GainNode(synth.ctx, { gain: 0.35 })).connect(mixer.music.wet);
  }

  update(strife: number, dtMs: number): void {
    const { ctx } = this.synth;
    const now = ctx.currentTime;
    const seconds = strife > this.level ? MUSIC.rise : MUSIC.calm;
    this.level += (strife - this.level) * Math.min(1, (dtMs / 1000 / seconds) * 2.5);
    if (this.level < SILENT) {
      this.next = -1;
      return;
    }
    this.out.gain.setTargetAtTime(this.level * MUSIC.drums, now, 0.2);
    if (this.next < now - 1) this.next = now + 0.2;
    if (now < this.next - MUSIC.ahead) return;
    const { rng } = this.synth;
    const strokes = MUSIC.bars[this.bar++ % MUSIC.bars.length];
    for (const [k, loud] of strokes.entries()) {
      if (loud > 0) drum(this.synth, this.out, this.next + k * MUSIC.stroke + rng.range(0, 0.012), (loud === 1 ? 52 : 70) * rng.range(0.97, 1.03), loud * rng.range(0.85, 1));
    }
    this.next += strokes.length * MUSIC.stroke;
  }
}
