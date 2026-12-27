import { CIV_TEST, FIRST_RACE, RACES, ROAD, TICKS_PER_YEAR, UNDEAD } from './config';
import { FLAG } from '../sim/Creatures';
import type { Sim, SimHooks } from './Sim';
import { t } from './strings';
import { WorldTest } from './WorldTest';

export interface CivResult {
  seed: string;
  /** Year of the first settlement, of the first kingdom, and of the first one with enough cities; 0 = never. */
  settled: number;
  proclaimed: number;
  spread: number;
  /** At the end. */
  people: number;
  cities: number;
  buildings: number;
  /** Tiles of beaten path, and of real road or pavement. */
  paths: number;
  roads: number;
  /** Standing trade routes and their worth per year, over land and over the sea; how many were opened, and how many have ended. */
  trade: { land: number; sea: number; landWorth: number; seaWorth: number; ships: number; opened: number; closed: number };
  verdict: CivVerdict;
}

export interface CivVerdict {
  kingdom: boolean;
  roads: boolean;
  pass: boolean;
}

export function judgeCiv(r: Pick<CivResult, 'proclaimed' | 'spread' | 'people' | 'paths' | 'roads'>): CivVerdict {
  const kingdom = r.proclaimed > 0 && r.spread > 0;
  const roads = r.people > 0 && r.paths + r.roads >= r.people * CIV_TEST.ways;
  return { kingdom, roads, pass: kingdom && roads };
}

/** A woman and a man on a fresh default world: do they become a kingdom with cities and roads (`civtest`)? */
export class CivTest extends WorldTest<CivResult> {
  private settled = 0;
  private proclaimed = 0;
  private spread = 0;

  constructor(
    seeds: readonly string[], years: number,
    private readonly race: number,
    hooks: SimHooks, onResult: (result: CivResult) => void, onEnd: (ms: number, cancelled: boolean) => void,
  ) {
    super(seeds, years, hooks, onResult, onEnd);
  }

  protected open(sim: Sim): void {
    this.settled = this.proclaimed = this.spread = 0;
    const { animals, world } = sim;
    const { pool } = animals;
    const kind = FIRST_RACE + this.race;
    // The most beautiful spot may be a lake or a summit: then the nearest land.
    let home: { x: number; y: number } | null = null;
    for (let reach: number = CIV_TEST.reach; !home && reach < world.w; reach *= 2) home = animals.place(sim, kind, world.beautyX, world.beautyY, reach);
    if (!home) return;
    for (let n = 0; n < 2; n++) {
      const spot = n === 0 ? home : animals.place(sim, kind, home.x, home.y, CIV_TEST.near) ?? home;
      const i = animals.spawn(sim, kind, spot.x, spot.y);
      if (i >= 0) pool.flags[i] = n === 0 ? pool.flags[i] | FLAG.female : pool.flags[i] & ~FLAG.female;
    }
  }

  protected sample({ cities, kingdoms, tick }: Sim): void {
    const year = Math.max(1, Math.round(tick / TICKS_PER_YEAR));
    if (cities.list.length > 0) this.settled ||= year;
    for (const k of kingdoms.list) {
      if (k.proclaimed) this.proclaimed ||= year;
      if (k.cities.length >= CIV_TEST.cities) this.spread ||= year;
    }
  }

  protected close(sim: Sim, seed: string): CivResult {
    const { tiles } = sim.traffic;
    const facts = {
      settled: this.settled, proclaimed: this.proclaimed, spread: this.spread,
      people: sim.ecology.counts.slice(FIRST_RACE, UNDEAD).reduce((sum, n) => sum + n, 0),
      cities: sim.cities.list.length,
      buildings: sim.buildings.list.length,
      paths: tiles[ROAD.path],
      roads: tiles[ROAD.road] + tiles[ROAD.stone],
      trade: { ...sim.trade.totals(sim), opened: sim.trade.opened, closed: sim.trade.closed },
    };
    return { seed, ...facts, verdict: judgeCiv(facts) };
  }
}

/** Lines for the console: the story of a world, its trade, then the judgement. */
export function describeCiv(r: CivResult): string[] {
  const year = (n: number): string => (n > 0 ? String(n) : t('civtest.never'));
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  return [
    t('civtest.world', {
      seed: r.seed, settled: year(r.settled), proclaimed: year(r.proclaimed), spread: year(r.spread), cities: CIV_TEST.cities,
    }),
    t('civtest.end', { people: r.people, cities: r.cities, buildings: r.buildings, paths: r.paths, roads: r.roads }),
    t('civtest.trade', { ...r.trade, landWorth: Math.round(r.trade.landWorth), seaWorth: Math.round(r.trade.seaWorth) }),
    t('civtest.verdict', { kingdom: word(r.verdict.kingdom), roads: word(r.verdict.roads) }),
  ];
}

/** Number of a race by its key, or -1. */
export const raceOf = (word: string): number => RACES.findIndex(({ key }) => key === word.toLowerCase());
