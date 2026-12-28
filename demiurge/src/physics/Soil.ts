import { ROAD, RUNOFF, SOIL, STAGE, WATER, YEAR } from '../engine/config';
import { soften } from '../planet/Earth';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { letsIn } from './Beds';

const { visits: VISITS, frozen: FROZEN, drain: DRAIN } = SOIL;
const SNOW_SOFT = YEAR.snow.soft;

/**
 * The water in the ground. Rain and thaw fill it, slope, roots, warmth and time drain it, and what it cannot take runs
 * off. It decides how high the rivers rise, what grows, and which slope still holds.
 */
export class Soil implements System {
  readonly id = 'soil';
  readonly every = 5;
  private turn = 0;
  /** Where the snowline was when the tiles of each turn were looked at last. */
  private readonly lines = new Float32Array(VISITS);

  init({ world, seasons }: Sim): void {
    this.turn = 0;
    this.lines.fill(seasons.line);
    for (let i = 0; i < world.size; i++) world.soak[i] = usual(world, i);
  }

  /**
   * Rain or melted snow reaches the ground within `ticks`, in steps of `world.soak`. The ground drinks what it can: open,
   * dry ground most of it, rock hardly any, frozen ground nothing. Returns what is left, in the same steps.
   */
  drink(world: World, i: number, water: number, air: number, ticks: number): number {
    const { soak } = world;
    const open = air >= FROZEN[1] ? 1 : air <= FROZEN[0] ? 0 : (air - FROZEN[0]) / (FROZEN[1] - FROZEN[0]);
    const room = 1 - soak[i] / 255;
    const takes = Math.min(water, 255 - soak[i], ticks * SOIL.sip * open * letsIn(world, i) * (SOIL.last + (1 - SOIL.last) * room));
    soak[i] += takes;
    return water - takes;
  }

  /** The same for rain and thaw over a whole valley: what the ground leaves over goes to the river. */
  soakUp(s: Sim, i: number, rain: number, melted: number, air: number, ticks: number): void {
    const water = rain + melted;
    const over = this.drink(s.world, i, water, air, ticks);
    if (over > 0.5) s.waters.send(i, over * RUNOFF.unit, melted / water);
  }

  tick(s: Sim): void {
    const { world, seasons } = s;
    const { size, w, water, temperature, soak, height, treeStage, packed, mud, road } = world;
    this.turn = (this.turn + 1) % VISITS;
    const { swing, line } = seasons;
    const before = this.lines[this.turn];
    this.lines[this.turn] = line;
    const south = size - w;
    for (let i = this.turn; i < size; i += VISITS) {
      if (water[i] !== WATER.none) {
        soak[i] = 255;
        continue;
      }
      const air = temperature[i] + swing;
      // The snow of the winter goes as the snowline climbs.
      const cover = before - temperature[i];
      if (cover > 0 && line < before) {
        const left = line - temperature[i];
        const melted = Math.min(1, cover / SNOW_SOFT) - (left > 0 ? Math.min(1, left / SNOW_SOFT) : 0);
        if (melted > 0) this.soakUp(s, i, 0, melted * SOIL.snow, air, VISITS * this.every);
      }
      const now = soak[i];
      const rest = usual(world, i) * (air > SOIL.mild ? Math.max(SOIL.parched, 1 - (air - SOIL.mild) * SOIL.heat) : 1);
      if (now > rest) {
        const fall = Math.abs(height[i] - height[i > 0 ? i - 1 : i]) + (i < south ? Math.abs(height[i] - height[i + w]) : 0);
        const share = DRAIN[0] + fall * DRAIN[1] + (treeStage[i] >= STAGE.mature ? DRAIN[2] : 0) + (air > 0 ? air * DRAIN[3] : -DRAIN[0]);
        soak[i] = Math.max(rest, now - Math.max(1, (now - rest) * Math.min(SOIL.most, share)));
      } else if (now < rest) soak[i] = Math.min(rest, now + 1 + (rest - now) * SOIL.gain);
      if (packed[i] !== 0 || mud[i] !== 0 || road[i] === ROAD.path) soften(world, i);
    }
  }
}

/** What the climate alone keeps in the ground. */
const usual = (world: World, i: number): number => (world.isDeep(i) ? 255 : world.moisture[i] * SOIL.usual * (1 - world.dry[i] / SOIL.drought));
