import { BIOMES, BREEDING, CHUNK, ECOLOGY, FEEDING, FIRST_RACE, HUNT, KIND_COUNT, SLOW_TICK, SPECIES_COUNT, TICKS_PER_SEASON, TICKS_PER_YEAR, UNDEAD } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { fishDensity } from '../world/Biomes';
import { areaScale } from '../world/Heightmap';
import { CAUSES, STATE, type Cause } from './Creatures';
import { DEFS, SOCIAL, SWIMS } from './Kinds';
import { FRUIT } from './Vegetation';
import { Scent, type Way } from './Scent';
import { IS_PREDATOR } from './Senses';

const GRASSY = Uint8Array.from(BIOMES, (b) => (b.grass > 0.2 ? 1 : 0));

export type Trend = -1 | 0 | 1;

/** Counts everybody and decides how many the land can feed. The balance of 100 years lives here. */
export class Ecology implements System {
  readonly id = 'ecology';
  readonly every = 1;
  /** Living animals per species, and people per race. */
  readonly counts = new Int32Array(KIND_COUNT);
  /** Parity of the people set down by hand, so that couples come about. */
  readonly settled = new Uint8Array(KIND_COUNT);
  readonly births = new Int32Array(KIND_COUNT);
  readonly peak = new Int32Array(KIND_COUNT);
  /** One column per species and cause. */
  readonly deaths = new Int32Array(KIND_COUNT * CAUSES.length);
  /** Ring of samples, one per season. */
  readonly history = new Uint16Array(KIND_COUNT * ECOLOGY.samples);
  samples = 0;
  /** Per chunk: what it can feed, and what lives there. */
  capacity = new Float32Array(0);
  load = new Float32Array(0);
  /** The same per species: chunk * species count + species. */
  crowd = new Float32Array(0);
  prey = new Float32Array(0);
  hunters = new Float32Array(0);
  shoal = new Float32Array(0);
  /** Berries and fishing grounds, for bears. */
  larder = new Float32Array(0);
  readonly scent = new Scent();
  private cols = 0;
  private rows = 0;
  private readonly known = new Int32Array(KIND_COUNT);
  /** Where one of each kind was last seen: news of them have a place, even of those who are gone. */
  private readonly seenX = new Float32Array(KIND_COUNT);
  private readonly seenY = new Float32Array(KIND_COUNT);
  private readonly caps = new Float32Array(SPECIES_COUNT);

  init(s: Sim): void {
    const { world } = s;
    this.cols = Math.ceil(world.w / CHUNK);
    this.rows = Math.ceil(world.h / CHUNK);
    const n = this.cols * this.rows;
    for (const key of ['capacity', 'load', 'prey', 'hunters', 'shoal', 'larder'] as const) this[key] = new Float32Array(n);
    this.crowd = new Float32Array(n * SPECIES_COUNT);
    this.scent.resize(this.cols, this.rows);
    for (let c = 0; c < n; c++) this.survey(s, c);
    let land = 0;
    for (const tiles of world.landmassTiles) land += tiles;
    for (let k = 0; k < SPECIES_COUNT; k++) {
      this.caps[k] = Math.max(12, ECOLOGY.cap[k] * (SWIMS[k] === 1 ? areaScale(world) : land / ECOLOGY.capLand));
    }
    this.known.set(this.counts);
    this.peak.set(this.counts);
    this.census(s);
    this.sample();
  }

  tick(s: Sim): void {
    // One chunk per tick: the whole map every few seconds.
    this.survey(s, s.tick % this.capacity.length);
    if (s.tick % SLOW_TICK === 0) this.census(s);
    if (s.tick % TICKS_PER_SEASON === 0) this.sample();
  }

