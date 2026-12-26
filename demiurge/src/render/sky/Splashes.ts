import { DOWNPOUR, WATER } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import type { Sim } from '../../engine/Sim';
import { ramp } from '../Palette';
import type { FrameView } from '../Renderer';
import { nativePixel, snap } from '../Water';

const LIGHT = ramp('foam').hex[3];
/** Steps in which a ring grows, and in which a drop bursts. */
const STEPS = 4;

/** Where drops hit: small crowns on the ground, rings on water. Every place has its own beat, and jumps elsewhere after each drop. */
export function drawSplashes(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim, time: number, plenty: number): void {
  const { weather, world } = sim;
  const spacing = 2 ** Math.round(Math.log2(DOWNPOUR.splashEvery / view.zoom));
  const p = Math.max(1, Math.round(nativePixel(view)));
  const pixel = nativePixel(view);
  ctx.fillStyle = LIGHT;
  for (let gy = Math.floor(view.y0 / spacing); gy * spacing < view.y1; gy++) {
    for (let gx = Math.floor(view.x0 / spacing); gx * spacing < view.x1; gx++) {
      const beat = (time * 1000) / DOWNPOUR.ringMs + hash01(gx, gy, 8501) * 9;
      const round = Math.floor(beat);
      if (hash01(gx, gy, 8503 + round) > DOWNPOUR.splashShare * plenty) continue;
      const x = (gx + hash01(gx, gy, 8507 + round)) * spacing;
      const y = (gy + hash01(gx, gy, 8513 + round)) * spacing;
      const i = world.at(x, y);
      if (i < 0 || hash01(gx, gy, 8521 + round) > weather.rainAt(x, y) * 1.3 || weather.snowShare(sim, i) > 0.5) continue;
      const age = beat - round;
      const px = snap(view.ox + x * view.ppt, pixel, view.ox);
      const py = snap(view.oy + y * view.ppt, pixel, view.oy);
      if (world.water[i] !== WATER.none) ring(ctx, px, py, p, age);
      else if (age < DOWNPOUR.splashMs / DOWNPOUR.ringMs) crown(ctx, px, py, p, (age * DOWNPOUR.ringMs) / DOWNPOUR.splashMs);
    }
  }
  ctx.globalAlpha = 1;
}

/** Two short arcs that run apart. */
function ring(ctx: CanvasRenderingContext2D, x: number, y: number, p: number, age: number): void {
  const step = Math.floor(age * STEPS);
  const wide = 1 + step * 2;
  ctx.globalAlpha = 0.6 * (1 - age);
  ctx.fillRect(x - step * p, y - Math.ceil(step / 2) * p, wide * p, p);
  if (step === 0) return;
  ctx.fillRect(x - step * p, y + Math.ceil(step / 2) * p, wide * p, p);
  ctx.fillRect(x - (step + 1) * p, y - Math.floor(step / 2) * p, p, Math.max(1, step) * p);
  ctx.fillRect(x + (step + 1) * p, y - Math.floor(step / 2) * p, p, Math.max(1, step) * p);
}

/** A drop bursts: one bright pixel, then two that jump aside. */
function crown(ctx: CanvasRenderingContext2D, x: number, y: number, p: number, age: number): void {
  ctx.globalAlpha = 0.7 * (1 - age * 0.7);
  if (age < 0.35) {
    ctx.fillRect(x, y, p, p);
    return;
  }
  const out = age < 0.7 ? 1 : 2;
  ctx.fillRect(x - out * p, y - (3 - out) * p, p, p);
  ctx.fillRect(x + out * p, y - (3 - out) * p, p, p);
}
