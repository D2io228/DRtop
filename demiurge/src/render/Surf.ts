import { GREAT_WAVE, SEAS, SURF_LOOK, TIERS, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { bedPatch, CREST_BOX, CREST_DIRS, CREST_FRAMES, CREST_SIDE, CREST_SIZES, crestBox, crestDir, crestSheet } from './Crests';
import type { Fx } from './Fx';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import { iced } from './Tint';
import { nativePixel, snap } from './Water';

const { cell: CELL } = SEAS;
/** The sea darkens toward the edge of the map: no crests there. */
const EDGE = 5;
/** Whoever is fainter than this is not drawn. */
const FAINT = 0.2;
const FULL = Math.PI * 2;
const FOAM = ramp('foam').hex[4];
const COS = Array.from({ length: CREST_DIRS }, (_, d) => Math.cos((d / CREST_DIRS) * FULL));
const SIN = Array.from({ length: CREST_DIRS }, (_, d) => Math.sin((d / CREST_DIRS) * FULL));

/** The sea as the wind has made it: crests that run with the swell and turn white in a storm, and breakers on the coasts. */
export class Surf implements RenderLayer {
  readonly id = 'surf';
  private sim: Sim | null = null;
  private time = 0;
  private readonly push: Push = { x: 0, y: 0 };

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim) return;
    this.time += (view.dtMs / 1000) * (view.reduceMotion ? 0.25 : 1);
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    this.swell(ctx, view, sim);
    if (sim.seas.wildest > SEAS.laps && view.zoom >= SURF_LOOK.from) this.breakers(ctx, view, sim);
    if (sim.greatWaves.list.length > 0) this.wall(ctx, view, sim);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = smooth;
  }

  /** Crests lie on lines across the way of the waves, and these lines run on: so a whole sea moves together. */
  private swell(ctx: CanvasRenderingContext2D, view: FrameView, s: Sim): void {
    const { world, seas } = s;
    const { push, time } = this;
    const pixel = nativePixel(view);
    const { spacing, calm, sizes, length, period } = SURF_LOOK;
    const step = Math.max(1, Math.max(spacing * view.scale, pixel * SURF_LOOK.apart) / view.ppt);
    // Tiles per native pixel: far away the crests do not shrink any more.
    const unit = pixel / view.ppt;
    const far = view.zoom < TIERS.mid;
    const largest = CREST_SIZES - (far ? 3 : 1);
    for (let gy = Math.floor(view.y0 / step); gy * step < view.y1; gy++) {
      for (let gx = Math.floor(view.x0 / step); gx * step < view.x1; gx++) {
        const cx = (gx + hash01(gx, gy, 7001)) * step;
        const cy = (gy + hash01(gx, gy, 7003)) * step;
        const at = world.at(cx, cy);
        if (at < 0 || world.water[at] !== WATER.ocean) continue;
        const high = seas.swellAt(cx, cy, push);
        if (high < calm) continue;
        let size = 0;
        while (size < largest && high > sizes[size]) size++;
        const dir = crestDir(push.x, push.y);
        const [dx, dy] = [COS[dir], SIN[dir]];
        const wave = length[size] * unit;
        // In a light sea only some places show a crest.
        const group = 0.5 + 0.5 * Math.sin((cx * dx + cy * dy) / (wave * 4.3) - time * 0.11 + cy * 0.09);
        if (hash01(gx, gy, 7007) > 0.25 + high * 0.5 + group * 0.35) continue;
        // No sea is combed: its lines bend, and come in groups.
        const bend = Math.sin((cx * dy - cy * dx) / (wave * 1.9) + cy * 0.05) * 0.2 + Math.sin((cx * 0.7 + cy) / (wave * 3.1)) * 0.22;
        const f = (cx * dx + cy * dy) / wave - time / period[size] + bend;
        const frac = f - Math.floor(f);
        // Where the crest of this place is now, half a wave before or behind it.
        const x = cx + dx * wave * (0.5 - frac);
        const y = cy + dy * wave * (0.5 - frac);
        const t = 1 - frac;
        const i = world.at(x, y);
        if (i < 0 || world.water[i] !== WATER.ocean || x < EDGE || y < EDGE || x > world.w - EDGE || y > world.h - EDGE || iced(world, i)) continue;
        const alpha = Math.min(1, Math.sin(t * Math.PI) * 1.7) * Math.min(far ? 0.7 : 1, 0.35 + high * 0.75);
        this.stamp(ctx, view, pixel, x, y, dir, size, Math.min(CREST_FRAMES - 1, (t * CREST_FRAMES) | 0), Math.round(alpha * 5) / 5);
      }
    }
  }

  /** Where the sea meets the land it breaks: roller after roller comes in, turns white and runs up the beach. */
  private breakers(ctx: CanvasRenderingContext2D, view: FrameView, s: Sim): void {
    const { world, seas } = s;
    const { cells, surf } = seas;
    const { landX, landY } = cells;
    const pixel = nativePixel(view);
    const near = view.zoom >= TIERS.near;
    const mid = view.zoom >= TIERS.mid;
    const { fx, time } = this;
    const { w } = world;
    const spray = (view.dtMs / 1000) * SURF_LOOK.spray;
    ctx.fillStyle = FOAM;
    for (let cy = Math.floor(view.y0 / CELL); cy * CELL < view.y1; cy++) {
      for (let cx = Math.floor(view.x0 / CELL); cx * CELL < view.x1; cx++) {
        const c = (cy + 1) * cells.wide + cx + 1;
        const force = surf[c];
        const [dx, dy] = [landX[c], landY[c]];
        if (force < SEAS.laps || (dx === 0 && dy === 0)) continue;
        const wild = Math.min(1, (force - SEAS.laps) / (SEAS.roars - SEAS.laps));
        const dir = crestDir(dx, dy);
        const [ox, oy] = [Math.round(dx), Math.round(dy)];
        const [x1, y1] = [Math.min(world.w, (cx + 1) * CELL), Math.min(world.h, (cy + 1) * CELL)];
        for (let y = cy * CELL; y < y1; y++) {
          for (let x = cx * CELL; x < x1; x++) {
            const i = y * w + x;
            if (world.water[i] !== WATER.ocean || iced(world, i)) continue;
            const j = world.at(x + ox, y + oy);
            if (j < 0 || world.water[j] === WATER.ocean) continue;
            // Neighbors come in together, almost.
            const age = time / SURF_LOOK.every + (x * dy - y * dx) * 0.05 + hash01(x >> 1, y >> 1, 7013) * 0.35;
            const t = age - Math.floor(age);
            const alpha = Math.min(1, Math.sin(t * Math.PI) * 1.6) * (0.4 + 0.6 * wild);
            if (!mid) {
              // From far above: a white line that comes and goes.
              if (hash01(x, y, 7019 + Math.floor(age)) > 0.3 + wild * 0.6) continue;
              ctx.globalAlpha = Math.round(alpha * 4) / 4;
              ctx.fillRect(Math.round(view.ox + x * view.ppt), Math.round(view.oy + y * view.ppt), Math.ceil(pixel), Math.ceil(pixel));
              continue;
            }
            // Some of the tiles are enough: a crest is wider than a tile.
            if ((x + y) % (near ? 2 : 3) !== 0) continue;
            const size = Math.min(CREST_SIZES - 1, (near ? 1 : 0) + Math.round(wild * (near ? 3 : 2)));
            const frame = t < 0.25 ? 1 : t < 0.6 ? 2 : 3;
            const reach = -1 + t * (1.4 + wild * 0.9);
            this.stamp(ctx, view, pixel, x + 0.5 + dx * reach, y + 0.5 + dy * reach, dir, size, frame, Math.round(alpha * 5) / 5);
            if (wild > 0.55 && t > 0.4 && t < 0.5 && fx.random() < spray * wild) {
              fx.burst('splash', x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5, 0.2, 0.7 + wild * 0.6, -dx, -dy - 0.5);
              if (fx.random() < SURF_LOOK.roars) fx.onSound('breaker', x, y, 0.35 + wild * 0.5, 0.85 + fx.random() * 0.3);
            }
          }
        }
      }
    }
  }

  /** A great wave: the sea leaves its bed bare, and comes back as a wall with a white crest. */
  private wall(ctx: CanvasRenderingContext2D, view: FrameView, s: Sim): void {
    const { world, waters } = s;
    const { w } = world;
    const { tiles, count, depth } = waters.flow;
    const { push, fx } = this;
    const pixel = nativePixel(view);
    const side = CREST_SIDE * pixel;
    // From far above one crest covers many tiles.
    const apart = Math.max(1, Math.round((pixel * 7) / view.ppt));
    const { white, bare } = GREAT_WAVE;
    const spray = (view.dtMs / 1000) * SURF_LOOK.spray;
    ctx.globalAlpha = 0.85;
    if (view.zoom >= TIERS.mid) {
      for (let k = 0; k < count; k++) {
        const i = tiles[k];
        if (depth[i] >= 0 || world.water[i] !== WATER.ocean || world.level[i] + depth[i] - world.height[i] > bare) continue;
        const [x, y] = [i % w, (i / w) | 0];
        if (x < view.x0 || x >= view.x1 || y < view.y0 || y >= view.y1) continue;
        ctx.drawImage(bedPatch(), snap(view.ox + (x + 0.5) * view.ppt, pixel, view.ox) - Math.round(side / 2), snap(view.oy + (y + 0.5) * view.ppt, pixel, view.oy) - Math.round(side / 2), side, side);
      }
    }
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      const d = depth[i];
      if (d < white) continue;
      const [x, y] = [i % w, (i / w) | 0];
      if (x < view.x0 || x >= view.x1 || y < view.y0 || y >= view.y1 || hash01(x, y, 7043) * apart * apart > 1) continue;
      const speed = waters.currentAt(i, push);
      if (speed < 0.3) continue;
      const [dx, dy] = [push.x / speed, push.y / speed];
      // Only where the water is higher than before and behind it: that is the crest.
      const ahead = world.at(x + 0.5 + dx * 2, y + 0.5 + dy * 2);
      const behind = world.at(x + 0.5 - dx * 2, y + 0.5 - dy * 2);
      if (ahead < 0 || behind < 0 || depth[ahead] > d * 0.86 || depth[behind] > d * 1.08) continue;
      const size = Math.min(CREST_SIZES - 1, 2 + Math.floor(d / GREAT_WAVE.wall));
      this.stamp(ctx, view, pixel, x + hash01(x, y, 7057), y + hash01(y, x, 7057), crestDir(dx, dy), size, 2, 1);
      if (view.zoom >= SURF_LOOK.from * 2 && fx.random() < spray * 0.05) fx.burst('splash', x + 0.5, y + 0.5, 0.3, 1.2, dx, dy);
    }
  }

  private stamp(ctx: CanvasRenderingContext2D, view: FrameView, pixel: number, x: number, y: number, dir: number, size: number, frame: number, alpha: number): void {
    if (alpha <= FAINT) return;
    const sheet = crestSheet();
    const box = crestBox(dir, size, frame);
    const wide = CREST_BOX[box + 2];
    if (wide === 0) return;
    const [left, top, high] = [CREST_BOX[box], CREST_BOX[box + 1], CREST_BOX[box + 3]];
    const half = Math.round((CREST_SIDE * pixel) / 2);
    ctx.globalAlpha = alpha;
    ctx.drawImage(
      sheet, (size * CREST_FRAMES + frame) * CREST_SIDE + left, dir * CREST_SIDE + top, wide, high,
      snap(view.ox + x * view.ppt, pixel, view.ox) - half + left * pixel, snap(view.oy + y * view.ppt, pixel, view.oy) - half + top * pixel, wide * pixel, high * pixel,
    );
  }
}
