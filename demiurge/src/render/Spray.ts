import { SPRAY, WATER, WATERFALL } from '../engine/config';
import { fallAt } from '../planet/Falls';
import type { World } from '../world/World';
import type { Fx } from './Fx';
import type { FrameView } from './Renderer';

/** Water dust over the falls in view. */
export function spray(world: World, view: FrameView, fx: Fx): void {
  const { water, w } = world;
  for (let y = view.y0; y < view.y1; y++) {
    for (let i = y * w + view.x0, end = y * w + view.x1; i < end; i++) {
      if (water[i] !== WATER.river || fx.random() > SPRAY.rate * fx.dt) continue;
      const drop = fallAt(world, i);
      if (drop > 0) fx.burst('spray', (i % w) + 0.5, y + 0.6, 0.1, Math.min(1.6, 0.4 + drop / WATERFALL.high));
    }
  }
}