  /** What grows in a chunk, and new life for its waters. */
  private survey(s: Sim, c: number): void {
    const { world } = s;
    const x0 = (c % this.cols) * CHUNK;
    const y0 = Math.floor(c / this.cols) * CHUNK;
    const x1 = Math.min(world.w, x0 + CHUNK);
    const y1 = Math.min(world.h, y0 + CHUNK);
    const grown = (FEEDING.regrow * this.capacity.length) / TICKS_PER_YEAR;
    let grass = 0;
    let fish = 0;
    let berries = 0;
    // Majority vote (Boyer-Moore) over the land tiles.
    let land = 0;
    let votes = 0;
    for (let y = y0; y < y1; y++) {
      for (let i = y * world.w + x0; i < y * world.w + x1; i++) {
        const home = world.landmass[i];
        if (home > 0) {
          if (votes === 0) land = home;
          votes += home === land ? 1 : -1;
          if (GRASSY[world.biome[i]] === 1) grass += world.grass[i];
          if (world.berries[i] === FRUIT.ripe) berries++;
          continue;
        }
        const limit = fishDensity(world, i);
        world.fish[i] = Math.min(limit, world.fish[i] + grown);
        fish += limit;
      }
    }
    this.scent.land[c] = land;
    const tiles = CHUNK * CHUNK * 255;
    this.capacity[c] = (grass / tiles) * ECOLOGY.grazersPerChunk;
    this.shoal[c] = (fish / tiles) * ECOLOGY.fishPerChunk;
    // Fish can only be caught from a bank: a chunk of open sea is worth nothing.
    this.larder[c] = berries + (grass > 0 ? Math.min(8, this.shoal[c]) : 0);
  }

