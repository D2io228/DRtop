import { BIOMES, CHUNK, EARTH, RELIEF, ROAD, STAGE, TICKS_PER_YEAR, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { MASS, SWIMS } from '../sim/Kinds';
import { climateFertility, deriveBiome } from '../world/Biomes';
import { DX, DY, NO_FLOW, type World } from '../world/World';

/** Ground that feet can press and rain can soften. */
const SOFT = Uint8Array.from(BIOMES, ({ material }) => (material === 'grass' || material === 'soil' ? 1 : 0));

/** Share of the water that pressed ground still lets in. */
export const drinks = (world: World, i: number): number => 1 - (EARTH.sheds * world.packed[i]) / 255;

/** Trodden ground that is soaked turns to mud, and holds on to it for a while. */
export function soften(world: World, i: number): void {
  const { mud, soak } = world;
  const now = soak[i] > (mud[i] !== 0 ? EARTH.mud.until : EARTH.mud.from) && SOFT[world.biome[i]] === 1 && (world.packed[i] >= EARTH.mud.trodden || world.road[i] === ROAD.path) ? 1 : 0;
  if (now === mud[i]) return;
  mud[i] = now;
  world.touchGrass(i);
}

/** How far a place lies below the land around it, in height units. */
function lowness({ height, w, h }: World, x: number, y: number): number {
  const { reach } = EARTH.bog;
  if (x < reach || y < reach || x >= w - reach || y >= h - reach) return 0;
  const i = y * w + x;
  return (height[i - reach] + height[i + reach] + height[i - reach * w] + height[i + reach * w]) / 4 - height[i];
}

/** The ground under all that lives: pressed by feet, loosened by roots, leached by rain, and drowned from below. */
export class Earth implements System {
  readonly id = 'earth';
  readonly every = EARTH.every;
  /** Years each block of CHUNK tiles was looked at last. */
  private seen = new Float64Array(0);
  private turn = 0;

  init({ world }: Sim): void {
    this.seen = new Float64Array(world.chunksX * world.chunksY);
    this.turn = 0;
  }

  tick(s: Sim): void {
    this.press(s);
    const block = this.turn++ % this.seen.length;
    const year = s.tick / TICKS_PER_YEAR;
    this.age(s, block, Math.min(RELIEF.most, year - this.seen[block]));
    this.seen[block] = year;
  }

  /** Prints of everybody who is on foot. */
  private press({ world, animals: { pool } }: Sim): void {
    const { count, alive, state, x, y, species } = pool;
    const { packed, w } = world;
    for (let i = this.turn % EARTH.herd; i < count; i += EARTH.herd) {
      if (alive[i] === 0 || state[i] > STATE.indoors || SWIMS[species[i]] === 1) continue;
      const at = Math.floor(y[i]) * w + Math.floor(x[i]);
      if (world.water[at] === WATER.none && SOFT[world.biome[at]] === 1) packed[at] = Math.min(255, packed[at] + MASS[species[i]] * EARTH.prints + 0.5);
    }
  }

  /** One block lives through so many years. */
  private age(s: Sim, block: number, years: number): void {
    const { world } = s;
    const { w, h, water, packed, treeStage, grass, height, fertility, moisture, flowDir, biome, bog } = world;
    const x0 = Math.max(1, (block % world.chunksX) * CHUNK);
    const y0 = Math.max(1, ((block / world.chunksX) | 0) * CHUNK);
    const x1 = Math.min(w - 1, x0 + CHUNK);
    const y1 = Math.min(h - 1, y0 + CHUNK);
    const { bog: B } = EARTH;
    // Which tiles have their turn changes from one look at a block to the next.
    const pass = Math.floor(this.turn / this.seen.length);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x;
        if (water[i] !== WATER.none) continue;
        const wood = treeStage[i] >= STAGE.mature && treeStage[i] <= STAGE.old;
        // Fractions of a step fall to one tile or the other, by turns.
        const part = ((x * 7 + y * 13 + pass * 5) & 15) / 16;
        if (packed[i] > 0) packed[i] = Math.max(0, packed[i] - Math.floor((EARTH.loosens + (wood ? EARTH.roots : 0)) * years + part));
        const { [i]: way } = flowDir;
        if (way !== NO_FLOW && SOFT[biome[i]] === 1) {
          const to = i + DX[way] + DY[way] * w;
          const fall = height[i] - height[to];
          if (fall > 0.001 && fertility[i] > 0.02) {
            const held = Math.min(0.97, (EARTH.held[0] * grass[i]) / 255 + (wood ? EARTH.held[1] : 0));
            const lost = Math.min(fertility[i] * 0.3, EARTH.leach * fall * moisture[i] * (1 - held) * fertility[i] * (1 + packed[i] / 255) * years);
            fertility[i] -= lost;
            if (water[to] === WATER.none) fertility[to] = Math.min(1, fertility[to] + lost * EARTH.arrives);
          }
        }
        if (((x + y + pass) & 3) !== 0) continue;
        if (grass[i] > 40 || wood) {
          const lacks = climateFertility(world, i) - fertility[i];
          if (lacks > 0.01) fertility[i] += lacks * Math.min(1, EARTH.humus * years * 4 * (wood ? 1.6 : grass[i] / 255));
        }
        if (bog[i] === 0 && moisture[i] < B.damp) continue;
        const fill = world.groundAt(i) + lowness(world, x, y) * B.basin;
        if (bog[i] === 0 && fill <= B.from) continue;
        const flat = Math.abs(height[i - 1] - height[i + 1]) + Math.abs(height[i - w] - height[i + w]) < B.flat;
        const wants = flat ? Math.min(B.most, Math.max(0, (fill - B.from) / (1 - B.from)) * B.most * 1.6) : 0;
        const step = Math.max(-1, Math.min(1, (wants - bog[i]) / 8)) * B.perYear * 4 * years;
        const next = Math.max(0, Math.min(B.most, Math.round(bog[i] + step + (part - 0.5) * 0.9)));
        if (next === bog[i]) continue;
        moisture[i] = Math.max(0, Math.min(1, moisture[i] + (next - bog[i]) / 255));
        bog[i] = next;
        if (world.building[i] === 0 && world.field[i] === 0) deriveBiome(world, i);
      }
    }
  }
}
