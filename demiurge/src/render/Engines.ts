import { ENGINE, ENGINE_LOOK, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Engine } from '../war/Siege';
import { ENGINE_FRAME } from './art/engines';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';

const SWING = secondsToTicks(ENGINE_LOOK.swing);
const THROW = secondsToTicks(ENGINE_LOOK.throw);

/** Which picture shows what an engine does right now. */
function frameOf(engine: Engine, now: number): number {
  if (engine.built < 0.35) return ENGINE_FRAME.beams;
  if (engine.built < 1) return ENGINE_FRAME.frame;
  const since = now - engine.struck;
  if (engine.kind === ENGINE.ram) {
    // It is drawn back before the next blow.
    if (since < SWING * 0.4) return ENGINE_FRAME.blow;
    return engine.next - now < SWING && engine.next > now && engine.struck > 0 ? ENGINE_FRAME.back : ENGINE_FRAME.rest;
  }
  return since < THROW * 0.25 ? ENGINE_FRAME.back : since < THROW * 3 ? ENGINE_FRAME.blow : ENGINE_FRAME.rest;
}

/** All engines whose wheels stand in one row of tiles. */
export function drawEngines(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, y: number): void {
  const { atlas, workshop } = sprites();
  for (const { engines } of sim.sieges.list) {
    for (const engine of engines) {
      const ey = engine.prevY + (engine.y - engine.prevY) * view.alpha;
      if (Math.floor(ey) !== y) continue;
      const ex = engine.prevX + (engine.x - engine.prevX) * view.alpha;
      const rolls = engine.x !== engine.prevX || engine.y !== engine.prevY;
      const sway = rolls && !view.reduceMotion && Math.floor(view.time / ENGINE_LOOK.sway) % 2 === 0 ? 1 / 8 : 0;
      atlas.draw(ctx, view, sprites().shadow(2), ex - 0.7, ey + 0.05);
      atlas.draw(ctx, view, sprites().shadow(2), ex + 0.6, ey + 0.05);
      atlas.draw(ctx, view, workshop.engine(engine.kind, frameOf(engine, sim.tick + view.alpha), engine.color, engine.dx < 0 ? 1 : 0), ex, ey + 0.35 - sway);
    }
  }
}