  private census(s: Sim): void {
    const { pool } = s.animals;
    const { load, crowd, prey, hunters, known, counts, seenX, seenY } = this;
    load.fill(0);
    crowd.fill(0);
    prey.fill(0);
    hunters.fill(0);
    const { count, alive, state, species, x, y } = pool;
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0 || state[i] === STATE.dead) continue;
      const c = this.chunkAt(x[i], y[i]);
      const kind = species[i];
      seenX[kind] = x[i];
      seenY[kind] = y[i];
      if (kind >= FIRST_RACE) continue;
      crowd[c * SPECIES_COUNT + kind] += ECOLOGY.weight[kind];
      if (IS_PREDATOR[kind] === 1) hunters[c] += ECOLOGY.weight[kind];
      else {
        load[c] += ECOLOGY.weight[kind];
        if (SWIMS[kind] === 0) prey[c] += DEFS[kind].meat;
      }
    }
    this.scent.census(s);
    for (let k = 0; k < KIND_COUNT; k++) {
      // The dead are announced by whatever has raised them.
      const told = k !== UNDEAD;
      if (told && counts[k] === 0 && known[k] > 0) s.events.emit('species.extinct', 3, { species: k }, seenX[k], seenY[k]);
      else if (told && counts[k] > 0 && known[k] === 0) s.events.emit(this.peak[k] === 0 ? 'species.arrived' : 'species.returned', 2, { species: k }, seenX[k], seenY[k]);
      known[k] = counts[k];
      if (counts[k] > this.peak[k]) this.peak[k] = counts[k];
    }
  }

  private sample(): void {
    const at = (this.samples % ECOLOGY.samples) * KIND_COUNT;
    for (let k = 0; k < KIND_COUNT; k++) this.history[at + k] = this.counts[k];
    this.samples++;
  }

  /** Population `ago` seasons back (0 = last sample). */
  past(species: number, ago: number): number {
    const n = this.samples - 1 - ago;
    return n < 0 || ago >= ECOLOGY.samples ? 0 : this.history[(n % ECOLOGY.samples) * KIND_COUNT + species];
  }

  /** Direction over the last year; changes below 5 % count as steady. */
  trend(species: number): Trend {
    const before = this.past(species, Math.min(4, this.samples - 1));
    const change = this.counts[species] - before;
    return Math.abs(change) <= Math.max(1, before * 0.05) ? 0 : change > 0 ? 1 : -1;
  }

  /** Living animals. */
  get total(): number {
    let sum = 0;
    for (let k = 0; k < SPECIES_COUNT; k++) sum += this.counts[k];
    return sum;
  }

  /** Living people of all races. */
  get people(): number {
    let sum = 0;
    for (let k = FIRST_RACE; k < UNDEAD; k++) sum += this.counts[k];
    return sum;
  }

  recordDeath(species: number, cause: Cause): void {
    this.counts[species]--;
    this.deaths[species * CAUSES.length + CAUSES.indexOf(cause)]++;
  }

  deathsOf(species: number): number {
    let sum = 0;
    for (let k = 0; k < CAUSES.length; k++) sum += this.deaths[species * CAUSES.length + k];
    return sum;
  }

  chunkAt(x: number, y: number): number {
    return ((y / CHUNK) | 0) * this.cols + ((x / CHUNK) | 0);
  }

  /** Chance that one more young survives here: 1 on empty land, 0 when it is full. */
  welcome(s: Sim, mother: number): number {
    const { pool } = s.animals;
    const kind = pool.species[mother];
    const delay = Math.min(ECOLOGY.delay[kind], this.samples);
    const crowd = delay === 0 ? this.counts[kind] : this.past(kind, delay - 1);
    const global = room(crowd, this.caps[kind]);
    const rare = this.rarity(kind) * BREEDING.comeback;
    const around = this.surroundings(this.chunkAt(pool.x[mother], pool.y[mother]), kind);
    if (SWIMS[kind] === 1) return global * room(around.own, around.shoal);
    // Loners need a range of their own, packs need prey.
    if (SOCIAL[kind] === 0) return ease(global * room(around.own, ECOLOGY.lonersPerRange * ECOLOGY.weight[kind]), rare);
    // Predators raise young where there is something to hunt around.
    if (IS_PREDATOR[kind] === 1) return ease(global * room(around.hunters, around.prey / ECOLOGY.preyPerPredator), rare);
    // Each species has a niche of its own: its kin count in full, the others only in part.
    const used = around.own + (around.load - around.own) * ECOLOGY.rivalry;
    return ease(global * room(used, around.capacity * ECOLOGY.niche[kind]), rare);
  }

  /** 0 = common … 1 = almost gone. Hunters look for what there is much of. */
  rarity(kind: number): number {
    if (kind >= SPECIES_COUNT) return 0;
    return room(this.counts[kind], this.caps[kind] * HUNT.common);
  }

  private readonly around = { own: 0, load: 0, capacity: 0, shoal: 0, prey: 0, hunters: 0 };

  /** Sums over a chunk and its neighbors: a herd does not live on a single chunk. */
  private surroundings(c: number, kind: number): Readonly<typeof this.around> {
    const { around, cols, rows } = this;
    around.own = around.load = around.capacity = around.shoal = around.prey = around.hunters = 0;
    const cx = c % cols;
    const cy = (c / cols) | 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(cols - 1, cx + 1); x++) {
        const k = y * cols + x;
        around.own += this.crowd[k * SPECIES_COUNT + kind];
        around.load += this.load[k];
        around.capacity += this.capacity[k];
        around.shoal += this.shoal[k];
        around.prey += this.prey[k];
        around.hunters += this.hunters[k];
      }
    }
    return around;
  }

  /** Where there is more to graze and less competition. */
  richer(s: Sim, x: number, y: number, kind: number): Way {
    const home = Math.max(0, s.world.landmass[s.world.at(x, y)]);
    if (IS_PREDATOR[kind] === 1) return this.scent.uphill(s, x, y, home, (c) => this.larder[c]);
    const supply = SWIMS[kind] === 1 ? this.shoal : this.capacity;
    return this.scent.uphill(s, x, y, home, (c) => supply[c] * ECOLOGY.niche[kind] - this.crowd[c * SPECIES_COUNT + kind]);
  }

  /** Fish filter their food out of the water they swim in. */
  feedFish(s: Sim, i: number): void {
    const { pool } = s.animals;
    if (pool.hunger[i] < 0.15) return;
    const { world } = s;
    const tile = world.at(pool.x[i], pool.y[i]);
    if (tile < 0 || world.fish[tile] < FEEDING.plankton * 4) return;
    world.fish[tile] = Math.max(0, world.fish[tile] - FEEDING.plankton);
    pool.hunger[i] = Math.max(0, pool.hunger[i] - 0.08);
  }
}

/** The last ones of a kind have better chances. */
const ease = (chance: number, rare: number): number => chance + (1 - chance) * rare;
const room = (used: number, limit: number): number => (limit <= 0 ? 0 : Math.max(0, 1 - used / limit));
