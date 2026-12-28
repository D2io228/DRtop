import { DRAGON, LIGHTNING, SNOWPACK, SPARK } from '../engine/config';
import { wound } from '../dragon/Wounds';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { isTall } from './Trees';

export function spotOf(world: World, i: number): [x: number, y: number] {
  return [(i % world.w) + 0.5, ((i / world.w) | 0) + 0.5];
}

/** A bolt hits the ground (or the tree that stands there): light, sound, fire, a scorch mark. `force` = how bright and loud it is. */
export function strike(s: Sim, x: number, y: number, force = 1): void {
  const { world, fire, effects } = s;
  const i = world.at(x, y);
  if (i < 0) return;
  effects.bolt(x, y, isTall(world, i) ? 1.6 : 0, force);
  effects.flash(0.6 * force, x, y);
  effects.sound('thunder', x, y, force);
  effects.burst('sparks', x, y);
  effects.scatterBirds(x, y, 9);
  if (!world.isDeep(i)) {
    world.scorch[i] = Math.max(world.scorch[i], LIGHTNING.scorch);
    world.touch(i);
    fire.ignite(s, i);
  } else {
    effects.burst('splash', x, y);
  }
  s.slopes.shock(s, x, y, SNOWPACK.heard, SNOWPACK.clap * force, SPARK.thunder);
  s.boats.bolt(s, x, y);
  shock(s, x, y);
  const d = s.dragons.near(x, y, DRAGON.near, true);
  if (d) wound(s, d, DRAGON.bolt, -1);
}

/** Kills or badly hurts whoever stood there. */
function shock(s: Sim, x: number, y: number): void {
  const { animals, bodies, world } = s;
  const { pool } = animals;
  const { radius, hurt, toss } = LIGHTNING;
  for (let i = 0; i < pool.count; i++) {
    if (pool.alive[i] === 0) continue;
    const dx = pool.x[i] - x;
    const dy = pool.y[i] - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > radius) continue;
    animals.hurt(s, i, hurt[0] + (hurt[1] - hurt[0]) * (d / radius), 'lightning');
    if (world.isDeep(world.at(pool.x[i], pool.y[i]))) continue;
    bodies.launch(s, i, (dx / Math.max(0.2, d)) * toss, (dy / Math.max(0.2, d)) * toss, toss);
  }
}
