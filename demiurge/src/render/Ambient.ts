import { spray } from './Spray';
import { BUTTERFLIES, LEAPS, SPRAY } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { Birds } from './Birds';
import type { DayClock } from './DayClock';
import { Butterflies, Leaps } from './Flutter';
import type { Fx } from './Fx';
import type { Herds } from './Herds';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';

/** From this darkness on birds sit in the trees and butterflies are gone. */
const DUSKY = 0.35;

/** Life that is only there to be seen: birds, butterflies, leaping fish. The simulation ignores it. */
export class Ambient implements RenderLayer {
  readonly id = 'ambient';
  readonly birds: Birds;
  private readonly butterflies: Butterflies;
  private readonly leaps: Leaps;
  private sim: Sim | null = null;

  constructor(
    private readonly fx: Fx,
    private readonly terrain: Terrain,
    herds: Herds,
    rng: Rng,
    private readonly day: DayClock,
  ) {
    this.birds = new Birds(rng);
    this.butterflies = new Butterflies(rng);
    this.leaps = new Leaps(fx, herds, rng);
    fx.onScare = (x, y, radius) => this.birds.scare(x, y, radius);
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.birds.begin();
    this.butterflies.begin();
    this.leaps.begin();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    const alpha = this.terrain.nearAlpha;
    if (!sim || alpha === 0) return;
    ctx.globalAlpha = alpha;
    const late = this.day.night > DUSKY;
    this.birds.update(sim.world, view, fx.dt, late);
    if (view.zoom >= BUTTERFLIES.zoom) {
      this.butterflies.update(sim, view, fx.dt, late ? 0 : fx.decoration);
      this.butterflies.draw(ctx, view);
    }
    if (view.zoom >= LEAPS.zoom) {
      this.leaps.update(sim, view, fx.dt);
      this.leaps.draw(ctx, sim, view);
    } else this.leaps.begin();
    this.birds.draw(ctx, view);
    if (view.zoom >= SPRAY.zoom) spray(sim.world, view, fx);
    ctx.globalAlpha = 1;
  }
}
