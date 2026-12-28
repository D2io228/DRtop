import { BIOMES, CROP, CROP_STAGES, FIRE, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, TREE, TREES, WARMTH, WATER, MIST } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { DX, DY, type World } from '../world/World';
import { setTree } from './Trees';

/** Lengths of the D8 steps, to weigh diagonal neighbors and to normalize the wind. */
const STEP = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];

/** One connected fire. */
export interface Blaze {
  id: number;
  /** Tiles burnt so far and burning right now. */
  tiles: number;
  burning: number;
  /** Center of everything it burnt. */
  sumX: number;
  sumY: number;
  announced: boolean;
  /** Merged into another blaze. */
  into: Blaze | null;
}

/** The fire that this one has become a part of. */
function root(blaze: Blaze): Blaze {
  let b = blaze;
  while (b.into) b = b.into;
  return b;
}

/**
 * Cellular automaton over a list of burning tiles (section 5.10). Each run every burning tile
 * tries its eight neighbors; fuel, moisture, season, wind and slope decide.
 */
export class Fire implements System {
  readonly id = 'fire';
  readonly every = FIRE.every;
  /** Burning tiles, unordered. */
  readonly tiles: number[] = [];
  /** Since the world began. */
  burnt = 0;
  largest = 0;
  private readonly blazes = new Map<number, Blaze>();
  /** Blaze of each entry in `tiles`. */
  private readonly owners: Blaze[] = [];
  /** Place of each tile of the world in `tiles`, plus 1. */
  private places = new Int32Array(0);
  private nextId = 1;
  /** The wind over the tile that is looked at. */
  private readonly draft: Push = { x: 0, y: 0 };

  init(): void {
    this.tiles.length = 0;
    this.owners.length = 0;
    this.places.fill(0);
    this.blazes.clear();
    this.burnt = 0;
    this.largest = 0;
  }

  /** How well a tile burns, 0 = not at all. Season and wind come on top. */
  flammability(world: World, i: number): number {
    if (world.water[i] !== WATER.none || world.fire[i] !== 0 || world.ash[i] > 0 || world.lava[i] !== 0 || world.wet[i] > FIRE.soaked) return 0;
    const stage = world.treeStage[i];
    const wood = stage === STAGE.none || stage === STAGE.charred ? 0 : TREES[world.treeSpecies[i]].fuel * (stage === STAGE.sapling ? 0.5 : 1);
    const grass = world.grass[i];
    const built = world.timber[i] / 255;
    const straw = world.crop[i] >= CROP_STAGES[2] ? 0.6 : 0;
    const cover = Math.max(wood, built, straw, grass >= FIRE.minGrass && world.solid[i] === 0 ? 0.35 + (0.4 * grass) / 255 : 0);
    if (cover === 0) return 0;
    const ground = BIOMES[world.biome[i]].flammable;
    return cover * Math.max(ground, wood * 0.25, built * 0.6) * (1 - FIRE.moisture * world.moistureAt(i));
  }

  /** Sets a tile on fire if anything there can burn. Returns true on success. */
  ignite(s: Sim, i: number, blaze?: Blaze): boolean {
    const { world } = s;
    if (this.flammability(world, i) <= 0) return false;
    const stage = world.treeStage[i];
    const wood = stage === STAGE.none ? 0 : TREES[world.treeSpecies[i]].fuel * (stage === STAGE.sapling ? 0.35 : 1);
    world.fire[i] = 40;
    world.fuel[i] = Math.min(255, Math.round((FIRE.grassFuel + FIRE.treeFuel * Math.max(wood, (world.timber[i] / 255) * FIRE.houseFuel)) * s.rng.range(0.85, 1.2)));
    const owner = blaze ? root(blaze) : this.open();
    if (this.places.length !== world.fire.length) this.places = new Int32Array(world.fire.length);
    const x = i % world.w;
    const y = (i / world.w) | 0;
    owner.tiles++;
    owner.burning++;
    owner.sumX += x;
    owner.sumY += y;
    this.places[i] = this.tiles.push(i);
    this.owners.push(owner);
    this.burnt++;
    if (!blaze) s.effects.sound('ignite', x + 0.5, y + 0.5);
    if (!owner.announced && owner.tiles > FIRE.wildfire) {
      owner.announced = true;
      s.events.emit('fire.started', 2, { tiles: owner.tiles }, owner.sumX / owner.tiles, owner.sumY / owner.tiles);
    }
    return true;
  }

