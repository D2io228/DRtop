import { ECO_TEST, SPECIE, SPECIES, SPECIES_COUNT, TICKS_PER_YEAR } from './config';
import type { Sim } from './Sim';
import { t } from './strings';
import { WorldTest } from './WorldTest';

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
export class EcoTest extends WorldTest<EcoResult> {
  private samples = 0;
  private start = 0;
  private readonly sum = new Float64Array(SPECIES_COUNT);
  private current = blank();

  protected open(sim: Sim): void {
    this.samples = 0;
    this.sum.fill(0);
    this.current = blank();
    this.start = sim.ecology.total;
    this.sample(sim);
  }

  protected close(sim: Sim, seed: string): EcoResult {
    const facts = {
      ...this.current,
      mean: Array.from(this.sum, (v) => v / this.samples),
      end: Array.from(sim.ecology.counts.slice(0, SPECIES_COUNT)),
    };
    return { ...facts, seed, verdict: judge(facts) };
  }

  protected sample({ ecology, tick }: Sim): void {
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
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  lines.push(
    t('eco.verdict', {
      alive: word(verdict.alive), cycles: word(verdict.cycles), bounded: word(verdict.bounded),
      least: r.totalMin.toFixed(2), most: r.totalMax.toFixed(2),
    }),
  );
  return lines;
}
