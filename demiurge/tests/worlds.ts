import { parseSeed } from '../src/engine/Seed';
import { Sim } from '../src/engine/Sim';
import { defaultParams } from '../src/engine/WorldFlow';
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
