import { STAND } from '../world/Building';
import { BUILDINGS, GLARE, SHOCK, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import type { Blaze } from '../sim/Fire';
import type { World } from '../world/World';
import type { Push } from './Push';
import { bringDown, holdOf, loadOf, stands } from './Windthrow';

interface Shock {
  readonly x: number;
  readonly y: number;
  /** Where it starts, how far it goes, and where it is now. */
  readonly from: number;
  readonly reach: number;
  at: number;
  trees: number;
  houses: number;
  killed: number;
}

/** A wall of air that runs out from where a star came down. It weakens with the way, and is over in a few seconds. */
export class Shocks implements System {
  readonly id = 'shocks';
  readonly every = 1;
  readonly list: Shock[] = [];
  private readonly wind: Push = { x: 0, y: 0 };

  init(): void {
    this.list.length = 0;
  }

  /** `from` = radius within which everything is gone already. */
  start(s: Sim, x: number, y: number, from: number, reach: number): void {
    this.list.push({ x, y, from, reach, at: from, trees: 0, houses: 0, killed: 0 });
    s.effects.sway(x, y, reach);
  }

  /** Its force at a distance, 1 where it starts. */
  force({ from }: Shock, d: number): number {
    return (from / Math.max(from, d)) ** SHOCK.fades;
  }

  tick(s: Sim): void {
    for (let k = this.list.length - 1; k >= 0; k--) {
      const shock = this.list[k];
      const next = Math.min(shock.reach, shock.at + SHOCK.pace / TICKS_PER_SECOND);
      const force = this.force(shock, next);
      this.trees(s, shock, next, force);
      this.houses(s, shock, next, force);
      this.bodies(s, shock, next, force);
      // Dust leaps up where it passes.
      for (let n = 0; n < SHOCK.puffs; n++) {
        const a = (n / SHOCK.puffs + next * 0.618) * Math.PI * 2;
        s.effects.burst('dust', shock.x + Math.cos(a) * next, shock.y + Math.sin(a) * next, 0.5 + force, 0.2, Math.cos(a) * 4, Math.sin(a) * 4);
      }
      shock.at = next;
      if (next < shock.reach && force >= SHOCK.least) continue;
      this.list.splice(k, 1);
      s.events.emit('shock.over', 1, { trees: shock.trees, houses: shock.houses, killed: shock.killed }, shock.x, shock.y);
    }
  }

  private trees(s: Sim, shock: Shock, next: number, force: number): void {
    const { world, seasons } = s;
    const { x, y, at } = shock;
    const { wind } = this;
    const cold = seasons.swing < -4;
    for (let ty = Math.max(0, Math.floor(y - next)); ty <= Math.min(world.h - 1, y + next); ty++) {
      const dy = ty + 0.5 - y;
      const outer = Math.sqrt(Math.max(0, next * next - dy * dy));
      const inner = Math.sqrt(Math.max(0, at * at - dy * dy));
      for (let tx = Math.max(0, Math.floor(x - outer)); tx <= Math.min(world.w - 1, x + outer); tx++) {
        const dx = tx + 0.5 - x;
        if (Math.abs(dx) < inner) {
          // On to the far side of the ring.
          if (dx < 0) tx = Math.max(tx, Math.floor(x + inner - 0.5));
          continue;
        }
        const i = ty * world.w + tx;
        if (world.treeStage[i] === 0 || !stands(world, i) || loadOf(world, i, force * SHOCK.gust, 1, cold) <= holdOf(world, i)) continue;
        const d = Math.max(0.5, Math.hypot(dx, dy));
        wind.x = dx / d;
        wind.y = dy / d;
        bringDown(s, i, wind, 1);
        shock.trees++;
      }
    }
  }

  private houses(s: Sim, shock: Shock, next: number, force: number): void {
    for (const b of s.world.buildings) {
      if (!b || b.stand === STAND.ruin) continue;
      const d = Math.hypot(b.x + b.w / 2 - shock.x, b.y + b.h / 2 - shock.y);
      if (d < shock.at || d >= next) continue;
      s.buildings.damage(s, b, force * SHOCK.harm * BUILDINGS[b.type].health, 'blast');
      if (b.health <= 0) shock.houses++;
    }
  }

  private bodies(s: Sim, shock: Shock, next: number, force: number): void {
    const { animals, bodies } = s;
    const { pool } = animals;
    if (force < SHOCK.least * 2) return;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.held || pool.state[i] === STATE.buried) continue;
      const dx = pool.x[i] - shock.x;
      const dy = pool.y[i] - shock.y;
      const d = Math.hypot(dx, dy);
      if (d < shock.at || d >= next) continue;
      const alive = pool.state[i] !== STATE.dead;
      animals.hurt(s, i, SHOCK.hurts * force, 'meteor');
      if (alive && pool.state[i] === STATE.dead) shock.killed++;
      if (pool.alive[i] !== 0) bodies.launch(s, i, (dx / d) * SHOCK.throws * force, (dy / d) * SHOCK.throws * force, SHOCK.throws * 0.5 * force);
    }
  }
}

/** The light of a great star sets on fire what is dry and lies open to it, long before the wall of air is there. */
export function glare(s: Sim, x: number, y: number, radius: number): number {
  const { world, fire, rng } = s;
  const reach = radius * GLARE.reach;
  const top = world.height[Math.max(0, world.at(x, y))];
  const blazes: Array<Blaze | undefined> = [];
  let lit = 0;
  for (let n = 0; n < GLARE.most * 6 && lit < GLARE.most; n++) {
    // Evenly over the disc, so that the light thins out with the square of the way.
    const a = rng.float() * Math.PI * 2;
    const d = radius * 1.3 + (reach - radius * 1.3) * Math.sqrt(rng.float());
    const i = world.at(x + Math.cos(a) * d, y + Math.sin(a) * d);
    if (i < 0) continue;
    const burns = fire.flammability(world, i);
    if (burns <= 0 || rng.float() > ((GLARE.chance * radius * radius * 3) / (d * d)) * burns * (1 - world.wet[i] / 255) || shaded(world, x, y, top, i, d)) continue;
    const { [Math.floor((a / (Math.PI * 2)) * GLARE.fires)]: blaze } = blazes;
    if (fire.ignite(s, i, blaze ?? (blazes[Math.floor((a / (Math.PI * 2)) * GLARE.fires)] = fire.open()))) lit++;
  }
  return lit;
}

/** Does a hill stand between the star and a tile? */
function shaded(world: World, x: number, y: number, top: number, i: number, d: number): boolean {
  const [tx, ty] = [(i % world.w) + 0.5, Math.floor(i / world.w) + 0.5];
  for (let k = 1; k <= 3; k++) {
    const t = k / 4;
    const j = world.at(x + (tx - x) * t, y + (ty - y) * t);
    if (j >= 0 && world.height[j] > top + (world.height[i] - top) * t + GLARE.shade + 0.1 / Math.max(1, d)) return true;
  }
  return false;
}
