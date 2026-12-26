import { DRAGON } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { softness } from '../civ/Combat';
import { STATE } from '../sim/Creatures';
import { DEAD } from '../sim/SpatialHash';
import { mouthX, mouthY, mouthZ, turnTo, type Dragon } from './Dragon';

const { breath } = DRAGON;
/** Seconds the flame needs from the mouth to the ground, and how many tongues of it fly in one tick. */
const FALL = 0.27;
const TONGUES = 4;

/** Fire out of the mouth of a dragon, for one tick: whatever lies in the cone burns. */
export function breathe(s: Sim, d: Dragon): void {
  const { world, rng, effects, fire } = s;
  const [mx, my, mz] = [mouthX(d), mouthY(d), mouthZ(d)];
  for (let n = 0; n < breath.places; n++) {
    const far = breath.long * Math.sqrt(rng.range(0.03, 1));
    const angle = d.dir + rng.range(-breath.wide, breath.wide);
    const [x, y] = [mx + Math.cos(angle) * far, my + Math.sin(angle) * far];
    // The flame itself, thrown so that it comes down there.
    if (n < TONGUES) effects.burst('dragonfire', mx, my, 0.5, mz, (x - mx) / FALL, (y - my) / FALL);
    const i = world.at(x, y);
    if (i < 0) continue;
    if (world.water[i] !== 0) {
      if (n === 0) effects.burst('steam', x, y, 0.8);
      s.boats.scorch(s, x, y);
      continue;
    }
    if (world.scorch[i] < 160) {
      world.scorch[i] = Math.min(255, world.scorch[i] + 60);
      world.touch(i);
    }
    if (world.building[i] !== 0) {
      const b = world.buildings[world.building[i]];
      if (b) s.buildings.damage(s, b, breath.wall, 'fire');
    }
    if (world.fire[i] === 0 && rng.float() < breath.kindles) d.blaze = fire.feed(s, i, d.blaze);
  }
  if (s.tick % breath.every === 0) sear(s, d, mx, my);
  if (s.tick % 9 === 0) effects.sound('dragonfire', mx, my, 1, rng.range(0.92, 1.08));
}

/** Everybody in the cone is hurt, and runs away burning. */
function sear(s: Sim, d: Dragon, mx: number, my: number): void {
  const { pool, hash } = s.animals;
  const { long, wide, hurt } = breath;
  const cx1 = hash.highX(mx, long);
  const cy1 = hash.highY(my, long);
  for (let cy = hash.low(my, long); cy <= cy1; cy++) {
    const row = cy * hash.cols;
    const end = hash.start[row + cx1 + 1];
    for (let k = hash.start[row + hash.low(mx, long)]; k < end; k++) {
      if (hash.kind[k] >= DEAD) continue;
      const [dx, dy] = [hash.x[k] - mx, hash.y[k] - my];
      const far = Math.hypot(dx, dy);
      // Close to the mouth the flame is as wide as the head.
      if (far > long || Math.abs(turnTo(d.dir, Math.atan2(dy, dx))) > wide + 0.5 / Math.max(0.5, far)) continue;
      const i = hash.items[k];
      if (pool.alive[i] === 0 || pool.state[i] === STATE.indoors || pool.state[i] === STATE.held || pool.state[i] === STATE.dead) continue;
      s.dragons.ignite(s, i, d);
      s.animals.hurt(s, i, hurt * softness(s, i), 'dragon');
    }
  }
}

/** Is the flame, thrown now, about to meet this point? */
export function inReach(d: Dragon, x: number, y: number): boolean {
  const [dx, dy] = [x - mouthX(d), y - mouthY(d)];
  const far = Math.hypot(dx, dy);
  return far < breath.from && far > breath.until && Math.abs(turnTo(d.dir, Math.atan2(dy, dx))) < breath.angle;
}

