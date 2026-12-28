import { BIOME, BIOMES, ICE, STAGE, STUFF, STUFFS, WARMTH, WATER, type StuffId } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';

const { every: EVERY, parts: PARTS } = WARMTH;
/** Ticks between two visits of a tile. */
const SPAN = EVERY * PARTS;
const IS = Object.fromEntries(STUFFS.map((id, i) => [id, i])) as Record<StuffId, number>;
const FOLLOWS = Float32Array.from(STUFFS, (id) => 1 - Math.exp(-SPAN / STUFF[id].holds));
const SUN = Float32Array.from(STUFFS, (id) => STUFF[id].sun);
const LEADS = Float32Array.from(STUFFS, (id) => STUFF[id].leads);
const GROUND = Uint8Array.from(BIOMES, (b) => (b.material === 'sand' ? IS.sand : b.material === 'rock' ? IS.rock : b.material === 'snow' ? IS.snow : IS.soil));

/** What the surface of a tile is made of now. */
export function stuffAt(world: World, i: number, snow: number): number {
  if (world.lava[i] !== 0) return IS.lava;
  if (world.water[i] !== WATER.none) return world.ice[i] >= ICE.bears ? IS.ice : IS.water;
  if (world.glacier[i] > 60) return IS.ice;
  if (snow > 0.5) return IS.snow;
  if (world.building[i] !== 0) return IS.town;
  if (world.ash[i] > 80) return IS.ash;
  if (world.biome[i] === BIOME.basalt) return IS.basalt;
  if (world.treeStage[i] >= STAGE.mature && world.treeStage[i] <= STAGE.old) return IS.wood;
  return GROUND[world.biome[i]];
}

/**
 * The warmth of the ground, tile by tile. Each stuff follows the air at its own pace: sand within days, a lake within
 * a season. Dark stone drinks the sun, snow throws it back. It passes on to the neighbors, and the air above takes
 * some of it on: so shores have mild winters, and the land around a stream of lava has none.
 */
export class Warmth implements System {
  readonly id = 'warmth';
  readonly every = EVERY;
  /** °C of the surface. */
  ground = new Float32Array(0);
  /** Mean difference to the air per cell of `Pressure`, in degrees. */
  over = new Float32Array(0);
  /** False until every tile has been visited once: until then nothing asks. */
  awake = false;
  private sum = new Float32Array(0);
  private count = new Uint16Array(0);
  private part = 0;

  init({ world, planet: { pressure }, seasons }: Sim): void {
    this.ground = new Float32Array(world.size);
    for (let i = 0; i < world.size; i++) this.ground[i] = seasons.airAt(world, i);
    const n = pressure.cols * pressure.rows;
    this.over = new Float32Array(n);
    this.sum = new Float32Array(n);
    this.count = new Uint16Array(n);
    this.part = 0;
    this.awake = false;
  }

  tick(s: Sim): void {
    const { h } = s.world;
    this.rows(s, Math.floor((this.part * h) / PARTS), Math.floor(((this.part + 1) * h) / PARTS));
    this.part = (this.part + 1) % PARTS;
    if (this.part === 0) this.awake = true;
  }

  /** Degrees by which the ground is warmer than the air right now; 0 while nobody knows. */
  lag({ world, seasons }: Sim, i: number): number {
    return this.awake ? this.ground[i] - seasons.airAt(world, i) : 0;
  }

  private rows(s: Sim, from: number, to: number): void {
    const { world, seasons, planet: { pressure } } = s;
    const { w, h, lava, fire } = world;
    const { ground, sum, count } = this;
    const sunny = Math.max(-0.6, Math.min(1, seasons.swing / 9));
    const { cols } = pressure;
    for (let y = from; y < to; y++) {
      const cells = (y >> 3) * cols;
      for (let x = 0, i = y * w; x < w; x++, i++) {
        const air = seasons.airAt(world, i);
        const stuff = stuffAt(world, i, world.isDeep(i) ? 0 : seasons.snowAt(world, i));
        let t = ground[i];
        if (stuff === IS.lava) t = Math.max(t, WARMTH.lava * (0.4 + (0.6 * lava[i]) / 255));
        else {
          let goal = air + SUN[stuff] * sunny;
          if (fire[i] !== 0) goal += (WARMTH.fire * fire[i]) / 255;
          t += (goal - t) * FOLLOWS[stuff];
          const around = (ground[x > 0 ? i - 1 : i] + ground[x < w - 1 ? i + 1 : i] + ground[y > 0 ? i - w : i] + ground[y < h - 1 ? i + w : i]) / 4;
          // Glowing neighbors do not only touch: they shine.
          t += (around - t) * (around - t > WARMTH.shines[0] ? Math.min(0.5, LEADS[stuff] * WARMTH.shines[1]) : LEADS[stuff]);
        }
        ground[i] = t;
        const off = t - air;
        const c = cells + (x >> 3);
        sum[c] += off > WARMTH.most * 3 ? WARMTH.most * 3 : off;
        count[c]++;
        if (off > WARMTH.thaws) this.scorch(s, i, off);
      }
      if ((y & 7) !== 7 && y !== h - 1) continue;
      for (let c = cells; c < cells + cols; c++) {
        this.over[c] = Math.max(-WARMTH.most, Math.min(WARMTH.most, (sum[c] / Math.max(1, count[c])) * WARMTH.breathes));
        sum[c] = count[c] = 0;
      }
    }
  }

  /** Ground that is much warmer than the air: snow melts on it, and wood beside lava begins to burn. */
  private scorch(s: Sim, i: number, off: number): void {
    const { world, rng } = s;
    if (world.drift[i] > 0) world.drift[i] = Math.floor(world.drift[i] * (1 - WARMTH.melts));
    if (off > WARMTH.thaws * 2 && world.swept[i] < 255 && s.seasons.snowAt(world, i) > 0) world.swept[i] = 255;
    if (off > WARMTH.ignites && world.fire[i] === 0 && world.lava[i] === 0 && rng.float() < (off - WARMTH.ignites) * WARMTH.catches) s.fire.ignite(s, i);
  }
}

/** Highest and lowest the surface gets within one day, in °C. */
export function dayOf(s: Sim, i: number): { stuff: StuffId; noon: number; night: number } {
  const { world, seasons, planet: { warmth } } = s;
  const stuff = STUFFS[stuffAt(world, i, world.isDeep(i) ? 0 : seasons.snowAt(world, i))];
  const mean = warmth.awake ? warmth.ground[i] : seasons.airAt(world, i);
  return { stuff, noon: mean + STUFF[stuff].day / 2, night: mean - STUFF[stuff].day / 2 };
}
