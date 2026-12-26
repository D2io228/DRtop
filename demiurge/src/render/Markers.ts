import { INK, isPerson, KIND_COUNT, MARKER_COLORS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { bannerOf } from '../civ/Kingdoms';
import { suffers } from '../plague/Illness';
import { rulerOf } from '../realm/Rulers';
import { STATE } from '../sim/Creatures';
import { kingdomRamp, ramp } from './Palette';
import type { FrameView } from './Renderer';

/** Who is in view, and where. */
export interface Seen {
  readonly slots: Int32Array;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly count: number;
}

const DOTS = MARKER_COLORS.map(([id, shade]) => ramp(id).hex[shade]);

/** From above: outlined 2×2 markers on the grid of the middle tier, plain dots from very far. */
export function drawMarkers(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, { slots, px, py, count }: Seen, outline: number): void {
  const { species, state } = sim.animals.pool;
  const { ppt, ox, oy } = view;
  const size = Math.max(1, Math.round(ppt / 2));
  const edge = Math.max(1, Math.round(ppt / 4));
  if (outline > 0) {
    const solid = ctx.globalAlpha;
    ctx.globalAlpha = solid * outline;
    ctx.fillStyle = INK;
    for (let k = 0; k < count; k++) {
      if (state[slots[k]] === STATE.dead) continue;
      const sx = snap(ox, px[k], ppt);
      const sy = snap(oy, py[k], ppt) - size;
      ctx.fillRect(sx - edge, sy, size + edge * 2, size);
      ctx.fillRect(sx, sy - edge, size, size + edge * 2);
    }
    ctx.globalAlpha = solid;
  }
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    const people = isPerson(kind);
    let color = -1;
    ctx.fillStyle = DOTS[kind];
    for (let k = 0; k < count; k++) {
      const i = slots[k];
      if (species[i] !== kind || state[i] === STATE.dead) continue;
      // Settled people are seen from afar by the color of their kingdom.
      const now = people ? bannerOf(sim, i) : 0;
      if (people && now !== color) {
        color = now;
        ctx.fillStyle = now === 0 ? DOTS[kind] : kingdomRamp(now - 1).hex[3];
      }
      ctx.fillRect(snap(ox, px[k], ppt), snap(oy, py[k], ppt) - size, size, size);
    }
  }
  drawCrowns(ctx, sim, view, size, edge);
  drawFates(ctx, sim, view, size);
}

/** Rulers wear a spot of gold that can be found from far away. */
function drawCrowns(ctx: CanvasRenderingContext2D, sim: Sim, { ppt, ox, oy, alpha }: FrameView, size: number, edge: number): void {
  const { x, y, prevX, prevY, state } = sim.animals.pool;
  ctx.fillStyle = ramp('gold').hex[3];
  for (const k of sim.kingdoms.list) {
    const i = rulerOf(sim, k);
    if (i < 0 || state[i] === STATE.indoors) continue;
    const sx = snap(ox, prevX[i] + (x[i] - prevX[i]) * alpha, ppt);
    const sy = snap(oy, prevY[i] + (y[i] - prevY[i]) * alpha, ppt) - size * 2;
    ctx.fillRect(sx, sy, size, Math.max(1, size - edge));
  }
}

/** The sick have a pale green spot over them, heroes are golden crosses, and a cloud hangs over everybody who is out of their mind. */
function drawFates(ctx: CanvasRenderingContext2D, sim: Sim, { ppt, ox, oy, alpha }: FrameView, size: number): void {
  const { pool } = sim.animals;
  const { x, y, prevX, prevY, state } = pool;
  ctx.fillStyle = ramp('skinSick').hex[4];
  for (const handle of sim.plagues.sick) {
    const i = pool.resolve(handle);
    if (i < 0 || state[i] === STATE.indoors || state[i] === STATE.dead || !suffers(pool, i, sim.tick)) continue;
    ctx.fillRect(snap(ox, prevX[i] + (x[i] - prevX[i]) * alpha, ppt), snap(oy, prevY[i] + (y[i] - prevY[i]) * alpha, ppt) - size * 2, size, size);
  }
  for (const [list, color] of [[sim.fates.mad, ramp('gems').hex[3]], [sim.fates.heroes, ramp('gold').hex[4]]] as const) {
    ctx.fillStyle = color;
    for (const handle of list) {
      const i = pool.resolve(handle);
      if (i < 0 || state[i] === STATE.indoors || state[i] === STATE.dead) continue;
      const sx = snap(ox, prevX[i] + (x[i] - prevX[i]) * alpha, ppt);
      const sy = snap(oy, prevY[i] + (y[i] - prevY[i]) * alpha, ppt) - size;
      ctx.fillRect(sx - size, sy - (list === sim.fates.mad ? size : 0), size * 3, size);
      if (list === sim.fates.heroes) ctx.fillRect(sx, sy - size, size, size * 3);
    }
  }
}

/** Device pixel of a position on the quarter-tile grid of the middle tier. */
const snap = (origin: number, at: number, ppt: number): number => Math.round(origin + (Math.floor(at * 4) / 4) * ppt);
