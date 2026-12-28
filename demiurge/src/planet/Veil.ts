import { TICKS_PER_YEAR, VEIL, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/**
 * Dust in the upper air. A great star or a volcano throws it up; for years it takes light and warmth from everything
 * that grows. Crops, grass and people feel it through `dim` and through the climate, which is colder as long as it lasts.
 */
export class Veil implements System {
  readonly id = 'veil';
  readonly every = 10;
  /** Share of the sunlight that does not reach the ground, 0..1. */
  dim = 0;
  /** Tick at which the sky went dark, or -1. */
  private since = -1;
  private told = false;
  /** Cities that have gone hungry below it, and people it has cost. */
  private readonly hungry = new Set<number>();
  private left = 0;

  init(): void {
    this.dim = this.left = 0;
    this.since = -1;
    this.told = false;
    this.hungry.clear();
  }

  /** `size` = radius of the crater. */
  raise(s: Sim, size: number): void {
    const force = Math.min(1, (size - VEIL.from) / (VEIL.full - VEIL.from));
    if (force <= 0) return;
    let cold = 0;
    for (const { cause, degrees } of s.climes.list) if (cause === 'star') cold -= degrees;
    const degrees = Math.min(VEIL.most - cold, VEIL.degrees * (0.35 + 0.65 * force));
    if (degrees < 0.5) return;
    s.climes.push(s, 'star', -degrees, yearsToTicks(VEIL.years[0] + (VEIL.years[1] - VEIL.years[0]) * force));
    if (this.since < 0) this.since = s.tick;
  }

  tick(s: Sim): void {
    let cold = 0;
    let worst = 0;
    let star = false;
    for (const clime of s.climes.list) {
      if (clime.cause !== 'star' && clime.cause !== 'ash') continue;
      cold -= clime.degrees * s.climes.strength(clime, s.tick);
      worst -= clime.degrees;
      star ||= clime.cause === 'star';
    }
    this.dim = Math.min(VEIL.darkest, cold * VEIL.dims);
    if (this.since < 0) return;
    if (!this.told && star && this.dim >= VEIL.told) {
      this.told = true;
      this.left = s.cities.list.length;
      s.events.emit('veil.began', 3, { light: Math.round((1 - Math.min(VEIL.darkest, worst * VEIL.dims)) * 100) });
    }
    for (const c of s.cities.list) if (c.famine && c.starving >= this.since) this.hungry.add(c.id);
    if (star) return;
    if (this.told) s.events.emit('veil.over', 2, { years: Math.max(1, Math.round((s.tick - this.since) / TICKS_PER_YEAR)), cities: this.hungry.size, lost: Math.max(0, this.left - s.cities.list.length) });
    this.since = -1;
    this.told = false;
    this.hungry.clear();
  }
}
