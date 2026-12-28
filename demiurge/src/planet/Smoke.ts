import { SMOG } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { REACH, type Heat } from '../sim/Heat';
import { Haze } from './Haze';

/**
 * Smoke of large fires. It goes with the wind far beyond the flames, dims the sun, and tells everybody down the wind
 * what is coming: they leave before the fire is there.
 */
export class Smoke extends Haze implements System {
  readonly id = 'smoke';
  readonly every = SMOG.every;
  private heat = new Float32Array(0);
  private told = -Infinity;

  constructor() {
    super(SMOG);
  }

  override init(s: Sim): void {
    super.init(s);
    this.heat = new Float32Array(this.thick.length);
    this.told = -Infinity;
  }

  tick(s: Sim): void {
    const { fire, world } = s;
    const burns = fire.tiles.length >= SMOG.least;
    if (!this.any && !burns) return;
    const { heat, side, cols } = this;
    heat.fill(0);
    if (burns) for (const i of fire.tiles) heat[Math.floor(Math.floor(i / world.w) / side) * cols + Math.floor((i % world.w) / side)] += world.fire[i] / 255;
    this.drive(s);
    this.warn(s);
  }

  protected source(c: number): number {
    return Math.min(SMOG.most, (this.heat[c] / (this.side * this.side)) * SMOG.gives);
  }

  /** Degrees that the smoke above a cell takes from the day. */
  chill(c: number): number {
    return this.any ? this.thick[c] * SMOG.cool : 0;
  }

  /** Whoever smells it goes where there is less of it. */
  scare(x: number, y: number, out: Heat): void {
    const here = this.at(x, y);
    if (here < SMOG.dread) return;
    const { side } = this;
    const gx = this.at(x + side, y) - this.at(x - side, y);
    const gy = this.at(x, y + side) - this.at(x, y - side);
    const slope = Math.hypot(gx, gy);
    // On the scale of flames, whose dread ends after a few tiles.
    const far = REACH * (1 - (here - SMOG.dread) * 0.6);
    if (slope < 0.02 || far >= out.fireAt) return;
    out.fireAt = far;
    out.fireX = x + (gx / slope) * 6;
    out.fireY = y + (gy / slope) * 6;
    out.dragon = 0;
  }

  /** A town that lies in the smoke of a great fire is told once. */
  private warn(s: Sim): void {
    if (s.tick - this.told < SMOG.silent) return;
    for (const city of s.cities.list) {
      if (city.members.length === 0 || this.at(city.x, city.y) < SMOG.dread) continue;
      this.told = s.tick;
      s.events.emit('smoke.over', 1, { name: city.name, city: city.id }, city.x, city.y);
      return;
    }
  }
}
