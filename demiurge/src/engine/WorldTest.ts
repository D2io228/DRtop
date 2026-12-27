import { TICKS_PER_SEASON, TICKS_PER_YEAR, WORLD_TEST } from './config';
import type { WorldParams } from '../world/World';
import { WorldGen, type WorldKit } from '../world/WorldGen';
import type { ForwardJob } from './FastForward';
import { parseSeed, type Seed } from './Seed';
import { Sim, type SimHooks } from './Sim';
import { t } from './strings';
import { defaultParams } from './WorldFlow';

/** Lets a series of fresh default worlds live for some years each and judges every one of them. */
export abstract class WorldTest<Result> implements ForwardJob {
  readonly results: Result[] = [];
  private gen: WorldGen | null = null;
  private sim: Sim | null = null;
  private index = 0;

  constructor(
    private readonly seeds: readonly string[],
    protected readonly years: number,
    private readonly hooks: SimHooks,
    /** After every world. */
    private readonly onResult: (result: Result) => void,
    private readonly onEnd: (ms: number, cancelled: boolean) => void,
  ) {}

  /** What the worlds of this series are like. */
  protected params(seed: Seed): WorldParams {
    return defaultParams(seed);
  }

  /** A new world is ready; its first tick comes next. */
  protected abstract open(sim: Sim): void;
  /** Once per season. */
  protected abstract sample(sim: Sim): void;
  protected abstract close(sim: Sim, seed: string): Result;
  /** After every tick, for those who want to look more closely. */
  protected watch(_: Sim): void {}

  get progress(): number {
    const ticks = this.sim?.tick ?? 0;
    return (this.index + ticks / (this.years * TICKS_PER_YEAR)) / this.seeds.length;
  }

  get note(): string {
    const { seeds, index, sim, years } = this;
    const seed = seeds[Math.min(index, seeds.length - 1)];
    if (!sim) return t('worldtest.building', { n: index + 1, of: seeds.length, seed });
    return t('worldtest.living', { n: index + 1, of: seeds.length, seed, year: Math.floor(sim.tick / TICKS_PER_YEAR), years });
  }

  step(): boolean {
    if (this.sim) return this.live(this.sim);
    const seed = parseSeed(this.seeds[this.index]);
    if (!seed) return true;
    this.gen ??= new WorldGen(this.params(seed));
    this.gen.advance(WORLD_TEST.buildSliceMs);
    if (this.gen.kit) this.begin(this.gen.finish());
    return false;
  }

  private begin(kit: WorldKit): void {
    this.gen = null;
    const sim = new Sim(kit, this.hooks);
    sim.effects.muted = true;
    sim.begin();
    this.sim = sim;
    this.open(sim);
  }

  private live(sim: Sim): boolean {
    sim.step();
    this.watch(sim);
    if (sim.tick % TICKS_PER_SEASON === 0) this.sample(sim);
    if (sim.tick < this.years * TICKS_PER_YEAR) return false;
    const result = this.close(sim, this.seeds[this.index]);
    this.results.push(result);
    this.onResult(result);
    this.sim = null;
    this.index++;
    return this.index >= this.seeds.length;
  }

  end(ms: number, cancelled: boolean): void {
    this.onEnd(ms, cancelled);
  }
}

/** "eden 1", "eden 2" … */
export const testSeeds = (count: number): string[] => Array.from({ length: count }, (_, n) => `${WORLD_TEST.seedName} ${n + 1}`);
