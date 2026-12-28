import { ROAD, SEA, SEAS, STRAND, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { DX, DY, NO_FLOW, type World } from '../world/World';
import { letsIn } from './Beds';

const { cell: CELL } = SEAS;

/**
 * Coasts that move. Where the surf is strong, the sea takes sand from beaches and hollows out cliffs; what it has
 * taken comes to rest in calm bays. Rivers bring mud to their mouths and build land into the sea, unless the waves
 * carry it off again. Everything is slow: a life sees little of it, a century a lot.
 */
export class Strand implements System {
  readonly id = 'strand';
  readonly every = STRAND.every;
  /** Tiles the sea has taken so far, and tiles it has given or rivers have built. */
  taken = 0;
  built = 0;
  /** Sand on its way along the coasts, in height units × tiles. */
  sand = 0;
  /** Last tiles of the rivers that reach the sea. */
  private readonly mouths: number[] = [];
  private runs = 0;

  init(): void {
    this.taken = this.built = this.sand = this.runs = 0;
    this.mouths.length = 0;
  }

  tick(s: Sim): void {
    if (this.runs++ % STRAND.mouths === 0) this.search(s.world);
    // One place at a time: whatever changes is painted anew.
    if (this.runs % 3 === 0) this.silt(s);
    else if (this.runs % 3 === 1) this.wear(s);
    else if (this.sand > STRAND.grain) this.rest(s);
  }

  private search(world: World): void {
    const { size, water, flowDir, w } = world;
    this.mouths.length = 0;
    for (let i = 0; i < size; i++) {
      const d = flowDir[i];
      if (water[i] === WATER.river && d !== NO_FLOW && water[i + DY[d] * w + DX[d]] === WATER.ocean) this.mouths.push(i);
    }
  }

  /** A tile of the sea in a cell, right at the water line; -1 = none. */
  private edge(s: Sim, cell: number): number {
    const { world, seas: { cells } } = s;
    const x0 = ((cell % cells.wide) - 1) * CELL;
    const y0 = (Math.floor(cell / cells.wide) - 1) * CELL;
    const from = s.rng.int(0, CELL * CELL - 1);
    for (let k = 0; k < CELL * CELL; k++) {
      const n = (from + k * 5) % (CELL * CELL);
      const x = x0 + (n % CELL);
      const y = y0 + ((n / CELL) | 0);
      if (!world.inside(x, y)) continue;
      const i = y * world.w + x;
      if (world.water[i] === WATER.ocean && beside(world, x, y, WATER.none) >= 0) return i;
    }
    return -1;
  }

  /** The surf takes a bite out of the wildest of a few places. */
  private wear(s: Sim): void {
    const { world, seas, land, rng, effects } = s;
    const { cells, surf } = seas;
    if (seas.wildest < STRAND.eats || cells.count === 0) return;
    let worst = -1;
    for (let k = 0; k < STRAND.looks; k++) {
      const c = cells.list[rng.int(0, cells.count - 1)];
      if (surf[c] > STRAND.eats && (worst < 0 || surf[c] > surf[worst])) worst = c;
    }
    const foot = worst < 0 ? -1 : this.edge(s, worst);
    if (foot < 0) return;
    const i = beside(world, foot % world.w, (foot / world.w) | 0, WATER.none);
    if (i < 0 || world.building[i] !== 0 || world.road[i] >= ROAD.road || world.lava[i] !== 0) return;
    const x = i % world.w;
    const y = (i / world.w) | 0;
    const soft = Math.max(STRAND.rock, Math.min(1, letsIn(world, i)));
    const above = world.height[i] - SEA;
    let bite = STRAND.bite * (surf[worst] - STRAND.eats) * 2 * soft;
    if (above > STRAND.cliff) {
      // A cliff stands until it is hollowed out below. Then a whole piece of it comes down.
      if (!rng.chance(STRAND.breaks * (0.3 + soft))) return;
      bite = STRAND.falls;
      land.lay(foot, Math.min(SEA - 0.001, world.height[foot] + bite * 0.4));
      effects.burst('dust', x + 0.5, y + 0.5, 1.4);
      effects.burst('splash', x + 0.5, y + 0.5, 1.3);
      effects.sound('rocks', x, y, 0.6, 1.05);
      s.things.drop(s, 'boulder', x + 0.5, y + 0.5, 0.5, seas.cells.landX[worst] * -1.5, seas.cells.landY[worst] * -1.5, 1);
    }
    this.sand += bite * 0.6;
    if (above - bite < 0) this.taken++;
    land.lay(i, world.height[i] - bite);
    land.refresh(s);
  }

  /** Sand comes to rest where the water is calm. */
  private rest(s: Sim): void {
    const { world, seas, land, rng } = s;
    const { cells, exposure } = seas;
    for (let k = 0; k < STRAND.looks; k++) {
      const c = cells.list[rng.int(0, cells.count - 1)];
      if ((cells.landX[c] === 0 && cells.landY[c] === 0) || exposure[c] > STRAND.calm) continue;
      const i = this.edge(s, c);
      if (i < 0 || SEA - world.height[i] > STRAND.shoal || this.reserved(world, i)) continue;
      const falls = Math.min(STRAND.grain, this.sand);
      this.sand -= falls;
      this.raise(s, i, falls);
      land.refresh(s);
      return;
    }
  }

  /** A river lays down its mud where it meets the sea and stands still, in a fan before its mouth. */
  private silt(s: Sim): void {
    const { mouths } = this;
    const { world, waters, seas, land, rng } = s;
    if (mouths.length === 0) return;
    // Large rivers more often than brooks.
    let at = mouths[rng.int(0, mouths.length - 1)];
    const other = mouths[rng.int(0, mouths.length - 1)];
    if (world.flow[other] > world.flow[at]) at = other;
    const d = world.flowDir[at];
    if (world.water[at] !== WATER.river || d === NO_FLOW) return;
    const x = (at % world.w) + 0.5;
    const y = ((at / world.w) | 0) + 0.5;
    const wild = seas.exposureAt(x, y);
    const mud = STRAND.mud * Math.min(1, Math.sqrt(world.flow[at] / STRAND.great)) * (waters.depthAt(at) > 0.002 ? STRAND.spate : 1) * Math.max(0, 1 - wild * 2.5);
    if (mud <= 0) return;
    // Part of it is what the river has taken from its bed upstream.
    const extra = s.planet.relief.takeSilt(mud * STRAND.worn);
    const angle = Math.atan2(DY[d], DX[d]) + rng.range(-1.15, 1.15);
    // The nearest place in this direction that is still under water.
    for (let far = 1; far <= STRAND.fan; far += 0.7) {
      const i = world.at(x + Math.cos(angle) * far, y + Math.sin(angle) * far);
      if (i < 0) return;
      if (world.water[i] !== WATER.ocean) continue;
      if (SEA - world.height[i] > STRAND.deep || this.reserved(world, i)) return;
      if (this.raise(s, i, mud + extra)) {
        // The river has to find its way through its own land.
        land.owe();
      }
      land.refresh(s);
      return;
    }
  }

  /** Piers and boats need their water. */
  private reserved(world: World, i: number): boolean {
    const { w } = world;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const j = i + dy * w + dx;
        if (j >= 0 && j < world.size && world.building[j] !== 0) return true;
      }
    }
    return false;
  }

  /** The bottom of the sea rises a little. True if land has come out of the water. */
  private raise(s: Sim, i: number, by: number): boolean {
    const { world, land } = s;
    const to = world.height[i] + by;
    const dry = to >= SEA;
    if (dry) this.built++;
    land.lay(i, dry ? SEA + STRAND.above : to);
    return dry;
  }
}

/** A tile beside another one with this kind of water (or none), or -1. */
function beside({ w, h, water }: World, x: number, y: number, kind: number): number {
  for (let d = 0; d < 8; d += 2) {
    const [nx, ny] = [x + DX[d], y + DY[d]];
    if (nx >= 0 && ny >= 0 && nx < w && ny < h && water[ny * w + nx] === kind) return ny * w + nx;
  }
  return -1;
}
