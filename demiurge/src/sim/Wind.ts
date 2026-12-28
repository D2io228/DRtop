import { secondsToTicks, SENT, WIND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/** The wind of the whole world. What becomes of it at a place, `physics/Air` knows. */
export class Wind implements System {
  readonly id = 'wind';
  readonly every = 1;
  /** Direction it blows to (unit vector) and strength 0..1. */
  x = 1;
  y = 0;
  strength = 0.4;
  /** Tick until which the wind of a god blows. */
  sentUntil = 0;
  private angle = 0;
  private goalAngle = 0;
  private goalStrength = 0.4;
  private approach: number = WIND.approach;

  init(s: Sim): void {
    this.angle = this.goalAngle = s.rng.range(-0.8, 0.8) + (s.rng.chance(0.25) ? Math.PI : 0);
    this.strength = this.goalStrength = s.rng.range(0.3, 0.6);
    this.sentUntil = 0;
    this.approach = WIND.approach;
    this.aim();
  }

  tick(s: Sim): void {
    if (s.tick % secondsToTicks(WIND.change) === 0) {
      const turn = s.rng.range(-WIND.turn, WIND.turn);
      // Squaring makes breezes common and storms rare.
      const strength = WIND.calm + (1 - WIND.calm) * s.rng.float() ** 1.8;
      if (s.tick >= this.sentUntil) {
        this.goalAngle += turn;
        this.goalStrength = strength;
        this.approach = WIND.approach;
      }
    }
    this.angle += (this.goalAngle - this.angle) * this.approach;
    this.strength += (this.goalStrength - this.strength) * this.approach;
    this.aim();
  }

  /** A god sends the wind toward a direction, this strong (0..1). It holds for about a year, then the one of the world takes over again. */
  send(s: Sim, dx: number, dy: number, strength: number): void {
    const turn = Math.atan2(dy, dx) - this.angle;
    this.goalAngle = this.angle + Math.atan2(Math.sin(turn), Math.cos(turn));
    this.goalStrength = Math.max(SENT.least, Math.min(1, strength));
    this.sentUntil = s.tick + SENT.hold;
    this.approach = SENT.approach;
  }

  private aim(): void {
    this.x = Math.cos(this.angle);
    this.y = Math.sin(this.angle);
  }
}
