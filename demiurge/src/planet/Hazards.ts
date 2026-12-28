import { BIOME, BIOMES, FORCE_MAPS, HAZARDS, PLOT, SEA, SLOPES, STAGE, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { DX, DY, type World } from '../world/World';

/** What can strike a place. The order is that of the chances in `hazardsAt`. */
export const PERILS = ['quake', 'eruption', 'fire', 'flood', 'sea', 'slide'] as const;
export type Peril = (typeof PERILS)[number];

const BURNS = Float32Array.from(BIOMES, ({ flammable }) => flammable);

/** Chances (0..1) that each peril strikes this place within a hundred years, as things stand now. Returns that of any of them. */
export function hazardsAt(s: Sim, i: number, out: Float32Array): number {
  const { world } = s;
  const x = i % world.w;
  const y = (i / world.w) | 0;
  const deep = world.isDeep(i);
  out[0] = quake(s, x, y);
  out[1] = eruption(s, x, y);
  out[2] = deep ? 0 : fire(world, i);
  out[3] = deep ? 0 : flood(s, i, x, y);
  out[4] = deep ? 0 : sea(s, i, x, y);
  out[5] = deep || s.slopes.hold.gradeOf(world, i) < SLOPES.steep * 0.8 ? 0 : Math.max(0, Math.min(1, (HAZARDS.slide - s.slopes.steadiness(s, i)) / (HAZARDS.slide - 1)));
  let safe = 1;
  for (let k = 0; k < PERILS.length; k++) safe *= 1 - Math.min(0.99, out[k]);
  return 1 - safe;
}

/** The tension of the seams near by, less with every cell of the way. */
function quake({ planet: { crust } }: Sim, x: number, y: number): number {
  const { map: { wide, high }, tension } = crust;
  const cx = (x / PLOT) | 0;
  const cy = (y / PLOT) | 0;
  let most = 0;
  for (let ny = Math.max(0, cy - 3); ny <= Math.min(high - 1, cy + 3); ny++) {
    for (let nx = Math.max(0, cx - 3); nx <= Math.min(wide - 1, cx + 3); nx++) {
      const { [ny * wide + nx]: tight } = tension;
      if (tight === 0) continue;
      const near = 1 - Math.hypot(nx + 0.5 - x / PLOT, ny + 0.5 - y / PLOT) / 3.5;
      most = Math.max(most, (HAZARDS.quake[0] + HAZARDS.quake[1] * tight) * near);
    }
  }
  return most;
}

function eruption({ volcanoes }: Sim, x: number, y: number): number {
  let most = 0;
  for (const v of volcanoes.list) {
    const far = Math.hypot(v.x - x, v.y - y) / (v.radius * HAZARDS.ash);
    if (far < 1) most = Math.max(most, (1 - far) * HAZARDS.volcano);
  }
  return most;
}

/** Dry land with much to burn. */
function fire(world: World, i: number): number {
  const wood = world.treeStage[i] >= STAGE.sapling ? 0.6 : 0;
  return Math.min(1, (BURNS[world.biome[i]] * 0.5 + wood) * Math.max(0, 1 - world.moistureAt(i)) ** 1.3 * HAZARDS.fire * (world.biome[i] === BIOME.desert ? 0.2 : 1));
}

/** Low ground beside a river. */
function flood({ world, waters: { beds } }: Sim, i: number, x: number, y: number): number {
  const bed = beds.outlet[i];
  if (bed < 0 || world.water[bed] !== WATER.river) return 0;
  const away = Math.abs((bed % world.w) - x) + Math.abs(((bed / world.w) | 0) - y);
  const above = world.height[i] - world.height[bed];
  return away >= 14 || above >= FORCE_MAPS.plain ? 0 : (1 - away / 14) * (1 - Math.max(0, above) / FORCE_MAPS.plain) * HAZARDS.river;
}

function nearSea(world: World, x: number, y: number): boolean {
  for (let far = 2; far <= 8; far += 3) {
    for (let d = 0; d < 8; d++) {
      const j = world.at(x + DX[d] * far, y + DY[d] * far);
      if (j >= 0 && world.water[j] === WATER.ocean) return true;
    }
  }
  return false;
}

/** Low coasts, and the wild ones more. */
function sea({ world, seas }: Sim, i: number, x: number, y: number): number {
  const above = world.height[i] - SEA;
  if (above > HAZARDS.wave || !nearSea(world, i % world.w, (i / world.w) | 0)) return 0;
  return (1 - above / HAZARDS.wave) * Math.min(1, HAZARDS.coast[0] + seas.exposureAt(x + 0.5, y + 0.5) * HAZARDS.coast[1]);
}
