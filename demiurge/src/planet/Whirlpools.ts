import { PLOT, SEA, TICKS_PER_SECOND, TIDE, WATER, WHIRLPOOL as W } from '../engine/config';
import type { Rect, System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { hurtBoat } from '../sea/Harm';
import { tideAt } from './Hydrosphere';

export interface Whirlpool {
  x: number;
  y: number;
  /** Shear of the currents here, in tiles per second, and whether it turns to the right. */
  shear: number;
  turns: 1 | -1;
  radius: number;
  /** 0 = the sea is quiet, 1 = the tide runs at its hardest. */
  force: number;
  /** Boats it has taken. */
  took: number;
}

/** Fastest change of the tide. */
const RUNS = (TIDE.height * 2 * Math.PI) / TIDE.ticks;

/** Where currents meet in a narrow sea the water turns. It opens when the tide runs, and closes when it stands. */
export class Whirlpools implements System {
  readonly id = 'whirlpools';
  readonly every = W.every;
  readonly list: Whirlpool[] = [];
  private stale = true;

  init(): void {
    this.list.length = 0;
    this.stale = true;
  }

  onRegionEdited(_: Rect): void {
    this.stale = true;
  }

  tick(s: Sim): void {
    if (this.stale) this.find(s);
    const runs = Math.abs(tideAt(s.tick + 1) - tideAt(s.tick)) / RUNS;
    for (const whirl of this.list) {
      const before = whirl.force;
      const goal = runs * Math.min(1, whirl.shear / W.shear / 1.4);
      whirl.force = goal > W.opens ? (goal - W.opens) / (1 - W.opens) : 0;
      if (whirl.force === 0) continue;
      if (before === 0) s.effects.sound('surge', whirl.x, whirl.y, 0.5, 0.7);
      this.pull(s, whirl);
    }
  }

  /** The strongest places, far enough from each other. Those that were there before stay what they were. */
  private find(s: Sim): void {
    this.stale = false;
    const { world, kit: { climate: { currents } } } = s;
    const { wide, high, x, y } = currents;
    const former = this.list.slice();
    this.list.length = 0;
    const found: Whirlpool[] = [];
    for (let c = wide + 1; c < x.length - wide - 1; c++) {
      if (!currents.isOpen(c)) continue;
      const shear = (y[c + 1] - y[c - 1] - x[c + wide] + x[c - wide]) / 2;
      let shores = 0;
      for (const n of [c - 1, c + 1, c - wide, c + wide]) if (!currents.isOpen(n) && n % wide > 0 && n % wide < wide - 1 && n > wide && n < (high - 1) * wide) shores++;
      const strong = Math.abs(shear) * (1 + shores * 0.5);
      if (strong < W.shear || shores === 0) continue;
      const [px, py] = [(c % wide) * PLOT + PLOT / 2, ((c / wide) | 0) * PLOT + PLOT / 2];
      const i = world.at(px, py);
      if (world.water[i] !== WATER.ocean || SEA - world.height[i] < W.depth) continue;
      found.push({ x: px, y: py, shear: strong, turns: shear > 0 ? 1 : -1, radius: Math.min(W.radius[1], W.radius[0] + (strong / W.shear - 1) * 3), force: 0, took: 0 });
    }
    found.sort((a, b) => b.shear - a.shear);
    for (const whirl of found) {
      if (this.list.length >= W.most) break;
      if (this.list.some((o) => Math.hypot(o.x - whirl.x, o.y - whirl.y) < W.apart)) continue;
      const old = former.find((o) => Math.hypot(o.x - whirl.x, o.y - whirl.y) < PLOT);
      if (old) [whirl.force, whirl.took] = [old.force, old.took];
      this.list.push(whirl);
    }
  }

  /** The one that has hold of a place, or null. */
  at(x: number, y: number): Whirlpool | null {
    for (const whirl of this.list) if (whirl.force > 0 && Math.hypot(x - whirl.x, y - whirl.y) < whirl.radius) return whirl;
    return null;
  }

  private pull(s: Sim, whirl: Whirlpool): void {
    const { fleet } = s.boats;
    if (fleet.living === 0) return;
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 0) continue;
      const far = Math.hypot(fleet.x[b] - whirl.x, fleet.y[b] - whirl.y);
      if (far > whirl.radius * 0.6) continue;
      hurtBoat(s, b, W.breaks * whirl.force * (1 - far / (whirl.radius * 0.6)) * (W.every / TICKS_PER_SECOND), 'whirlpool');
      if (fleet.health[b] > 0) continue;
      whirl.took++;
      s.effects.burst('spray', whirl.x, whirl.y, 0, 2);
    }
  }
}

/** Speed of the sea at a place, in tiles per second: the great currents, and the whirlpools in them. */
export function streamAt(s: Sim, x: number, y: number, out: Push): void {
  const { currents } = s.kit.climate;
  out.x = out.y = 0;
  if (currents.wide === 0) return;
  out.x = currents.mean(currents.x, x, y);
  out.y = currents.mean(currents.y, x, y);
  const whirl = s.planet.whirlpools.at(x, y);
  if (!whirl) return;
  const [dx, dy] = [x - whirl.x, y - whirl.y];
  const far = Math.max(0.4, Math.hypot(dx, dy));
  const speed = W.swirls * whirl.force * Math.min(1, 1.4 - far / whirl.radius);
  out.x += ((-dy * whirl.turns - dx * W.pulls) / far) * speed;
  out.y += ((dx * whirl.turns - dy * W.pulls) / far) * speed;
}
