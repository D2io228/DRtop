import { FIELD, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { ageOf, type Battlefield } from '../war/Battlefield';
import { REMAINS } from './art/remains';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';

/** Weapons in the grass where a battle was fought, one less every few months, and the grave of the fallen. */
export function drawFields(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
  for (const field of sim.battles.fields) {
    const { x, y, radius } = field;
    if (x + radius < view.x0 || x - radius > view.x1 || y + radius < view.y0 || y - radius > view.y1 + 2) continue;
    drawField(ctx, sim, view, field);
  }
}

function drawField(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, field: Battlefield): void {
  const { atlas, workshop } = sprites();
  const { id, x, y, radius, people, fallen, colors } = field;
  const left = 1 - ageOf(field, sim.tick);
  const n = Math.min(FIELD.remains, Math.round(people * FIELD.lost + fallen * FIELD.perFallen));
  for (let k = 0; k < Math.ceil(n * left); k++) {
    const a = hash01(k, id, 2003) * Math.PI * 2;
    const r = Math.sqrt(hash01(k, id, 2011)) * radius;
    const rx = x + Math.cos(a) * r;
    const ry = y + Math.sin(a) * r * 0.75;
    if (!open(sim, rx, ry)) continue;
    const color = colors[hash01(k, id, 2017) < FIELD.losers ? 1 : 0];
    atlas.draw(ctx, view, workshop.remains(Math.floor(hash01(k, id, 2027) * REMAINS), color, hash01(k, id, 2029) < 0.5 ? 0 : 1), rx, ry);
  }
  if (fallen >= FIELD.grave && open(sim, x, y)) atlas.draw(ctx, view, workshop.mound(), x, y);
}

/** Nothing lies in the water, under a house or below a tree. */
function open({ world }: Sim, x: number, y: number): boolean {
  const i = world.at(x, y);
  return i >= 0 && world.water[i] === WATER.none && world.building[i] === 0 && world.treeStage[i] === 0;
}
