import { BIOME, CHUNK, CROP, DUNE, ROAD, STAGE, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { DX, DY, type World } from '../world/World';

const { slab: SLAB } = DUNE;
const FULL = 255 - SLAB;
/** Ticks between two looks for new and lost deserts. */
const COUNT = 1200;

/** The sand of the deserts wanders with the wind, one slab at a time. Dunes grow out of nothing but that. */
export class Dunes implements System {
  readonly id = 'dunes';
  readonly every = 4;
  /** Tiles of desert. */
  private sand = new Int32Array(0);
  private count = 0;
  private rest = 0;
  /** Changes per block of CHUNK tiles since it was painted. */
  private stirred = new Uint16Array(0);
  private readonly wind: Push = { x: 0, y: 0 };

  init(s: Sim): void {
    const { world } = s;
    this.stirred = new Uint16Array(world.chunksX * world.chunksY);
    this.sand = new Int32Array(1024);
    this.rest = 0;
    this.find(world);
    for (let k = 0; k < this.count; k++) {
      const { [k]: i } = this.sand;
      world.dune[i] = SLAB * Math.floor(hash01(i % world.w, (i / world.w) | 0, 811) * (DUNE.start * 2 + 1));
    }
    // The prevailing wind has had thousands of years. No dice of the world are used up for that.
    const tries = this.count * DUNE.first;
    for (let n = 0; n < tries; n++) {
      const { [Math.floor(hash01(n, 17, 821) * this.count)]: i } = this.sand;
      this.hop(world, i, 0.93, 0.37, hash01(n, 29, 823), hash01(n, 31, 827));
    }
    this.stirred.fill(0);
  }

  tick(s: Sim): void {
    const { world, rng, air, weather } = s;
    if (s.tick % COUNT === 0) this.find(world);
    if (this.count === 0 || air.peak < DUNE.wind) return;
    const { wind } = this;
    this.rest += (this.count * DUNE.tries) / 1000;
    for (; this.rest >= 1; this.rest--) {
      const { [rng.int(0, this.count - 1)]: i } = this.sand;
      if (world.dune[i] < SLAB) continue;
      const [x, y] = [(i % world.w) + 0.5, Math.floor(i / world.w) + 0.5];
      const force = air.at(x, y, wind);
      if (force < DUNE.wind || weather.rainAt(x, y) > 0.05) continue;
      this.hop(world, i, wind.x / force, wind.y / force, rng.float(), rng.float());
    }
  }

  private find(world: World): void {
    this.count = 0;
    for (let i = 0; i < world.size; i++) {
      if (world.biome[i] !== BIOME.desert || world.water[i] !== WATER.none) continue;
      if (this.count === this.sand.length) {
        const longer = new Int32Array(this.count * 2);
        longer.set(this.sand);
        this.sand = longer;
      }
      this.sand[this.count++] = i;
    }
  }

  /** One slab leaves a tile and comes down somewhere below the wind. `start` and `chance` = two throws of the dice. */
  private hop(world: World, i: number, dx: number, dy: number, start: number, chance: number): void {
    const { dune } = world;
    if (dune[i] < SLAB || world.building[i] !== 0 || this.calm(world, i, dx, dy)) return;
    let x = (i % world.w) + 0.5;
    let y = Math.floor(i / world.w) + 0.5;
    this.change(world, i, -SLAB);
    let roll = chance;
    for (let n = 0; n < 8; n++) {
      const step = DUNE.hop * (n === 0 ? 0.6 + 0.8 * start : 1);
      x += dx * step;
      y += dy * step;
      const j = world.at(x, y);
      // What blows out over the water or over the edge comes back with another wind.
      if (j < 0 || world.water[j] !== WATER.none) break;
      const [sandy, bare, grown] = DUNE.stays;
      const stays = world.treeStage[j] !== STAGE.none || world.grass[j] > 90 || world.building[j] !== 0 ? grown : dune[j] >= SLAB ? sandy : bare;
      if (roll >= stays && !this.calm(world, j, dx, dy)) {
        roll = (roll - stays) / (1 - stays);
        continue;
      }
      if (dune[j] >= FULL || world.building[j] !== 0) break;
      this.settle(world, j);
      return;
    }
    const { [Math.floor(roll * this.count)]: j } = this.sand;
    this.settle(world, dune[j] < FULL ? j : i);
  }

  /** A slab comes to rest, or slides on to the lowest neighbor. */
  private settle(world: World, i: number): void {
    const { dune, w } = world;
    let at = i;
    for (let n = 0; n < 4; n++) {
      let low = at;
      for (let d = 0; d < 8; d++) {
        const j = at + DX[d] + DY[d] * w;
        if (j >= 0 && j < world.size && world.water[j] === WATER.none && world.building[j] === 0 && dune[j] < dune[low]) low = j;
      }
      if (dune[at] - dune[low] < DUNE.repose * SLAB) break;
      at = low;
    }
    this.change(world, at, SLAB);
    if (dune[at] < DUNE.buries * SLAB || world.biome[at] === BIOME.desert) return;
    world.grass[at] = Math.max(0, world.grass[at] - 60);
    if (world.crop[at] >= CROP.sown) world.crop[at] = CROP.tilled;
    if (world.road[at] === ROAD.path) world.traffic[at] *= 0.8;
  }

  /** In the lee of something higher nothing is lifted, and everything comes down. */
  private calm(world: World, i: number, dx: number, dy: number): boolean {
    const { [i]: own } = world.dune;
    const x = (i % world.w) + 0.5;
    const y = Math.floor(i / world.w) + 0.5;
    for (let k = 1; k <= DUNE.lee; k++) {
      const j = world.at(x - dx * k, y - dy * k);
      if (j >= 0 && world.dune[j] - own >= k * SLAB) return true;
    }
    return false;
  }

  private change(world: World, i: number, by: number): void {
    world.dune[i] = Math.max(0, Math.min(255, world.dune[i] + by));
    const x = i % world.w;
    const y = (i / world.w) | 0;
    const block = Math.floor(y / CHUNK) * world.chunksX + Math.floor(x / CHUNK);
    if (++this.stirred[block] < DUNE.shows) return;
    this.stirred[block] = 0;
    world.touchGrass(i);
  }
}
