import { NP_NEAR } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { World } from '../world/World';
import { type Lamps, levelIn } from './Lamps';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';

const CORE = ramp('ember').hex[4];
const TONGUE = ramp('ember').hex[2];
/** Steps per second of a flame, and with calm pictures. */
const PACE = 7;
const CALM = 1.5;
/** Tongues of a flame, as pixels beside its foot: x and height, step by step. */
const TONGUES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0, 1], [0, 2]], [[0, 1], [1, 2]], [[0, 1]], [[0, 1], [-1, 1]], [[0, 1], [0, 2], [1, 1]], [[0, 1], [-1, 2]],
];

/** Flames of torches and braziers near the camera: a few pixels that never stand still. */
export class LampFlames {
  constructor(private readonly lamps: Lamps) {}

  draw(ctx: CanvasRenderingContext2D, world: World, view: FrameView, alpha: number): void {
    const { codes, open, pictures } = this.lamps;
    const { buildings } = world;
    const p = view.ppt / NP_NEAR;
    const beat = Math.floor(view.time * (view.reduceMotion ? CALM : PACE));
    ctx.globalAlpha = alpha;
    for (let k = 1; k < buildings.length; k++) {
      if (codes[k] === 0 || open[k] === 0) continue;
      const b = buildings[k];
      const lights = pictures[k]?.lights;
      if (!b || !lights || b.x > view.x1 || b.x + b.w < view.x0 || b.y + b.h < view.y0 || b.y - 4 > view.y1) continue;
      for (let n = 0; n < lights.length; n++) {
        const { kind, x, y } = lights[n];
        if (kind !== 'torch' || (open[k] & (1 << n)) === 0 || levelIn(codes[k], n) === 0) continue;
        const left = b.x * NP_NEAR + x;
        const foot = (b.y + b.h) * NP_NEAR - 1 - y;
        this.pixel(ctx, view, p, left, foot, CORE);
        for (const [dx, dy] of TONGUES[hash2(left, foot, beat) % TONGUES.length]) this.pixel(ctx, view, p, left + dx, foot - dy, dy === 1 && dx === 0 ? CORE : TONGUE);
      }
    }
    ctx.globalAlpha = 1;
  }

  private pixel(ctx: CanvasRenderingContext2D, view: FrameView, p: number, x: number, y: number, color: string): void {
    const left = Math.round(view.ox + x * p);
    const top = Math.round(view.oy + y * p);
    ctx.fillStyle = color;
    ctx.fillRect(left, top, Math.max(1, Math.round(view.ox + (x + 1) * p) - left), Math.max(1, Math.round(view.oy + (y + 1) * p) - top));
  }
}
