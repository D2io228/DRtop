import { FORCE_MAPS, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import type { ForceMode } from './ForceMaps';
import type { FrameView } from './Renderer';
import { ramp } from './Palette';

const { apart: APART, long: LONG, most: MOST, width: WIDTH, pace: PACE, least: LEAST } = FORCE_MAPS.streaks;
const LIGHT = ramp('foam').hex[4];
const BUCKETS = 4;
/** Maps on which something runs. */
const RUNS = { wind: 1, waters: 1, pressure: 1, currents: 1 };

/** Short lines that run with the wind, with currents and with the waves, over the maps of the forces. */
export class Streaks {
  private clock = 0;
  private readonly push: Push = { x: 0, y: 0 };
  /** Start and end of the lines, by how bright they are now. */
  private readonly lines = Array.from({ length: BUCKETS }, () => [] as number[]);

  draw(ctx: CanvasRenderingContext2D, view: FrameView, s: Sim, mode: ForceMode, strength: number): void {
    if (!(mode in RUNS) || strength <= 0) return;
    if (!view.reduceMotion) this.clock += view.dtMs / 1000;
    const { lines, push } = this;
    const { world } = s;
    for (const list of lines) list.length = 0;
    const step = Math.max(1, Math.round((APART * view.scale) / view.ppt));
    const unit = view.ppt;
    for (let ty = Math.max(0, Math.floor(view.y0 / step) * step); ty < view.y1; ty += step) {
      for (let tx = Math.max(0, Math.floor(view.x0 / step) * step); tx < view.x1; tx += step) {
        // Not in rows and columns, and not all at once.
        const h = Math.imul(tx * 73856093 ^ ty * 19349663, 0x5bd1e995) >>> 0;
        const x = tx + ((h & 255) / 255) * step;
        const y = ty + (((h >>> 8) & 255) / 255) * step;
        const i = world.at(x, y);
        if (i < 0) continue;
        let force: number;
        if (mode === 'wind') force = s.air.at(x, y, push);
        else if (mode === 'pressure') {
          const c = s.planet.pressure.cellAt(x, y);
          push.x = s.planet.pressure.x[c];
          push.y = s.planet.pressure.y[c];
          force = Math.hypot(push.x, push.y);
        } else if (mode === 'currents') {
          const { currents } = s.kit.climate;
          push.x = currents.mean(currents.x, x, y);
          push.y = currents.mean(currents.y, x, y);
          force = Math.hypot(push.x, push.y);
        }
        else if (world.water[i] === WATER.ocean) force = s.seas.swellAt(x, y, push) / FORCE_MAPS.swell;
        else force = Math.min(1.2, s.waters.currentAt(i, push) / FORCE_MAPS.current);
        if (force < LEAST) continue;
        const speed = Math.hypot(push.x, push.y);
        const [dx, dy] = [push.x / speed, push.y / speed];
        const t = view.reduceMotion ? 0.5 : (this.clock * PACE * (0.6 + force) + (h >>> 16) / 65535) % 1;
        const long = Math.min(MOST, 6 + force * LONG) * view.scale;
        const at = (t - 0.5) * long * 1.4;
        const sx = view.ox + x * unit + dx * at;
        const sy = view.oy + y * unit + dy * at;
        const bright = Math.min(1, Math.sin(t * Math.PI) * (0.45 + force * 0.7));
        lines[Math.min(BUCKETS - 1, Math.floor(bright * BUCKETS))].push(sx - dx * long * 0.5, sy - dy * long * 0.5, sx + dx * long * 0.5, sy + dy * long * 0.5);
      }
    }
    ctx.strokeStyle = LIGHT;
    ctx.lineWidth = WIDTH * view.scale;
    for (let b = 0; b < BUCKETS; b++) {
      const list = lines[b];
      if (list.length === 0) continue;
      ctx.globalAlpha = (strength * (b + 0.7)) / BUCKETS;
      ctx.beginPath();
      for (let k = 0; k < list.length; k += 4) {
        ctx.moveTo(list[k], list[k + 1]);
        ctx.lineTo(list[k + 2], list[k + 3]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
