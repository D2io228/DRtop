import { DIKES, BIOMES, HYDRO, SEA, TERRAFORM, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { climateFertility, deriveBiome } from '../world/Biomes';
import { lakeName } from '../world/Names';
import { DX, DY } from '../world/World';
import type { WorldKit } from '../world/WorldGen';
import { EARTH, Landslide } from './Landslide';
import { besideSea, drown } from './Shores';
import { clearTree, isTall, uproot } from './Trees';

/** Ground on which no forest stays standing when it rises. */
const BARREN = Uint8Array.from(BIOMES, (b) => (b.key === 'mountains' || b.key === 'peaks' || b.key === 'crater' || b.key === 'basalt' ? 1 : 0));

/** Marks of a tile: wanted as water by the player; height changed since the last look. */
const POURED = 1;
const SHAPED = 2;
/** Mask: tiles worked on between two chances to pause. */
const SLICE = 8191;

/**
 * The only way to change the land of a living world. Runs on real time, so the player can shape a
 * paused world too. An edit shows at once (water, biomes, shores); loose earth then slides until
 * it rests, and after a short pause rivers, lakes and climate are worked out again in slices.
 */
export class Terraform {
  /** Edited tiles, max exclusive. */
  private x0 = Infinity;
  private y0 = Infinity;
  private x1 = -1;
  private y1 = -1;
  private readonly marks: Uint8Array;
  private readonly former: Uint8Array;
  private readonly queue: Int32Array;
  private readonly landslide: Landslide;
  /** Milliseconds until the waters are worked out again; negative = nothing to do. */
  private waitMs = -1;
  private job: Generator<number> | null = null;
  /** Somebody has shaped the land on purpose since the rivers were last compared (`planet/Meanders`). */
  shaped = false;
  /** Earth that goes into the sea pushes its water away: tile, and height units (`planet/Hydrosphere`). */
  pushed: (i: number, by: number) => void = () => undefined;
  /** The new rivers are not in the world yet: the job can still be thrown away. */
  private draining = false;
  /** The job is one of nature's, and another one is due after it. */
  private natural = false;
  private again = false;
  /** Ticks since somebody has asked for one that can wait; 0 = nobody has. */
  private owed = 0;

  constructor(private readonly kit: WorldKit) {
    const { size } = kit.world;
    this.queue = new Int32Array(size);
    this.marks = new Uint8Array(size);
    this.former = new Uint8Array(size);
    this.landslide = new Landslide(kit.world, (i) => this.mark(i));
  }

  /** Something is still moving or being worked out. */
  get busy(): boolean {
    return this.landslide.active || this.waitMs >= 0 || this.natural || this.job !== null || this.x1 > 0;
  }

  /** Sets the height of a tile. Loose earth starts to slide; `earth` says how steep it may stand. */
  shape(i: number, height: number, earth: number = EARTH.same): void {
    this.shaped = true;
    this.wear(i, height);
    if (this.kit.world.water[i] === WATER.ocean) this.pushed(i, Math.min(SEA, height) - this.kit.world.height[i]);
    this.kit.world.height[i] = Math.min(TERRAFORM.highest, Math.max(TERRAFORM.lowest, height));
    this.marks[i] = 0;
    this.landslide.loosen(i, earth);
    this.mark(i);
    this.schedule(HYDRO.debounceMs);
  }

  /** The same for land that grows for a long time in many small steps: nothing slides, and the waters wait for `recount`. */
  lay(i: number, height: number): void {
    const { world } = this.kit;
    // Earth that comes down into a river dams it up (`physics/Dams`). Lava does not let itself be washed away.
    if (world.water[i] === WATER.river && height > world.height[i] && world.lava[i] === 0 && !world.heaps.has(i)) world.heaps.set(i, world.height[i]);
    this.wear(i, height);
    world.height[i] = Math.min(TERRAFORM.highest, Math.max(TERRAFORM.lowest, height));
    this.marks[i] = 0;
    this.mark(i);
  }

  /** The same for what takes centuries: only what comes out of the water or goes under is looked at before the next recount. */
  settle(i: number, height: number): void {
    const { world } = this.kit;
    const to = Math.min(TERRAFORM.highest, Math.max(TERRAFORM.lowest, height));
    const kind = world.water[i];
    world.height[i] = to;
    if (kind === WATER.ocean ? to >= SEA : kind === WATER.lake ? to >= world.level[i] - 1e-4 : to < SEA && besideSea(world, i)) {
      this.marks[i] = 0;
      this.mark(i);
    } else if (kind === WATER.none || kind === WATER.river) world.level[i] = to;
  }

  /** What takes earth away takes it from the dike first. */
  private wear(i: number, height: number): void {
    const { bank, height: before } = this.kit.world;
    if (bank[i] > 0 && height < before[i]) bank[i] = Math.max(0, bank[i] - Math.ceil(((before[i] - height) / DIKES.most) * 255));
  }

  /**
   * Rivers, lakes, climate and coasts follow what nature has done. She takes her time: a slice of it per tick, so that
   * the same world always comes out. What a player has begun meanwhile goes first.
   */
  recount(): void {
    if (this.waitMs >= 0 || (this.job && !this.natural)) return;
    this.natural = this.again = true;
    this.owed = 0;
  }

  /** The same for what does not have to be right at once: a few such wishes are met together. */
  owe(): void {
    if (this.owed === 0) this.owed = 1;
  }

  /** Once per tick: a slice of what nature has asked for. */
  work(s: Sim): void {
    if (this.owed > 0 && ++this.owed > TERRAFORM.waits && !this.busy) this.recount();
    if (!this.natural) return;
    if (!this.job) {
      if (this.landslide.active || !this.again) {
        this.natural = this.again;
        return;
      }
      this.again = false;
      this.refresh(s);
      this.job = this.recompute(s);
    }
    for (let k = 0; k < TERRAFORM.slices; k++) {
      if (!this.job.next().done) continue;
      this.job = null;
      this.natural = this.again;
      return;
    }
  }

  /** Below sea level this tile holds water, connected to the sea or not. */
  pour(i: number): void {
    this.marks[i] |= POURED;
  }

  /** Paints a biome over the climate; 0 lets the climate decide again. */
  paint(i: number, biome: number): void {
    const { world } = this.kit;
    if (world.spring[i] !== 0 && biome !== 0) {
      world.spring[i] = 0;
      this.schedule(HYDRO.debounceMs);
    }
    if (world.biomeOverride[i] === biome) return;
    world.biomeOverride[i] = biome;
    this.mark(i);
  }

  /** Water will spring up here. */
  spring(i: number): void {
    this.kit.world.spring[i] = 1;
    this.schedule(TERRAFORM.springMs);
  }

  /** Once per frame, whether or not time runs in the world. */
  update(s: Sim, dtMs: number): void {
    if (this.landslide.active) this.landslide.update(s, dtMs);
    this.refresh(s);
    if (this.waitMs >= 0 && !this.landslide.active) {
      this.waitMs -= dtMs;
      if (this.waitMs < 0) this.job = this.recompute(s);
    }
    if (!this.job || this.natural) return;
    const end = performance.now() + HYDRO.sliceMs;
    do {
      if (!this.job.next().done) continue;
      this.job = null;
      return;
    } while (performance.now() < end);
  }

  /** Works everything off at once: before time leaps ahead, and in tests. */
  finish(s: Sim): void {
    if (this.owed > 0) this.recount();
    while (this.busy) {
      this.update(s, 50);
      this.work(s);
    }
  }

  private schedule(ms: number): void {
    // While springs and shores are drawn, the last one decides when the water starts to run.
    this.waitMs = ms;
    if (this.draining) this.job = null;
    this.draining = this.natural = this.again = false;
  }

  private mark(i: number): void {
    const { w } = this.kit.world;
    const x = i % w;
    const y = (i / w) | 0;
    this.x0 = Math.min(this.x0, x);
    this.y0 = Math.min(this.y0, y);
    this.x1 = Math.max(this.x1, x + 1);
    this.y1 = Math.max(this.y1, y + 1);
    this.marks[i] |= SHAPED;
  }

  /**
   * Water, biomes and everything that stands on the edited tiles follow the new heights. Runs every
   * frame by itself; powers call it when they go on working on ground they have just made.
   */
  refresh(s: Sim): void {
    if (this.x1 <= 0) return;
    const { world, climate } = this.kit;
    const { w, h, water, height, level, temperature } = world;
    const { x0, y0, x1, y1 } = this;
    this.x0 = this.y0 = Infinity;
    this.x1 = this.y1 = -1;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x;
        temperature[i] = climate.temperatureAt(i);
        const kind = water[i];
        if (kind === WATER.ocean) {
          if (height[i] >= SEA) this.dry(i);
        } else if (kind === WATER.lake) {
          if (height[i] >= level[i] - 1e-4) this.dry(i);
        } else {
          level[i] = height[i];
          if ((this.marks[i] & SHAPED) !== 0) this.seep(s, i);
        }
        this.marks[i] &= ~SHAPED;
      }
    }
    const margin = 3;
    const bx1 = Math.min(w, x1 + margin);
    const by1 = Math.min(h, y1 + margin);
    for (let y = Math.max(0, y0 - margin); y < by1; y++) {
      for (let x = Math.max(0, x0 - margin); x < bx1; x++) {
        const i = y * w + x;
        deriveBiome(world, i);
        if (BARREN[world.biome[i]] === 1 && isTall(world, i)) uproot(s, i, x, y, s.rng.chance(0.5) ? 1 : -1, 'slide');
      }
    }
    s.buildings.shaken(s, x0, y0, x1, y1);
    world.touchRect(x0, y0, x1, y1);
  }

  /** Sea and lakes run into a tile that has sunk below their surface. */
  private seep(s: Sim, i: number): void {
    const { world } = this.kit;
    const { w, water, height, level, landmass } = world;
    const x = i % w;
    let from = -1;
    for (let d = 0; d < 8; d += 2) {
      const nx = x + DX[d];
      const j = i + DY[d] * w + DX[d];
      if (nx < 0 || nx >= w || j < 0 || j >= world.size) continue;
      const below = level[j] - height[i];
      if (water[j] === WATER.ocean ? below > 0 : water[j] === WATER.lake && water[i] === WATER.none && below > HYDRO.lakeMinDepth) {
        from = j;
        if (water[j] === WATER.ocean) break;
      }
    }
    if (from >= 0) this.flood(s, i, water[from], level[from], landmass[from]);
    else if ((this.marks[i] & POURED) !== 0 && height[i] < SEA) {
      world.lakes.push({ name: '', tiles: 1, x, y: (i / w) | 0 });
      this.flood(s, i, WATER.lake, SEA, -world.lakes.length);
    }
  }

  /** The sea fills whatever lies below it. A lake only takes the tile: how far it goes is for the rivers to say. */
  private flood(s: Sim, start: number, kind: number, surface: number, id: number): void {
    const { world } = this.kit;
    const { w, water, height, level, landmass } = world;
    const { queue } = this;
    const limit = kind === WATER.ocean ? TERRAFORM.breach : 1;
    let tail = 0;
    const add = (i: number): void => {
      if (height[i] >= surface || world.isDeep(i) || tail >= limit) return;
      water[i] = kind;
      level[i] = surface;
      landmass[i] = id;
      drown(s, i);
      world.touch(i);
      queue[tail++] = i;
    };
    add(start);
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      this.mark(i);
      const x = i % w;
      if (x > 0) add(i - 1);
      if (x < w - 1) add(i + 1);
      if (i >= w) add(i - w);
      if (i < world.size - w) add(i + w);
    }
  }

  /** Land rises out of the water. It belongs to the land beside it until everything is counted anew. */
  private dry(i: number): void {
    const { world } = this.kit;
    const { w, landmass } = world;
    const x = i % w;
    let id = 0;
    for (let d = 0; d < 8 && id === 0; d += 2) {
      const nx = x + DX[d];
      const j = i + DY[d] * w + DX[d];
      if (nx >= 0 && nx < w && j >= 0 && j < world.size && landmass[j] > 0) id = landmass[j];
    }
    if (id === 0) {
      world.landmassTiles.push(1);
      id = world.landmassTiles.length;
    }
    world.water[i] = WATER.none;
    world.level[i] = world.height[i];
    landmass[i] = id;
    this.settleLand(i);
  }

  private settleLand(i: number): void {
    const { world } = this.kit;
    world.fish[i] = 0;
    deriveBiome(world, i);
    world.fertility[i] = climateFertility(world, i);
    world.grass[i] = world.grassLimit(i) * TERRAFORM.pioneerGrass;
    world.touch(i);
  }

  /** Rivers, lakes, climate, biomes and coasts of the whole map, a few milliseconds per frame. */
  private *recompute(s: Sim): Generator<number> {
    const { world, hydrology, climate, landmass } = this.kit;
    const { former } = this;
    former.set(world.water);
    this.draining = true;
    yield* hydrology.run('live');
    this.draining = false;
    for (let i = 0; i < world.size; i++) {
      const was = former[i] === WATER.ocean || former[i] === WATER.lake;
      if (world.isDeep(i) !== was) {
        if (was) this.settleLand(i);
        else drown(s, i);
      } else if (world.water[i] === WATER.river && isTall(world, i)) uproot(s, i, i % world.w, (i / world.w) | 0, i % 2 === 0 ? 1 : -1, 'flood');
      else if (world.water[i] === WATER.river && world.treeStage[i] !== 0) clearTree(world, i);
      if ((i & SLICE) === SLICE) yield 0;
    }
    yield* landmass.run();
    this.nameLakes(s);
    yield* climate.derive();
    for (let i = 0; i < world.size; i++) {
      deriveBiome(world, i);
      if ((i & SLICE) === SLICE) yield 0;
    }
    s.animals.paths.forget();
    s.routes.forget();
    s.scheduler.regionEdited({ x0: 0, y0: 0, x1: world.w, y1: world.h });
  }

  private nameLakes(s: Sim): void {
    for (const lake of this.kit.world.lakes) {
      if (lake.name !== '') continue;
      lake.name = lakeName(s.rng);
      if (lake.tiles < TERRAFORM.notable) continue;
      s.events.emit('lake.formed', 2, { name: lake.name, tiles: lake.tiles }, lake.x + 0.5, lake.y + 0.5);
    }
  }
}
