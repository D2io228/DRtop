import { CROP, FLOOD, FOODS, HYDRO, REFERENCE_AREA, SHOWER, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STAND } from '../world/Building';
import type { World } from '../world/World';

/** A river that has left its bed. */
export interface Flood {
  readonly id: number;
  /** Where the river is strongest. */
  readonly x: number;
  readonly y: number;
  readonly from: number;
  /** Tiles it takes, and how high they lie above the river compared with its crest, 0..1. */
  readonly tiles: Int32Array;
  readonly lag: Float32Array;
  /** It has reached its height, and has done its damage. */
  crested: boolean;
}

const EVERY = 5;
const LENGTH = FLOOD.rise + FLOOD.stay + FLOOD.fall;
/** Depths (of 255) between two pictures of the same tile. */
const SHADE = 48;

/** Rivers that rise over their banks, take fields and houses, and leave good mud behind. */
export class Floods implements System {
  readonly id = 'floods';
  readonly every = EVERY;
  readonly list: Flood[] = [];
  private count = 0;

  init(): void {
    this.list.length = 0;
    this.count = 0;
  }

  /** The flood that covers a tile now, or null. */
  at(world: World, i: number): Flood | null {
    return world.flood[i] < FLOOD.wet ? null : (this.list.find(({ tiles }) => tiles.includes(i)) ?? null);
  }

  tick(s: Sim): void {
    const day = s.tick % TICKS_PER_YEAR;
    // Rivers rise when the snow of the mountains melts.
    if (day < TICKS_PER_SEASON) this.melt(s);
    if (s.weather.fronts.length > 0) this.pour(s);
    for (let k = this.list.length - 1; k >= 0; k--) if (!this.flow(s, this.list[k])) this.list.splice(k, 1);
  }

  private melt(s: Sim): void {
    const { world, rng, climes } = s;
    const thaw = climes.ahead(s) > 1 && climes.offset < 0 ? FLOOD.thaw : 1;
    if (rng.float() < ((FLOOD.perSpring * thaw * EVERY) / TICKS_PER_SEASON) * (world.size / REFERENCE_AREA)) this.swell(s, 0);
  }

  /** Neither do they stay in their beds under a cloudburst. */
  private pour(s: Sim): void {
    if (s.rng.float() < ((FLOOD.perYear * EVERY) / TICKS_PER_YEAR) * (s.world.size / REFERENCE_AREA)) this.swell(s, SHOWER.heavy);
  }

  /** One of the strong rivers on which it rains at least this hard rises. */
  private swell(s: Sim, rain: number): void {
    const { world, rng, weather } = s;
    const least = ((HYDRO.riverFlow * world.size) / REFERENCE_AREA) * FLOOD.flow;
    let best = -1;
    for (let n = 0; n < FLOOD.samples; n++) {
      const i = rng.int(0, world.size - 1);
      if (world.water[i] !== WATER.river || world.flow[i] < least) continue;
      if (rain > 0 && weather.rainAt((i % world.w) + 0.5, Math.floor(i / world.w) + 0.5) < rain) continue;
      // Of several rivers the one in inhabited land is the one people hear of.
      if (best < 0 || (world.owner[i] !== 0 && world.owner[best] === 0)) best = i;
    }
    if (best >= 0) this.rise(s, best, rng.range(FLOOD.crest[0], FLOOD.crest[1]));
  }

