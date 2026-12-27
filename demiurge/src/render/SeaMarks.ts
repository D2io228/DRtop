import { INK, NAVY_LOOK, SAILING } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { AFLOAT } from '../sea/Fleet';
import type { Army } from '../war/Army';
import { flagshipOf, LEG } from '../war/Voyage';
import { kingdomRamp } from './Palette';
import type { FrameView } from './Renderer';
import { drawSign, type Sign } from './Signs';

/** An anchor where a fleet will land. */
const ANCHOR: Sign = ['...#...', '..#.#..', '...#...', '.#####.', '...#...', '#..#..#', '##.#.##', '.#####.', '...#...'];

/** Fleets with an army on board, seen from above: a dashed line over the sea, and an anchor at its end. */
export function drawVoyages(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim): void {
  for (const army of sim.armies.list) {
    const { voyage } = army;
    if (!voyage || (voyage.leg !== LEG.sail && voyage.leg !== LEG.home)) continue;
    const b = flagshipOf(sim.boats.fleet, army);
    if (b >= 0 && sim.boats.fleet.state[b] === AFLOAT.sail) course(ctx, view, sim, army, b);
  }
}

/** The way that is still ahead, from mark to mark. */
function course(ctx: CanvasRenderingContext2D, view: FrameView, { boats: { fleet } }: Sim, army: Army, b: number): void {
  const { dash, gap, width, runs, solid, anchor } = NAVY_LOOK;
  const dot = Math.max(1, Math.round(width * view.scale));
  const [on, beat] = [dash * view.scale, (dash + gap) * view.scale];
  const color = kingdomRamp(army.color - 1).hex[4];
  const step = Math.max(dot, 1);
  const first = view.reduceMotion ? 0 : (view.time * runs * view.scale) % beat;
  const at = b * SAILING.marks * 2;
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? INK : color;
    ctx.globalAlpha = pass === 0 ? solid * 0.6 : solid;
    const s = pass === 0 ? dot * 2 : dot;
    let x = view.ox + (fleet.prevX[b] + (fleet.x[b] - fleet.prevX[b]) * view.alpha) * view.ppt;
    let y = view.oy + (fleet.prevY[b] + (fleet.y[b] - fleet.prevY[b]) * view.alpha) * view.ppt;
    // The banner stands at its beginning.
    let gone = beat - first;
    for (let k = fleet.mark[b]; k < fleet.marks[b]; k++) {
      const [tx, ty] = [view.ox + fleet.way[at + k * 2] * view.ppt, view.oy + fleet.way[at + k * 2 + 1] * view.ppt];
      const long = Math.hypot(tx - x, ty - y);
      for (let d = 0; d < long; d += step, gone += step) {
        if (gone % beat >= on) continue;
        const [px, py] = [x + ((tx - x) * d) / long, y + ((ty - y) * d) / long];
        if (px > -8 && py > -8 && px < view.width + 8 && py < view.height + 8) ctx.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s);
      }
      x = tx;
      y = ty;
    }
    if (pass === 0) continue;
    const size = Math.max(1, Math.round(anchor * view.scale));
    if (army.voyage?.leg === LEG.sail && x > -40 && y > -40 && x < view.width + 40 && y < view.height + 40) {
      ctx.globalAlpha = 1;
      drawSign(ctx, ANCHOR, Math.round(x - size * 3.5), Math.round(y - size * 4.5), size, color);
    }
  }
  ctx.globalAlpha = 1;
}
