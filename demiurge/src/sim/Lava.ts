import { BIOME, CROP, LAVA, SEA, STAGE, TICKS_PER_SECOND } from '../engine/config';
import { wipeTraces } from '../civ/Traffic';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { hash01 } from '../engine/Rng';
import { STAND, type Building } from '../world/Building';
import { DX, DY, type World } from '../world/World';
import { FLAG } from './Creatures';
import { Basalt } from './Basalt';
import { DREAD, type Heat } from './Heat';
import type { Toll } from './Toll';
import { clearTree } from './Trees';

const STEP = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];
/** Up to this many tiles are faster to walk through than the ground around somebody. */
const FEW = 60;
/** Tiles around a creature that are searched. */
const REACH = 4;
const DT = LAVA.every / TICKS_PER_SECOND;
/** The fire that lava lights on its way counts as one blaze, as long as it burns. */
type Blaze = ReturnType<Sim['fire']['feed']>;

/**
 * Lava as a cellular automaton: every tile that carries some holds an amount and a heat. What is
 * thicker than it can stand runs off toward lower ground, slower the colder it is; it cools from its
 * edges inward and turns to basalt, which raises the land. In the sea it bursts, piles up and makes
 * new ground tile by tile. Only tiles with lava are ever visited.
 */
export class Lava implements System {
  readonly id = 'lava';
  readonly every = LAVA.every;
  /** Tiles with lava on them, unordered. */
  readonly tiles: number[] = [];
  /** Changes whenever the picture on the map changes. */
  version = 0;
  /** Who keeps count for the volcano with this number. */
  tollOf: (volcano: number) => Toll | null = () => null;
  /** Height units of lava on a tile, its heat 0..1, and the volcano it came out of. */
  private amount = new Float32Array(0);
  private heat = new Float32Array(0);
  private origin = new Int16Array(0);
  /** Place of each tile in `tiles`, plus 1. */
  private places = new Int32Array(0);
  /** Cooled down, waiting for the land to follow. */
  readonly setting: number[] = [];
  readonly basalt: Basalt;
  private since = 0;
  /** Counts the runs of this system. */
  private beat = 0;
  private laid = false;
  /** New ground has come out of the sea in this tick. */
  private risen = false;
  private blaze: Blaze = null;

  constructor(private readonly world: World) {
    this.basalt = new Basalt(world);
  }

  init(): void {
    this.tiles.length = this.setting.length = 0;
    this.basalt.init();
    this.amount.fill(0);
    this.heat.fill(0);
    this.places.fill(0);
    this.world.lava.fill(0);
    this.since = this.beat = this.version = 0;
    this.laid = this.risen = false;
    this.blaze = null;
  }

  /** Thickness of the lava on a tile. */
  amountAt(i: number): number {
    return this.tiles.length === 0 ? 0 : this.amount[i];
  }

  /** Adds lava to a tile. */
  pour(s: Sim, i: number, amount: number, heat: number, volcano: number): void {
    if (this.places.length === 0) this.make();
    const deep = s.world.isDeep(i);
    // Uneven, or the new coast would be drawn with a ruler.
    const more = deep ? amount * LAVA.swell * (0.4 + 1.2 * hash01(i % s.world.w, (i / s.world.w) | 0, 1231)) : amount;
    const under = this.amount[i];
    this.heat[i] = (this.heat[i] * under + heat * more) / (under + more);
    this.origin[i] = volcano;
    if (this.places[i] === 0) {
      if (this.tiles.length >= LAVA.tiles) return;
      this.places[i] = this.tiles.push(i);
      // What has only just set there melts again.
      if (under === 0) this.cover(s, i, volcano, deep);
    }
    this.amount[i] = under + more;
  }

  /** World maps are large; without a volcano nobody needs these. */
  private make(): void {
    const { size } = this.world;
    this.amount = new Float32Array(size);
    this.heat = new Float32Array(size);
    this.origin = new Int16Array(size);
    this.places = new Int32Array(size);
  }

  tick(s: Sim): void {
    this.beat++;
    if (this.tiles.length > 0) {
      // Backwards: what is new waits for the next look.
      for (let k = this.tiles.length - 1; k >= 0; k--) this.look(s, k);
      if (this.risen) s.land.refresh(s);
      this.risen = false;
      if (this.beat % 5 === 0) this.version++;
    }
    this.since += LAVA.every;
    if (this.setting.length > 0 && this.beat % LAVA.settle === 0) this.settle(s);
    // While it still runs, the rivers follow only now and then; once more when all of it has set.
    if (this.laid && (this.tiles.length === 0 || this.since >= LAVA.recount)) {
      this.laid = false;
      this.since = 0;
      s.land.recount();
    }
    if (!this.basalt.empty) this.basalt.weather(s);
  }

