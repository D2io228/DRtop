import { BIOMES, SPECIES, WATER } from '../engine/config';
import type { Rng } from '../engine/Rng';
import { areaScale } from './Heightmap';
import type { World } from './World';

const TRIES = 60;

/** Can this species stand (or swim) on the tile? */
export function canLive(world: World, species: number, i: number): boolean {
  return i >= 0 && (SPECIES[species].aquatic ? world.isDeep(i) : !world.isDeep(i));
}

/** Chooses where the first herds, packs and shoals live: whole groups in fitting biomes. */
export function* placeFounders(world: World, rng: Rng): Generator<number> {
  const scale = areaScale(world);
  let group = 0;
  for (let s = 0; s < SPECIES.length; s++) {
    const def = SPECIES[s];
    const habitat: readonly string[] = def.habitat;
    const wanted = Math.round(def.count * scale);
    let placed = 0;
    let misses = 0;
    while (placed < wanted && misses < TRIES * 20) {
      const size = Math.min(wanted - placed, rng.int(def.group[0], def.group[1]));
      const cx = rng.range(2, world.w - 2);
      const cy = rng.range(2, world.h - 2);
      const i = world.at(cx, cy);
      if (!habitat.includes(BIOMES[world.biome[i]].key) || !roomy(world, s, i)) {
        misses++;
        continue;
      }
      if (size > 1) group++;
      const spread = 0.8 + Math.sqrt(size) * 0.6;
      const home = world.landmass[i];
      for (let k = 0; k < size; k++) {
        for (let attempt = 0; attempt < TRIES; attempt++) {
          const angle = rng.float() * Math.PI * 2;
          const away = Math.sqrt(rng.float()) * spread;
          const x = cx + Math.cos(angle) * away;
          const y = cy + Math.sin(angle) * away;
          const j = world.at(x, y);
          if (!canLive(world, s, j) || world.landmass[j] !== home || world.treeStage[j] !== 0) continue;
          world.founders.push({ species: s, x, y, group: size > 1 ? group : 0 });
          placed++;
          break;
        }
      }
    }
    yield (s + 1) / SPECIES.length;
  }
}

/** Groups need a home that can feed them: no specks of land and no ponds. */
function roomy(world: World, species: number, i: number): boolean {
  if (SPECIES[species].aquatic) {
    if (world.water[i] === WATER.ocean) return world.fish[i] > 40;
    return world.lakes[-world.landmass[i] - 1].tiles > 30;
  }
  const tiles = world.landmassTiles[world.landmass[i] - 1];
  return tiles > (SPECIES[species].bite > 10 ? 6000 : 1200) * Math.min(1, areaScale(world) * 2);
}
