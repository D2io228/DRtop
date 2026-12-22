import type { BurstId, RampId } from '../engine/config';
import type { PowerCtx, PreviewCtx, StrokeSample } from './types';

/** Any brush of the full range. */
export const ANY_BRUSH = { min: 1, max: 20, shapes: ['circle', 'square'] } as const;
export const STRONG_BRUSH = { ...ANY_BRUSH, strength: true } as const;

/** Calls `work` for every tile under the brush. */
export function eachTile({ brush }: PowerCtx, work: (i: number, weight: number) => void): void {
  const { tiles, weight, count } = brush;
  for (let k = 0; k < count; k++) work(tiles[k], weight[k]);
}

/** Does the brush cover a tile that fits? */
export function anyTile({ brush }: PowerCtx, fits: (i: number) => boolean): boolean {
  const { tiles, count } = brush;
  for (let k = 0; k < count; k++) if (fits(tiles[k])) return true;
  return false;
}

/** An outlined and tinted area. */
export function area({ out }: PreviewCtx, tint: RampId, affects: Preview['affects'] = null): void {
  out.shape = 'area';
  out.tint = tint;
  out.affects = affects;
}
type Preview = PreviewCtx['out'];

/** Throws up some of what the brush works with, at a few places under it. */
export function kick(ctx: PowerCtx, sample: StrokeSample, burst: BurstId, amount = 1): void {
  const { s, brush } = ctx;
  if (brush.count === 0) return;
  // Held still, the brush throws up a little now and then.
  const wanted = (0.6 + brush.size / 5) * (sample.moved || sample.first ? 1 : sample.dt * 5);
  for (let n = wanted; n > 0; n--) {
    if (n < 1 && s.rng.float() > n) return;
    const i = brush.tiles[s.rng.int(0, brush.count - 1)];
    s.effects.burst(burst, (i % s.world.w) + 0.5, ((i / s.world.w) | 0) + 0.5, amount);
  }
}

/** Share of the way to a goal covered in dt at a rate per second. */
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
