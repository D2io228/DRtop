import { LIGHTNING } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { isTall } from './Trees';

export function spotOf(world: World, i: number): [x: number, y: number] {
  return [(i % world.w) + 0.5, ((i / world.w) | 0) + 0.5];
}

/** A bolt hits the ground (or the tree that stands there): light, sound, fire, a scorch mark. */
export function strike(s: Sim, x: number, y: number): void {
  const { world, fire, effects } = s;
  const i = world.at(x, y);
  if (i < 0) return;
  effects.bolt(x, y, isTall(world, i) ? 1.6 : 0);
  effects.flash(0.6, x, y);
  effects.sound('thunder', x, y);
  effects.burst('sparks', x, y);
  effects.scatterBirds(x, y, 9);
  if (!world.isDeep(i)) {
    world.scorch[i] = Math.max(world.scorch[i], LIGHTNING.scorch);
    world.touch(i);
    fire.ignite(s, i);
  } else {
    effects.burst('splash', x, y);
  }
}
