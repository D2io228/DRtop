import { GEN_SLICE, PRESET_IDS, SLIDERS, WORLD_SIZES } from './config';
import type { DeepTime } from '../world/DeepTime';
import type { WorldParams } from '../world/World';
import { nameFor, WorldGen, worldStats, type WorldKit } from '../world/WorldGen';
import type { ConsoleLog } from './console/ConsoleLog';
import type { Seed } from './Seed';
import { t } from './strings';

export function defaultParams(seed: Seed): WorldParams {
  return {
    seed,
    size: WORLD_SIZES.L,
    kind: 'generated',
    preset: PRESET_IDS[0],
    seaLevel: SLIDERS.seaLevel.initial,
    temperature: SLIDERS.temperature.initial,
    moisture: SLIDERS.moisture.initial,
    mountains: SLIDERS.mountains.initial,
    rivers: SLIDERS.rivers.initial,
  };
}

/** Builds worlds in slices between frames and reports how it went. */
export class WorldFlow {
  /** The world being built, or null. */
  job: WorldGen | null = null;
  name = '';
  private startedMs = 0;
  private sliceMs: number = GEN_SLICE.leastMs;
  private lastMs = 0;

  constructor(
    private readonly log: ConsoleLog,
    /** Last preparations before the curtain rises; returns true when done. */
    private readonly prepare: (kit: WorldKit, budgetMs: number) => boolean,
    private readonly onReady: (kit: WorldKit) => void,
  ) {}

  /** `name` replaces the generated one. */
  begin(params: WorldParams, name = '', ages: DeepTime | null = null): void {
    this.job = new WorldGen(params, false, ages);
    this.name = name === '' ? nameFor(params.seed.value) : name;
    this.startedMs = this.lastMs = performance.now();
    this.sliceMs = GEN_SLICE.leastMs;
  }

  /** One slice per frame, so the page keeps answering. Its length depends on what drawing took. */
  update(): void {
    const { job } = this;
    if (!job) return;
    const now = performance.now();
    const others = now - this.lastMs - this.sliceMs;
    this.lastMs = now;
    this.sliceMs = Math.min(GEN_SLICE.mostMs, Math.max(GEN_SLICE.leastMs, GEN_SLICE.frameMs - others));
    if (!job.kit) {
      job.advance(this.sliceMs);
      return;
    }
    const { kit } = job;
    if (!this.prepare(kit, this.sliceMs)) return;
    this.job = null;
    kit.world.name = this.name;
    this.report(job, kit);
    this.onReady(kit);
  }

  private report(job: WorldGen, kit: WorldKit): void {
    const { params, name } = kit.world;
    const work = job.timings.reduce((sum, s) => sum + s.ms, 0);
    this.log.print(t('gen.done', { name, seed: params.seed.label, size: params.size }), 'info');
    this.log.print(
      t('gen.time', { work: work.toFixed(0), total: (performance.now() - this.startedMs).toFixed(0) }),
    );
    for (const { stage, ms } of job.timings) {
      this.log.print(t('gen.stage', { stage: stage.padEnd(8), ms: ms.toFixed(0).padStart(5) }));
    }
  }
}

/** Lines for `stats` about the land. */
export function describeWorld(kit: WorldKit): string[] {
  const { world } = kit;
  const s = worldStats(world);
  const percent = (v: number): string => (v * 100).toFixed(0);
  return [
    t('stats.land', { size: world.w, land: percent(s.land), mountains: percent(s.mountains) }),
    t('stats.water', { rivers: s.rivers, tiles: world.riverTiles, lakes: s.lakes, islands: s.islands }),
    t('stats.checks', { broken: s.brokenRivers, specks: s.specks }),
  ];
}
