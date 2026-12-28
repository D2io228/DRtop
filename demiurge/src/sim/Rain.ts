import { CLOUD, RAIN, RUNOFF, SOIL } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/**
 * The rain cloud. It gathers and drifts on real time, at the pace of the hand that holds it; the
 * rain itself falls in ticks: it wets the ground, puts out fire, and so makes grass grow faster.
 */
export class Rain implements System {
  readonly id = 'rain';
  readonly every = 1;
  /** The cloud: center and radius in tiles; `falling` 0..1 is how hard it rains. */
  x = 0;
  y = 0;
  radius = 0;
  falling = 0;
  /** 0..1: how much of the cloud has gathered. */
  cover = 0;
  /** Tick in which it rained last. */
  lastFall = -1e6;
  private wishX = 0;
  private wishY = 0;
  private held = false;
  private heldMs = 0;

  init(): void {
    this.falling = this.cover = 0;
    this.lastFall = -1e6;
    this.held = false;
  }

  /** The hand is here and wants rain. */
  hold(x: number, y: number, radius: number): void {
    if (!this.held) this.heldMs = 0;
    if (this.cover === 0) {
      this.x = x;
      this.y = y;
      this.radius = radius;
    }
    this.held = true;
    this.wishX = x;
    this.wishY = y;
    this.radius += (radius - this.radius) * 0.2;
  }

  release(): void {
    this.held = false;
  }

  /** Once per frame, also while time stands still. */
  drift(dtMs: number): void {
    if (this.cover === 0 && !this.held) return;
    if (this.held) {
      this.heldMs += dtMs;
      const k = 1 - Math.exp(-dtMs / CLOUD.lagMs);
      this.x += (this.wishX - this.x) * k;
      this.y += (this.wishY - this.y) * k;
      this.cover = Math.min(1, this.cover + dtMs / CLOUD.gatherMs);
    } else this.cover = Math.max(0, this.cover - dtMs / CLOUD.fadeMs);
    const wanted = this.held && this.heldMs > CLOUD.rainAfterMs ? 1 : 0;
    this.falling = wanted > this.falling ? Math.min(1, this.falling + dtMs / 250) : Math.max(wanted, this.falling - dtMs / 350);
  }

  tick(s: Sim): void {
    if (this.falling <= 0) return;
    this.lastFall = s.tick;
    const { world, fire, rng, effects, soil, seasons } = s;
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
        // It pours as from buckets: what the ground cannot take runs off right here.
        const over = world.isDeep(i) ? 0 : soil.drink(world, i, SOIL.cloud * this.falling, seasons.airAt(world, i), 1);
        if (over > 0) s.waters.pour(s, i, over * RUNOFF.unit);
        if (world.fire[i] === 0 || rng.float() > RAIN.douse * this.falling) continue;
        fire.extinguish(s, i);
        effects.burst('steam', x + 0.5, y + 0.5);
        effects.sound('hiss', x + 0.5, y + 0.5, 0.6);
      }
    }
  }
}
