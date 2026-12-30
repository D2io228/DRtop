import { FLYING, NP_NEAR, secondsToTicks, SHOT } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';

const FADES = secondsToTicks(FLYING.fades);
/** Dots of an arrow from its tip to its feathers, as [ramp, step]. */
const SHAFT = [['steel', 4], ['timber', 3], ['timber', 4], ['timber', 3], ['wool', 4]] as const;
/** Rows of a stone, as steps of its ramp; 0 = nothing there. */
const STONE = [[0, 4, 4, 0], [4, 4, 3, 2], [3, 3, 2, 1], [0, 2, 1, 0]] as const;
const SHADOW = 'rgba(10, 8, 24, 0.32)';
/** A ball of lead or iron, and dots of the shadow, by SHOT. */
const LEAD = ramp('iron').hex[1];
const WIDTH = [3, 5, 2, 4] as const;

function drawStone(ctx: CanvasRenderingContext2D, x: number, y: number, dot: number): void {
  const { hex } = ramp('rock');
  for (let row = 0; row < STONE.length; row++) {
    for (let col = 0; col < STONE.length; col++) {
      if (STONE[row][col] === 0) continue;
      ctx.fillStyle = hex[STONE[row][col]];
      ctx.fillRect(x + col * dot, y + row * dot, dot, dot);
    }
  }
}

const inView = (view: FrameView, x: number, y: number): boolean => x > view.x0 - 2 && x < view.x1 + 2 && y > view.y0 - 2 && y < view.y1 + 8;
const dotOf = (view: FrameView): number => Math.max(1, Math.round(view.ppt / NP_NEAR));

/** Below everybody: shadows of what flies, and spent arrows that stick in the ground. */
export class ArrowsInGround implements RenderLayer {
  readonly id = 'arrowsInGround';
  private sim: Sim | null = null;

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || view.zoom < FLYING.zoom || sim.projectiles.count === 0) return;
    const { projectiles: p } = sim;
    const { kind, x, y, prevX, prevY, vx, left } = p;
    const dot = dotOf(view);
    ctx.fillStyle = SHADOW;
    for (let n = 0; n < p.count; n++) {
      if (left[n] <= 0 || !inView(view, x[n], y[n])) continue;
      const sx = view.ox + Math.round((prevX[n] + (x[n] - prevX[n]) * view.alpha) * view.ppt);
      const sy = view.oy + Math.round((prevY[n] + (y[n] - prevY[n]) * view.alpha) * view.ppt);
      const wide = WIDTH[kind[n]];
      ctx.fillRect(sx - (wide >> 1) * dot, sy, dot * wide, dot * (wide >> 1));
    }
    for (let n = 0; n < p.count; n++) {
      if (left[n] > 0 || !inView(view, x[n], y[n])) continue;
      const sx = view.ox + Math.round(x[n] * view.ppt);
      const sy = view.oy + Math.round(y[n] * view.ppt);
      const lean = vx[n] > 0 ? -1 : 1;
      ctx.globalAlpha = Math.min(1, -left[n] / FADES);
      for (let k = 1; k < 4; k++) {
        ctx.fillStyle = ramp(SHAFT[k + 1][0]).hex[SHAFT[k + 1][1]];
        ctx.fillRect(sx + lean * (k - 1) * dot, sy - k * dot, dot, dot);
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Above everybody: arrows on their arc, pointing where they fly. */
export class ArrowsInFlight implements RenderLayer {
  readonly id = 'arrowsInFlight';
  private sim: Sim | null = null;

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || view.zoom < FLYING.zoom || sim.projectiles.count === 0) return;
    const { projectiles: p } = sim;
    const { kind, x, y, z, prevX, prevY, prevZ, vx, vy, vz, left } = p;
    const dot = dotOf(view);
    for (let n = 0; n < p.count; n++) {
      if (left[n] <= 0 || !inView(view, x[n], y[n])) continue;
      const sx = view.ox + (prevX[n] + (x[n] - prevX[n]) * view.alpha) * view.ppt;
      const sy = view.oy + (prevY[n] + (y[n] - prevY[n]) * view.alpha - (prevZ[n] + (z[n] - prevZ[n]) * view.alpha)) * view.ppt;
      if (kind[n] === SHOT.stone) {
        drawStone(ctx, Math.round(sx) - dot * 2, Math.round(sy) - dot * 2, dot);
        continue;
      }
      if (kind[n] === SHOT.ball || kind[n] === SHOT.iron) {
        const size = dot * (kind[n] === SHOT.iron ? 3 : 1);
        ctx.fillStyle = LEAD;
        ctx.fillRect(Math.round(sx) - (size >> 1), Math.round(sy) - (size >> 1), size, size);
        continue;
      }
      // On the screen, height is a way up.
      const dx = vx[n];
      const dy = vy[n] - vz[n];
      const speed = Math.max(0.01, Math.sqrt(dx * dx + dy * dy));
      for (let k = SHAFT.length - 1; k >= 0; k--) {
        ctx.fillStyle = ramp(SHAFT[k][0]).hex[SHAFT[k][1]];
        ctx.fillRect(Math.round(sx - (dx / speed) * k * dot), Math.round(sy - (dy / speed) * k * dot), dot, dot);
      }
    }
  }
}
