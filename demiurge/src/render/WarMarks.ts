import { FIELD, WAR_MARKS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ageOf } from '../war/Battlefield';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import { ring } from './Rings';
import { drawVoyages } from './SeaMarks';
import { drawSign, SWORDS } from './Signs';

/** From above: crossed swords over every battle, the way of every fleet, a ring around every siege, and pale swords where battles were. */
export class WarMarks implements RenderLayer {
  readonly id = 'warMarks';
  private sim: Sim | null = null;

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || view.zoom >= WAR_MARKS.zoom) return;
    const pale = ramp('bone').hex[2];
    for (const field of sim.battles.fields) {
      const age = ageOf(field, sim.tick) / WAR_MARKS.old;
      if (age >= 1) continue;
      ctx.globalAlpha = WAR_MARKS.pale[0] + (WAR_MARKS.pale[1] - WAR_MARKS.pale[0]) * age;
      swords(ctx, view, field.x, field.y, 0, WAR_MARKS.small, pale);
    }
    ctx.globalAlpha = 1;
    for (const siege of sim.sieges.list) {
      const c = siege.begun > 0 ? sim.cities.get(siege.city) : null;
      if (c) ring(ctx, view, c.x, c.y, Math.max(FIELD.widest, WAR_MARKS.ring / view.zoom), 'danger');
    }
    // They beat like a heart as long as people fight.
    const beat = view.reduceMotion ? 1 : 1 + 0.2 * Math.max(0, Math.sin(view.time * 5)) ** 2;
    drawVoyages(ctx, view, sim);
    for (const { x, y } of sim.battles.list) swords(ctx, view, x, y, WAR_MARKS.above, WAR_MARKS.large * beat, ramp('danger').hex[3]);
    for (const { x, y } of sim.navy.fights.list) swords(ctx, view, x, y, WAR_MARKS.above, WAR_MARKS.large * beat, ramp('danger').hex[3]);
  }
}

function swords(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, above: number, size: number, color: string): void {
  const dot = Math.max(1, Math.round(size * view.scale));
  const px = Math.round(view.ox + x * view.ppt);
  const py = Math.round(view.oy + y * view.ppt - above * view.scale);
  if (px < -40 || py < -40 || px > view.width + 40 || py > view.height + 40) return;
  drawSign(ctx, SWORDS, px - Math.round(dot * 3.5), py - Math.round(dot * 3.5), dot, color);
}
