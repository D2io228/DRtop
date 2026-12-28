import { BIOMES, BUILDING, CHARGE, CYCLONE, LIGHTNING, REFERENCE_AREA, SHOWER, STAGE, THUNDER, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { landHeight } from '../world/World';
import type { Front } from './Fronts';
import { spotOf, strike } from './Strike';
import { isTall } from './Trees';

/**
 * The lightning of the thunderstorms that cross the map. Out of the rain it strikes what rises
 * highest. Where hardly a drop falls it finds dry woods: summers set forests on fire without any
 * help from the player.
 */
export class Storms implements System {
  readonly id = 'storms';
  readonly every = THUNDER.every;
  strikes = 0;

  init(): void {
    this.strikes = 0;
  }

  tick(s: Sim): void {
    const { rng, world, weather } = s;
    // Small worlds have small storms, but fewer of them already.
    const size = Math.sqrt(world.size / REFERENCE_AREA);
    for (const f of weather.fronts) {
      if (f.kind !== 'storm' && !f.swirl) continue;
      this.gather(s, f);
      const [wet, dry] = [rng.float(), rng.float()];
      // The more charge there is in the cloud, the easier it finds a way to the ground.
      const eager = size * f.grown * f.charge * CHARGE.eager;
      if (wet < THUNDER.wet * eager * f.yields * (f.swirl ? CYCLONE.bolts : 1)) this.hit(s, f, this.highest(s, f));
      if (!f.swirl && dry < THUNDER.dry * eager) this.hit(s, f, this.driest(s, f));
    }
  }

  /** Ice and drops that rub against each other in the updraft part the charges: warm ground drives it. */
  private gather({ world, seasons }: Sim, f: Front): void {
    const i = world.at(f.x, f.y);
    const [cool, hot] = CHARGE.warm;
    const warm = i < 0 ? 0 : Math.max(CHARGE.cold, Math.min(1, (seasons.airAt(world, i) - cool) / (hot - cool)));
    f.charge = Math.min(1, f.charge + (CHARGE.gains * warm * f.grown * THUNDER.every) / TICKS_PER_SECOND);
  }

  private hit(s: Sim, f: Front, i: number): void {
    if (i < 0) return;
    f.charge *= 1 - CHARGE.bolt;
    const { world } = s;
    const [x, y] = spotOf(world, i);
    const city = s.cities.get(s.buildings.at(world, i)?.city ?? 0);
    this.strikes++;
    strike(s, x, y, THUNDER.force);
    if (!city || f.told) return;
    f.told = true;
    s.events.emit('storm.hit', 2, { name: city.name, city: city.id, burns: world.fire[i] !== 0 ? 1 : 0 }, x, y);
  }

  /** A random tile below a storm, or -1. */
  private below({ rng, world }: Sim, f: Front): number {
    const side = rng.range(-1, 1);
    const across = side * f.length;
    const along = rng.range(-1, 1) * f.depth - f.bow * side * side;
    return world.at(f.x + along * f.cos - across * f.sin, f.y + along * f.sin + across * f.cos);
  }

  /** Of many places in the rain the highest wins: a hill top, a tower, a tree that stands alone. */
  private highest(s: Sim, f: Front): number {
    const { rng, world, weather } = s;
    let best = -1;
    let top = -Infinity;
    for (let n = 0; n < THUNDER.samples; n++) {
      const i = this.below(s, f);
      if (i < 0 || world.isDeep(i) || weather.rainAt(...spotOf(world, i)) < SHOWER.heavy / 2) continue;
      const chance = rng.float() * THUNDER.chance;
      const [x, y] = spotOf(world, i);
      for (let dy = -THUNDER.around; dy <= THUNDER.around; dy++) {
        for (let dx = -THUNDER.around; dx <= THUNDER.around; dx++) {
          const j = world.at(x + dx, y + dy);
          const score = j < 0 || world.isDeep(j) ? -1 : prominence(s, j) + chance;
          if (score <= top) continue;
          top = score;
          best = j;
        }
      }
    }
    return best;
  }

  /** Of many places without rain the driest wooded one wins. */
  private driest(s: Sim, f: Front): number {
    const { rng, world, fire, weather } = s;
    let best = -1;
    let bestDry: number = LIGHTNING.minDryness;
    for (let n = 0; n < LIGHTNING.samples; n++) {
      const i = this.below(s, f);
      if (i < 0 || BIOMES[world.biome[i]].flammable === 0) continue;
      const [x, y] = spotOf(world, i);
      if (weather.cloudAt(x, y) < 0.2 || weather.rainAt(x, y) > THUNDER.rain) continue;
      const dry = fire.flammability(world, i) * (world.treeStage[i] === STAGE.none ? 0.8 : 1.2) * rng.range(0.8, 1.2);
      if (dry <= bestDry) continue;
      bestDry = dry;
      best = i;
    }
    return best;
  }
}

/** How much a tile stands out for lightning: high ground, higher than what is around it, and what stands on it. */
export function prominence({ world, buildings }: Pick<Sim, 'world' | 'buildings'>, i: number): number {
  const x = i % world.w;
  const y = Math.floor(i / world.w);
  let around = 0;
  let trees = 0;
  for (let k = 0; k < 4; k++) {
    const j = world.at(x + (k === 0 ? 4 : k === 1 ? -4 : 0), y + (k === 2 ? 4 : k === 3 ? -4 : 0));
    around += j < 0 ? 0 : Math.max(0, landHeight(world.height[j]));
    const near = world.at(x + (k & 1) * 2 - 1, y + (k >> 1) * 2 - 1);
    if (near >= 0 && isTall(world, near)) trees++;
  }
  const height = Math.max(0, landHeight(world.height[i]));
  const tree = isTall(world, i) ? THUNDER.tree + (trees === 0 ? THUNDER.alone : 0) : 0;
  return height * THUNDER.height + (height - around / 4) * THUNDER.prominence + Math.max(tree, roofOf(buildings.at(world, i)?.type ?? -1));
}

const TOWERS: readonly number[] = [BUILDING.tower, BUILDING.temple, BUILDING.hall];
const roofOf = (type: number): number => (type < 0 ? 0 : TOWERS.includes(type) ? THUNDER.tower : THUNDER.roof);