  /** The river on tile `at` rises by `crest` height units over its banks. Returns null where there is no room for a flood. */
  rise(s: Sim, at: number, crest: number): Flood | null {
    const { world } = s;
    const { w, water, height, level } = world;
    const cx = at % w;
    const cy = (at / w) | 0;
    // Outward from the river bed: every tile knows the height of the water it would come from.
    const from = new Map<number, number>();
    const bed: number[] = [at];
    const steps = new Map<number, number>([[at, 0]]);
    for (let head = 0; head < bed.length; head++) {
      const i = bed[head];
      const x = i % w;
      const y = (i / w) | 0;
      const surface = water[i] === WATER.river ? level[i] : (from.get(i) ?? level[i]);
      const far = water[i] === WATER.river ? 0 : (steps.get(i) ?? 0) + 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          const j = ny * w + nx;
          if (!world.inside(nx, ny) || steps.has(j) || world.isDeep(j) || Math.hypot(nx - cx, ny - cy) > FLOOD.along) continue;
          if (water[j] === WATER.river) steps.set(j, 0);
          else if (far < FLOOD.wide && height[j] - surface < crest) {
            steps.set(j, far);
            from.set(j, surface);
          } else continue;
          bed.push(j);
        }
      }
    }
    if (from.size < FLOOD.least) return null;
    // Toward its ends it gets shallower, and its edge is never a straight line.
    const lag = Float32Array.from(bed, (i) => {
      const x = i % w;
      const y = (i / w) | 0;
      const end = Math.max(0, Math.hypot(x - cx, y - cy) / FLOOD.along - 0.5) * 2;
      const surface = from.get(i);
      const high = surface === undefined ? 0 : Math.max(0, (height[i] - surface) / crest) * 0.6 + ((steps.get(i) ?? 0) / FLOOD.wide) * 0.25;
      return high + end * end + hash01(x >> 1, y >> 1, 977) * 0.16;
    });
    const flood: Flood = { id: ++this.count, x: cx, y: cy, from: s.tick, tiles: Int32Array.from(bed), lag, crested: false };
    this.list.push(flood);
    return flood;
  }

  /** The water comes, stays for a while and runs off. False when it is gone. */
  private flow(s: Sim, flood: Flood): boolean {
    const { world } = s;
    const age = s.tick - flood.from;
    const surge = age < FLOOD.rise ? age / FLOOD.rise : age < FLOOD.rise + FLOOD.stay ? 1 : Math.max(0, 1 - (age - FLOOD.rise - FLOOD.stay) / FLOOD.fall);
    const { tiles, lag } = flood;
    for (let k = 0; k < tiles.length; k++) {
      const i = tiles[k];
      const depth = world.isDeep(i) || age >= LENGTH ? 0 : Math.min(255, Math.max(0, (surge - lag[k]) * 420));
      const former = world.flood[i];
      world.flood[i] = depth;
      if (depth >= FLOOD.wet && former < FLOOD.wet) this.cover(s, i);
      if (((former / SHADE) | 0) !== ((world.flood[i] / SHADE) | 0)) world.touch(i);
    }
    if (!flood.crested && age >= FLOOD.rise) {
      flood.crested = true;
      this.crest(s, flood);
    }
    return age < LENGTH;
  }

  /** Water stands on a tile now. */
  private cover(s: Sim, i: number): void {
    const { world } = s;
    if (world.fire[i] !== 0) s.fire.extinguish(s, i);
    if (world.water[i] === WATER.river) return;
    world.wet[i] = 255;
    world.dry[i] = world.ash[i] = world.scorch[i] = 0;
    world.fertility[i] = Math.min(1, world.fertility[i] + FLOOD.silt * (1 - world.fertility[i]));
  }

  /** What is left when the water is at its highest. */
  private crest(s: Sim, { tiles, x, y }: Flood): void {
    const { world, buildings, cities } = s;
    let fields = 0;
    const houses = new Set<number>();
    const towns = new Map<number, number>();
    for (const i of tiles) {
      if (world.flood[i] < FLOOD.wet) continue;
      if (world.crop[i] >= CROP.sown) {
        world.crop[i] = CROP.tilled;
        fields++;
      }
      if (world.building[i] !== 0) houses.add(world.building[i]);
      if (world.owner[i] !== 0) towns.set(world.owner[i], (towns.get(world.owner[i]) ?? 0) + 1);
    }
    let hit = 0;
    const spoiled = new Set<number>();
    for (const id of houses) {
      const b = world.buildings[id];
      if (!b || b.stand !== STAND.whole) continue;
      hit++;
      buildings.damage(s, b, b.health * FLOOD.damage, 'flood');
      spoiled.add(b.city);
    }
    for (const id of spoiled) {
      const c = cities.get(id);
      if (c) for (let g = 0; g < FOODS; g++) c.stock[g] *= 1 - FLOOD.spoils;
    }
    const most = [...towns].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    const city = cities.get(most);
    s.effects.sound('surge', x + 0.5, y + 0.5);
    s.events.emit('river.flood', city && fields + hit > 0 ? 2 : 1, { name: city?.name ?? '', city: city?.id ?? 0, fields, houses: hit }, city?.x ?? x + 0.5, city?.y ?? y + 0.5);
  }
}
