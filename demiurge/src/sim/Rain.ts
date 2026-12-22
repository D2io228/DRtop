import { RAIN } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/** Falling rain: wets the ground, puts out fire, and through moisture makes grass grow faster. */
export class Rain implements System {
  readonly id = 'rain';
  readonly every = 1;
  /** The cloud: center and radius in tiles; `falling` 0..1 is how hard it rains. */
  x = 0;
  y = 0;
  radius = 0;
  falling = 0;

  init(): void {
    this.falling = 0;
  }

  tick(s: Sim): void {
    if (this.falling <= 0) return;
    const { world, fire, rng, effects } = s;
    const r = this.radius;
    const x0 = Math.max(0, Math.floor(this.x - r));
    const x1 = Math.min(world.w - 1, Math.ceil(this.x + r));
    const y1 = Math.min(world.h - 1, Math.ceil(this.y + r));
    for (let y = Math.max(0, Math.floor(this.y - r)); y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - this.x;
        const dy = y + 0.5 - this.y;
        if (dx * dx + dy * dy > r * r) continue;
        const i = y * world.w + x;
        world.wet[i] = Math.min(255, world.wet[i] + RAIN.wetting * this.falling);
        if (world.fire[i] === 0 || rng.float() > RAIN.douse * this.falling) continue;
        fire.extinguish(s, i);
        effects.burst('steam', x + 0.5, y + 0.5);
        effects.sound('hiss', x + 0.5, y + 0.5, 0.6);
      }
    }
  }
}
