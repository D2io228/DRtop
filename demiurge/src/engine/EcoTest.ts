import { ECO_TEST, SPECIE, SPECIES, SPECIES_COUNT, TICKS_PER_SEASON, TICKS_PER_YEAR } from './config';
import { WorldGen } from '../world/WorldGen';
import type { ForwardJob } from './FastForward';
import { parseSeed } from './Seed';
import { Sim, type SimHooks } from './Sim';
import { t } from './strings';
import { defaultParams } from './WorldFlow';

export interface EcoResult {
  seed: string;
  /** Per species over all seasons. */
  min: number[];
  max: number[];
  mean: number[];
  end: number[];
  /** Year in which a species died out, or 0. It may have come back. */
  gone: number[];
  /** Extremes of all animals together, compared with the start. */
  totalMin: number;
  totalMax: number;
  verdict: EcoVerdict;
}

/** The three conditions of section 7.4. */
export interface EcoVerdict {
  alive: boolean;
  bounded: boolean;
  cycles: boolean;
  pass: boolean;
}

export function judge(r: Omit<EcoResult, 'verdict' | 'seed'>): EcoVerdict {
  const swings = (species: number): boolean => {
    const mean = r.mean[species];
    return r.min[species] <= mean * (1 - ECO_TEST.swing) && r.max[species] >= mean * (1 + ECO_TEST.swing);
  };
  const alive = r.end.every((n) => n > 0);
  const bounded = r.totalMin >= ECO_TEST.least && r.totalMax <= ECO_TEST.most;
  const cycles = swings(SPECIE.wolf) && swings(SPECIE.rabbit);
  return { alive, bounded, cycles, pass: alive && bounded && cycles };
}

/** Lets fresh default worlds live for a century each and judges the balance (`ecotest`). */
export class EcoTest implements ForwardJob {
  readonly results: EcoResult[] = [];
  private gen: WorldGen | null = null;
  private sim: Sim | null = null;
  private index = 0;
  private samples = 0;
  private start = 0;
  private readonly sum = new Float64Array(SPECIES_COUNT);
  private current = blank();

  constructor(
    private readonly seeds: readonly string[],
    private readonly years: number,
    private readonly hooks: SimHooks,
    /** After every world. */
    private readonly onResult: (result: EcoResult) => void,
    private readonly onEnd: (ms: number, cancelled: boolean) => void,
  ) {}

  get progress(): number {
    const ticks = this.sim?.tick ?? 0;
    return (this.index + ticks / (this.years * TICKS_PER_YEAR)) / this.seeds.length;
  }

  get note(): string {
    const { seeds, index, sim, years } = this;
    const seed = seeds[Math.min(index, seeds.length - 1)];
    if (!sim) return t('eco.building', { n: index + 1, of: seeds.length, seed });
    return t('eco.living', { n: index + 1, of: seeds.length, seed, year: Math.floor(sim.tick / TICKS_PER_YEAR), years });
  }

  step(): boolean {
    if (this.sim) return this.live(this.sim);
    const seed = parseSeed(this.seeds[this.index]);
    if (!seed) return true;
    this.gen ??= new WorldGen(defaultParams(seed));
    this.gen.advance(ECO_TEST.buildSliceMs);
    if (this.gen.kit) this.open(this.gen.finish());
    return false;
  }

  private open(kit: ReturnType<WorldGen['finish']>): void {
    this.gen = null;
    const sim = new Sim(kit, this.hooks);
    sim.effects.muted = true;
    sim.begin();
    this.sim = sim;
    this.samples = 0;
    this.sum.fill(0);
    this.current = blank();
    this.start = sim.ecology.total;
    this.sample(sim);
  }

  private live(sim: Sim): boolean {
    sim.step();
    if (sim.tick % TICKS_PER_SEASON === 0) this.sample(sim);
    if (sim.tick < this.years * TICKS_PER_YEAR) return false;
    const result: EcoResult = {
      ...this.current,
      seed: this.seeds[this.index],
      mean: Array.from(this.sum, (v) => v / this.samples),
      end: Array.from(sim.ecology.counts),
      verdict: { alive: false, bounded: false, cycles: false, pass: false },
    };
    result.verdict = judge(result);
    this.results.push(result);
    this.onResult(result);
    this.sim = null;
    this.index++;
    return this.index >= this.seeds.length;
  }

  private sample({ ecology, tick }: Sim): void {
    const { current } = this;
    this.samples++;
    for (let k = 0; k < SPECIES_COUNT; k++) {
      const n = ecology.counts[k];
      this.sum[k] += n;
      current.min[k] = Math.min(current.min[k], n);
      current.max[k] = Math.max(current.max[k], n);
      if (n === 0 && current.gone[k] === 0) current.gone[k] = Math.max(1, Math.round(tick / TICKS_PER_YEAR));
    }
    const share = ecology.total / Math.max(1, this.start);
    current.totalMin = Math.min(current.totalMin, share);
    current.totalMax = Math.max(current.totalMax, share);
  }

  end(ms: number, cancelled: boolean): void {
    this.onEnd(ms, cancelled);
  }
}

function blank(): Pick<EcoResult, 'min' | 'max' | 'gone' | 'totalMin' | 'totalMax'> {
  return {
    min: SPECIES.map(() => Infinity),
    max: SPECIES.map(() => 0),
    gone: SPECIES.map(() => 0),
    totalMin: Infinity,
    totalMax: 0,
  };
}

/** A table for the console: one line per species, then the judgement. */
export function describeResult(r: EcoResult): string[] {
  const lines = [t('eco.world', { seed: r.seed })];
  const cell = (v: number): string => Math.round(v).toString().padStart(5);
  for (let k = 0; k < SPECIES_COUNT; k++) {
    const percent = (v: number): string => `${Math.round((v / Math.max(1, r.mean[k]) - 1) * 100)}%`.padStart(5);
    lines.push(
      t(r.gone[k] ? 'eco.species.gone' : 'eco.species', {
        name: t(`species.${SPECIES[k].key}.many`).padEnd(8),
        min: cell(r.min[k]), mean: cell(r.mean[k]), max: cell(r.max[k]), end: cell(r.end[k]),
        low: percent(r.min[k]), high: percent(r.max[k]), year: r.gone[k],
      }),
    );
  }
  const { verdict } = r;
  const word = (ok: boolean): string => t(ok ? 'eco.ok' : 'eco.bad');
  lines.push(
    t('eco.verdict', {
      alive: word(verdict.alive), cycles: word(verdict.cycles), bounded: word(verdict.bounded),
      least: r.totalMin.toFixed(2), most: r.totalMax.toFixed(2),
    }),
  );
  return lines;
}