  /** Sets a tile on fire as part of `blaze`, if that still burns. Returns the fire that whoever does it goes on with. */
  feed(s: Sim, i: number, blaze: Blaze | null): Blaze | null {
    const whole = blaze ? root(blaze) : null;
    if (!this.ignite(s, i, whole && whole.burning > 0 ? whole : undefined)) return whole;
    return this.owners[this.owners.length - 1];
  }

  tick(s: Sim): void {
    const { world, rng } = s;
    const season = FIRE.season[Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON)];
    // Backwards: finished tiles are replaced by the last one; new ones wait for the next run.
    for (let k = this.tiles.length - 1; k >= 0; k--) {
      const i = this.tiles[k];
      const fuel = world.fuel[i];
      if (world.fire[i] === 0) {
        this.drop(s, k);
        continue;
      }
      if (fuel <= 1 || rng.float() < FIRE.dieOut * (1 + 3 * world.moistureAt(i))) {
        this.burnOut(s, i);
        this.drop(s, k);
        continue;
      }
      world.fuel[i] = fuel - 1;
      // Flames rise quickly and sink with the last of the fuel.
      world.fire[i] = fuel < 12 ? 40 + fuel * 14 : Math.min(255, FIRE.glow[0] + fuel * FIRE.glow[1], world.fire[i] + 20);
      if (world.building[i] !== 0) s.buildings.scorch(s, world.building[i]);
      this.spread(s, i, this.owners[k], season);
    }
    for (const blaze of this.blazes.values()) if (blaze.burning >= FIRE.whirl.from && rng.float() < FIRE.whirl.chance) this.turn(s, blaze);
  }

  /** So much hot air rises that what streams in from all sides begins to turn: a whirl of flames that wanders off. */
  private turn(s: Sim, blaze: Blaze): void {
    const { rng, world, tornadoes } = s;
    if (tornadoes.list.some(({ hot }) => hot)) return;
    for (let n = 0; n < 24; n++) {
      const k = rng.int(0, this.tiles.length - 1);
      if (root(this.owners[k]) !== blaze) continue;
      const { [k]: i } = this.tiles;
      tornadoes.call(s, (i % world.w) + 0.5, Math.floor(i / world.w) + 0.5, rng.range(FIRE.whirl.size[0], FIRE.whirl.size[1]), true);
      return;
    }
  }

  private spread(s: Sim, i: number, blaze: Blaze, season: number): void {
    const { world, rng, planet: { warmth } } = s;
    const { w, height } = world;
    const x = i % w;
    const y = (i / w) | 0;
    const glow = FIRE.spread * season * (world.fire[i] / 255);
    const { draft } = this;
    const force = s.air.at(x + 0.5, y + 0.5, draft);
    const heat = glow * (1 - MIST.damps * s.planet.mist.at(x, y));
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!world.inside(nx, ny)) continue;
      const j = ny * w + nx;
      if (world.fire[j] !== 0) {
        if (this.blazes.size > 1) this.meet(j, blaze);
        continue;
      }
      const burns = this.flammability(world, j);
      if (burns === 0) continue;
      const along = (DX[d] * draft.x + DY[d] * draft.y) / STEP[d];
      const slope = Math.max(FIRE.slopes[0], Math.min(FIRE.slopes[1], Math.exp(((height[j] - height[i]) / STEP[d]) * FIRE.climbs)));
      // Ground that is warmer than the air has dried what stands on it.
      const parched = Math.max(0.6, Math.min(1.6, 1 + warmth.lag(s, j) * WARMTH.dries));
      const p = ((heat * burns * parched) / STEP[d]) * Math.max(0.05, 1 + FIRE.wind * along) * slope;
      if (rng.float() < p) this.ignite(s, j, blaze);
    }
    if (world.treeStage[i] !== STAGE.none && rng.float() < FIRE.ember * force) {
      // The harder it blows, the farther they fly.
      const far = (rng.range(FIRE.emberRange[0], FIRE.emberRange[1]) * (FIRE.emberLift[0] + force * FIRE.emberLift[1]) * (1 + Math.min(1.4, root(blaze).burning / FIRE.lifts))) / force;
      const tx = x + 0.5 + draft.x * far + rng.range(-0.8, 0.8);
      const ty = y + 0.5 + draft.y * far + rng.range(-0.8, 0.8);
      const j = world.at(tx, ty);
      s.effects.burst('embers', x + 0.5, y + 0.5, 1, 1, draft.x * far, draft.y * far);
      if (j >= 0) this.ignite(s, j, blaze);
    }
  }

  /** The tile has burnt down: charred trunk, ash, no grass. */
  private burnOut({ world }: Sim, i: number): void {
    world.fire[i] = 0;
    world.fuel[i] = 0;
    world.grass[i] = 0;
    world.ash[i] = 255;
    world.timber[i] >>= 1;
    if (world.crop[i] > CROP.none) world.crop[i] = CROP.tilled;
    const stage = world.treeStage[i];
    if (stage !== STAGE.none) {
      const species = world.treeSpecies[i];
      const gone = stage === STAGE.sapling || stage === STAGE.log || species === TREE.berry;
      setTree(world, i, species, gone ? STAGE.none : STAGE.charred);
    }
    world.touch(i);
  }

  /** Rain, water or earth on the flames. Half-burnt ground keeps a thin layer of ash. */
  extinguish(s: Sim, i: number): void {
    const { world } = s;
    if (world.fire[i] === 0) return;
    if (world.fuel[i] < FIRE.grassFuel) {
      this.burnOut(s, i);
      return;
    }
    world.fire[i] = 0;
    world.fuel[i] = 0;
    world.ash[i] = 90;
    world.touch(i);
  }

  /** Removes entry k of the active list; the last tile of a blaze ends it. */
  private drop(s: Sim, k: number): void {
    const blaze = root(this.owners[k]);
    const last = this.tiles.length - 1;
    const { places, tiles } = this;
    if (places[tiles[k]] === k + 1) places[tiles[k]] = 0;
    if (places[tiles[last]] === last + 1) places[tiles[last]] = k + 1;
    tiles[k] = tiles[last];
    this.owners[k] = this.owners[last];
    this.tiles.length = last;
    this.owners.length = last;
    if (--blaze.burning > 0) return;
    this.blazes.delete(blaze.id);
    this.largest = Math.max(this.largest, blaze.tiles);
    if (blaze.announced) {
      s.events.emit('fire.ended', 2, { tiles: blaze.tiles }, blaze.sumX / blaze.tiles, blaze.sumY / blaze.tiles);
    }
  }

  /** A new fire, for everything one cause sets alight. */
  open(): Blaze {
    const blaze: Blaze = { id: this.nextId++, tiles: 0, burning: 0, sumX: 0, sumY: 0, announced: false, into: null };
    this.blazes.set(blaze.id, blaze);
    return blaze;
  }

  /** Two fires touch: they are one from now on. */
  private meet(j: number, blaze: Blaze): void {
    const one = root(blaze);
    const other = root(this.owners[this.places[j] - 1] ?? blaze);
    if (other === one) return;
    const [big, small] = other.tiles > one.tiles ? [other, one] : [one, other];
    big.tiles += small.tiles;
    big.burning += small.burning;
    big.sumX += small.sumX;
    big.sumY += small.sumY;
    big.announced ||= small.announced;
    small.into = big;
    this.blazes.delete(small.id);
  }
}
