import { secondsToTicks, WIND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/** One wind for everything: fire, smoke, embers, rain, seeds, trees. Gusts are drawn by render/Gusts. */
export class Wind implements System {
  readonly id = 'wind';
  readonly every = 1;
  /** Direction it blows to (unit vector) and strength 0..1. */
  x = 1;
  y = 0;
  strength = 0.4;
  private angle = 0;
  private goalAngle = 0;
  private goalStrength = 0.4;

  init(s: Sim): void {
    this.angle = this.goalAngle = s.rng.range(-0.8, 0.8) + (s.rng.chance(0.25) ? Math.PI : 0);
    this.strength = this.goalStrength = s.rng.range(0.3, 0.6);
    this.aim();
  }

  tick(s: Sim): void {
    if (s.tick % secondsToTicks(WIND.change) === 0) {
      this.goalAngle += s.rng.range(-WIND.turn, WIND.turn);
      // Squaring makes breezes common and storms rare.
      this.goalStrength = WIND.calm + (1 - WIND.calm) * s.rng.float() ** 1.8;
    }
    this.angle += (this.goalAngle - this.angle) * WIND.approach;
    this.strength += (this.goalStrength - this.strength) * WIND.approach;
    this.aim();
  }

  private aim(): void {
    this.x = Math.cos(this.angle);
    this.y = Math.sin(this.angle);
  }
}
