import { ORIGIN, SEA, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';

/** What can bring high water. */
export const WATER_SOURCES = ['rain', 'thaw', 'cloud', 'dam', 'sea', 'wave'] as const;
export type WaterSource = (typeof WATER_SOURCES)[number];
/** The source written down in an event. */
export const floodSource = (source: unknown): WaterSource => WATER_SOURCES.find((id) => id === source) ?? 'rain';

/** Where the high water of a tile comes from: up the river, tile by tile, to see what is on its way there. */
export function sourceOf(s: Sim, i: number): WaterSource {
  const { world, waters, rain } = s;
  const { beds, runoff, dams } = waters;
  if (fromSea(s, i)) return s.greatWaves.list.length > 0 && s.greatWaves.over(s, (i % world.w) + 0.5, Math.floor(i / world.w) + 0.5) ? 'wave' : 'sea';
  const reach = rain.radius + ORIGIN.cloud;
  const wept = s.tick - rain.lastFall < ORIGIN.memory;
  let at = beds.isBed(i) ? i : beds.outlet[i];
  if (at < 0) at = i;
  let fell = 0;
  let melted = 0;
  for (let k = 0; k < ORIGIN.far && at >= 0; k++) {
    if (dams.burstAt(at, s.tick - ORIGIN.memory)) return 'dam';
    if (wept && Math.hypot((at % world.w) - rain.x, Math.floor(at / world.w) - rain.y) < reach) return 'cloud';
    melted += runoff.store[at] * runoff.thaw[at];
    fell += runoff.store[at] * (1 - runoff.thaw[at]);
    at = beds.above(at);
  }
  return melted > fell ? 'thaw' : 'rain';
}

/** Low ground beside a sea that stands higher than usual. */
function fromSea({ world, waters }: Sim, i: number): boolean {
  const { w } = world;
  const x = i % w;
  const y = (i / w) | 0;
  const r = ORIGIN.coast;
  for (let dy = -r; dy <= r; dy += 2) {
    for (let dx = -r; dx <= r; dx += 2) {
      if (!world.inside(x + dx, y + dy)) continue;
      const j = (y + dy) * w + x + dx;
      if (world.water[j] === WATER.ocean && SEA + waters.flow.depth[j] > Math.max(world.height[i], SEA + ORIGIN.surge)) return true;
    }
  }
  return false;
}
