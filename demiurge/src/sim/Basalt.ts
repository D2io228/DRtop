import { BIOME, LAVA, TICKS_PER_YEAR } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';

/** Basalt that has not weathered yet. Moss and grass take it back in patches that grow, and under them it has become the best of soils. */
export class Basalt {
  /** Its tiles, unordered, and the tick when each of them set. */
  private readonly rock: number[] = [];
  private set = new Int32Array(0);
  /** Counts the runs, to walk through the list in shares. */
  private beat = 0;

  constructor(private readonly world: World) {}

  init(): void {
    this.rock.length = this.beat = 0;
    this.set.fill(0);
  }

  get empty(): boolean {
    return this.rock.length === 0;
  }

  /** Ticks since the stone of a tile set. */
  ageOf(i: number, tick: number): number {
    return this.rock.length === 0 || this.set[i] === 0 ? 0 : tick - this.set[i];
  }

  /** Remembers a tile of fresh basalt, so that it can weather. */
  stone(i: number, tick: number): void {
    // World maps are large; without a volcano nobody needs this.
    if (this.set.length === 0) this.set = new Int32Array(this.world.size);
    if (this.set[i] === 0) this.rock.push(i);
    this.set[i] = Math.max(1, tick);
  }

  /** A share of the list per run: every tile is asked about twice a year. */
  weather(s: Sim): void {
    const { rock, set, world } = this;
    this.beat++;
    const [from, to] = LAVA.weather;
    const share = Math.max(1, Math.ceil((rock.length * LAVA.every) / 300));
    for (let n = 0; n < share && rock.length > 0; n++) {
      const k = (this.beat + n * 7919) % rock.length;
      const i = rock[k];
      if (world.lava[i] !== 0) continue;
      const own = world.biomeOverride[i] === BIOME.basalt && !world.isDeep(i);
      if (own) {
        const x = i % world.w;
        const y = (i / world.w) | 0;
        const patch = 0.75 * drift(x / 4.5, y / 4.5) + 0.25 * hash01(x, y, 1213);
        if ((s.tick - set[i]) / TICKS_PER_YEAR < from + (to - from) * patch) continue;
        s.land.paint(i, 0);
        world.fertility[i] = Math.min(1, world.fertility[i] + LAVA.soil);
      }
      set[i] = 0;
      rock[k] = rock[rock.length - 1];
      rock.length--;
    }
  }
}

/** Soft patches, 0..1, spread over the whole range. */
function drift(x: number, y: number): number {
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  const u = x - gx;
  const v = y - gy;
  const top = hash01(gx, gy, 1201) * (1 - u) + hash01(gx + 1, gy, 1201) * u;
  const bottom = hash01(gx, gy + 1, 1201) * (1 - u) + hash01(gx + 1, gy + 1, 1201) * u;
  return Math.min(1, Math.max(0, (top * (1 - v) + bottom * v - 0.5) * 1.5 + 0.5));
}
