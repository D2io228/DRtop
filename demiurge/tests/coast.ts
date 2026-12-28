import { SEA, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { flat } from './worlds';

/** Sea in the west that gets deeper and deeper, and land in the east that rises gently. */
export function shore(rise = 0.0009): Sim {
  const s = flat();
  const { world } = s;
  world.landmass.fill(1);
  world.flow.fill(0);
  for (let i = 0; i < world.size; i++) {
    const x = i % world.w;
    const sea = x < 120;
    world.water[i] = sea ? WATER.ocean : WATER.none;
    world.height[i] = sea ? SEA - Math.min(0.2, (120 - x) * 0.004) : SEA + 0.0015 + (x - 120) * rise;
    world.level[i] = sea ? SEA : world.height[i];
    if (sea) world.landmass[i] = 0;
  }
  s.waters.init(s);
  s.seas.init(s);
  s.slopes.init(s);
  return s;
}
