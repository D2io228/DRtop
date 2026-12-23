import { parseSeed } from '../src/engine/Seed';
import { Sim } from '../src/engine/Sim';
import { defaultParams } from '../src/engine/WorldFlow';
import { passable } from '../src/sim/Ground';
import type { WorldParams } from '../src/world/World';
import { WorldGen } from '../src/world/WorldGen';

/** A small living world in which every fault of a system fails the test. */
export function live(seed: string, change: Partial<WorldParams> = {}): Sim {
  const parsed = parseSeed(seed);
  if (!parsed) throw new Error('bad seed');
  const kit = new WorldGen({ ...defaultParams(parsed), size: 256, ...change }).finish();
  const fail = (_: unknown, error: unknown): never => {
    throw error;
  };
  const sim = new Sim(kit, { onFault: fail, onEventError: fail });
  sim.effects.muted = true;
  sim.begin();
  return sim;
}

export const run = (sim: Sim, ticks: number): void => {
  for (let k = 0; k < ticks; k++) sim.step();
};

/** A meadow with room around it, as x and y. */
export function meadow(s: Sim): { x: number; y: number } {
  const { world } = s;
  const { w } = world;
  for (let i = w * 20; i < world.size - w * 20; i++) {
    if (i % w < 20 || i % w > w - 20) continue;
    let open = true;
    for (let d = -6; d <= 6 && open; d += 3) open = passable(world, i + d, false) && passable(world, i + d * w, false) && world.grass[i + d] > 90;
    if (open) return { x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 };
  }
  throw new Error('no meadow');
}

/** Flat grassland without trees and animals: the same conditions everywhere. */
export const flat = (): Sim => live('meadow', { kind: 'grassland' });