  /** One tile: runs off, cools, burns what is beside it. */
  private look(s: Sim, k: number): void {
    const { world, amount, heat, tiles } = this;
    const { w, height, water } = world;
    const i = tiles[k];
    const here = amount[i];
    if (world.isDeep(i)) {
      this.boil(s, i, k);
      return;
    }
    const x = i % w;
    const y = (i / w) | 0;
    const t = heat[i];
    const top = height[i] + here;
    let open = 0;
    let sum = 0;
    let steepest = 0;
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= world.h) continue;
      const j = ny * w + nx;
      if ((d & 1) === 0 && heat[j] < t * 0.6) open++;
      const drop = (top - height[j] - amount[j]) / STEP[d];
      if (drop <= 0) continue;
      if (drop > steepest) steepest = drop;
      sum += pull(drop, nx, ny, heat[j]);
    }
    const stiff = t <= LAVA.crust ? 1 : (1 - t) / (1 - LAVA.crust);
    const hold = LAVA.thin + (LAVA.thick - LAVA.thin) * stiff * stiff;
    if (t > LAVA.crust && here > hold && sum > 0) {
      const out = Math.min(here - hold, here * LAVA.most, steepest * LAVA.flow) * (1 - 0.75 * stiff);
      amount[i] -= out;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= world.h) continue;
        const j = ny * w + nx;
        const drop = (top - height[j] - amount[j]) / STEP[d];
        if (drop > 0) this.pour(s, j, (out * pull(drop, nx, ny, heat[j])) / sum, t, this.origin[i]);
      }
    }
    const loss = (LAVA.cool + LAVA.edge * open + (water[i] !== 0 ? LAVA.wet * 0.2 : 0)) / (0.45 + here / LAVA.thick);
    const now = Math.max(0, t - loss);
    heat[i] = now;
    this.show(i, now);
    if (now === 0) {
      this.drop(k);
      this.setting.push(i);
    } else if (now > LAVA.crust) this.sear(s, i, x, y);
  }

  /** In the sea it bursts into glass; what it leaves grows until it looks out of the water. */
  private boil(s: Sim, i: number, k: number): void {
    const { world, amount, heat } = this;
    const { w, height } = world;
    const x = (i % w) + 0.5;
    const y = ((i / w) | 0) + 0.5;
    if (s.rng.float() < 0.09 + heat[i] * 0.12) s.effects.burst('boil', x, y, 0.7);
    if (s.rng.float() < 0.012) s.effects.sound('hiss', x, y, 0.8, 0.7);
    if (height[i] + amount[i] >= world.level[i] + LAVA.freeboard) {
      // Out of the water: from now on it is lava on land, still hot inside.
      const crest = world.level[i] + LAVA.freeboard * (0.55 + 0.9 * hash01(i % w, (i / w) | 0, 1193));
      amount[i] = Math.min(LAVA.thick, Math.max(LAVA.thin * 2, (height[i] + amount[i] - crest) / LAVA.swell));
      heat[i] = Math.max(heat[i], 0.72);
      s.land.lay(i, crest);
      s.land.paint(i, BIOME.basalt);
      world.scorch[i] = 235;
      s.effects.burst('boil', x, y, 2);
      this.laid = this.risen = true;
      return;
    }
    heat[i] = Math.max(0, heat[i] - LAVA.wet);
    this.show(i, heat[i] * 0.6);
    if (heat[i] > 0) return;
    // It has set before it reached the surface: a shoal.
    s.land.lay(i, Math.min(SEA - 0.004, height[i] + amount[i]));
    this.laid = true;
    this.drop(k);
    this.clean(i);
  }

  private show(i: number, heat: number): void {
    this.world.lava[i] = Math.max(1, Math.min(255, Math.round(heat * 255)));
  }

  /** Lava reaches a new tile: whatever lives or stands there is lost. */
  private cover(s: Sim, i: number, volcano: number, deep: boolean): void {
    const { world, rng, effects } = s;
    const x = (i % world.w) + 0.5;
    const y = ((i / world.w) | 0) + 0.5;
    this.show(i, this.heat[i]);
    if (deep) {
      effects.burst('boil', x, y, 1.6);
      effects.sound('hiss', x, y, 1, 0.75);
      return;
    }
    if (world.water[i] !== 0) effects.sound('hiss', x, y, 0.9, 0.9);
    if (world.fire[i] !== 0) s.fire.extinguish(s, i);
    if (world.treeStage[i] !== STAGE.none) {
      // Trunks flare up like matches.
      clearTree(world, i);
      effects.burst('embers', x, y, 2, 0.6);
      effects.burst('smoke', x, y, 1, 0.8);
      if (rng.float() < 0.25) effects.sound('ignite', x, y, 0.6);
    }
    const id = world.building[i];
    const b = id === 0 ? null : world.buildings[id];
    if (b) {
      if (b.stand === STAND.ruin) s.buildings.erase(s, id, true);
      else this.gnaw(s, b, 0.01, volcano);
    }
    wipeTraces(s, i);
    if (world.crop[i] > CROP.none) world.crop[i] = CROP.tilled;
    if (world.rift[i] !== 0) world.rift[i] = 0;
    world.grass[i] = world.ash[i] = 0;
    this.singe(i);
  }

  /** The ground beside it is burnt black, and shows between its lobes. */
  private singe(i: number): void {
    const { world } = this;
    const { w, scorch } = world;
    const x = i % w;
    for (let d = -1; d < 8; d++) {
      const nx = d < 0 ? x : x + DX[d];
      const j = d < 0 ? i : i + DY[d] * w + DX[d];
      if (nx < 0 || nx >= w || j < 0 || j >= world.size || world.isDeep(j)) continue;
      scorch[j] = Math.max(scorch[j], d < 0 ? 250 : 190);
      world.grass[j] >>= 1;
    }
    world.touchGrass(i);
  }

  /** Hot lava lights its neighbors and eats the walls it leans on. */
  private sear(s: Sim, i: number, x: number, y: number): void {
    const { world, rng } = s;
    const id = world.building[i];
    if (id !== 0) {
      const b = world.buildings[id];
      if (b && b.stand !== STAND.ruin) this.gnaw(s, b, LAVA.crush * DT, this.origin[i]);
      else if (b) s.buildings.erase(s, id, true);
    }
    if (rng.float() >= LAVA.kindle) return;
    const d = rng.int(0, 7);
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (!world.inside(nx, ny)) return;
    const j = ny * world.w + nx;
    if (s.fire.flammability(world, j) > 0) this.blaze = s.fire.feed(s, j, this.blaze);
  }

  private gnaw(s: Sim, b: Building, amount: number, volcano: number): void {
    const toll = this.tollOf(volcano);
    if (toll) toll.damage(s, b, amount, 'lava');
    else s.buildings.damage(s, b, amount, 'lava');
  }

  /** Whoever stands in it. Fresh lava leaves nobody time to think. */
  burn(s: Sim, i: number, tile: number, seconds: number): void {
    const heat = this.world.lava[tile] / 255;
    if (heat < LAVA.safe) return;
    const { pool } = s.animals;
    if (!s.world.isDeep(tile)) pool.flags[i] |= FLAG.burning;
    const toll = this.tollOf(this.origin[tile]);
    const share = LAVA.burn * (0.25 + heat) * seconds;
    if (toll) toll.hurt(s, i, share, 'lava');
    else s.animals.hurt(s, i, share, 'lava');
  }

  /** The nearest lava that still burns, as a danger to run from. */
  scare(world: World, px: number, py: number, out: Heat): void {
    const { tiles } = this;
    const { w, lava } = world;
    if (tiles.length < FEW) {
      let near = false;
      for (let k = 0; k < tiles.length && !near; k++) near = Math.abs((tiles[k] % w) - px) < REACH + 2 && Math.abs(((tiles[k] / w) | 0) - py) < REACH + 2;
      if (!near) return;
    }
    const least = LAVA.safe * 255;
    const x1 = Math.min(w - 1, Math.floor(px) + REACH);
    const y1 = Math.min(world.h - 1, Math.floor(py) + REACH);
    for (let y = Math.max(0, Math.floor(py) - REACH); y <= y1; y++) {
      for (let x = Math.max(0, Math.floor(px) - REACH); x <= x1; x++) {
        if (lava[y * w + x] <= least) continue;
        const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
        if (d >= out.fireAt) continue;
        out.fireAt = d;
        out.fireX = x + 0.5;
        out.fireY = y + 0.5;
        out.dragon = DREAD.lava;
      }
    }
  }

  /** What has set becomes land, a whole batch at a time. */
  private settle(s: Sim): void {
    const { world, land } = s;
    for (const i of this.setting) {
      // Fresh lava has run over it in the meantime: it all sets together, later.
      if (this.places[i] !== 0 || this.amount[i] === 0) continue;
      if (world.isDeep(i)) {
        this.clean(i);
        continue;
      }
      const id = world.building[i];
      if (id !== 0) s.buildings.erase(s, id, true);
      land.lay(i, world.height[i] + this.amount[i]);
      land.paint(i, BIOME.basalt);
      world.grass[i] = world.ash[i] = 0;
      // Still hot for a long time.
      world.scorch[i] = 235;
      this.basalt.stone(i, s.tick);
      this.clean(i);
    }
    this.setting.length = 0;
    this.laid = true;
    this.version++;
    land.refresh(s);
  }

  private clean(i: number): void {
    this.amount[i] = this.heat[i] = 0;
    this.world.lava[i] = 0;
    this.world.touch(i);
  }

  private drop(k: number): void {
    const { tiles, places } = this;
    const last = tiles.length - 1;
    places[tiles[k]] = 0;
    if (k !== last) {
      tiles[k] = tiles[last];
      places[tiles[k]] = k + 1;
    }
    tiles.length = last;
  }
}

/** Steeper is much more inviting, no slope is quite even, and lava follows lava: that keeps streams narrow and lets them wander. */
const pull = (drop: number, x: number, y: number, heat: number): number => drop * drop * drop * (0.15 + 1.7 * hash01(x, y, 1187)) * (heat > LAVA.crust ? 3.2 : 1);
