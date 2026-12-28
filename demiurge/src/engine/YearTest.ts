import { SEASONS, SPECIES_COUNT, TICKS_PER_YEAR, WATER, YEAR_TEST } from './config';
import type { Front } from '../sim/Fronts';
import { seasonIndexOf } from './Calendar';
import type { EventType } from './EventBus';
import { settlePeoples } from './Peoples';
import type { Sim, SimHooks } from './Sim';
import { t } from './strings';
import { WorldTest } from './WorldTest';

/** What nature does to people, in the order in which it is told. */
const BLOWS = ['drought.began', 'river.flood', 'quake.struck', 'tornado.began', 'volcano.woke', 'city.famine', 'slide.fell'] as const satisfies readonly EventType[];
type Blow = (typeof BLOWS)[number];

export interface YearResult {
  seed: string;
  years: number;
  /** By season, over all years: share of the land under snow, °C, share of the map in rain or snowfall. */
  snow: number[];
  air: number[];
  wet: number[];
  /** Years in which winter was the whitest season and summer the warmest. */
  round: number;
  /** Fronts that have crossed the map, and how far they came, as a share of its width. */
  fronts: number;
  travel: number;
  /** Blows of nature, in the order of `BLOWS`. */
  blows: number[];
  people: number;
  cities: number;
  /** Boats on the water, and standing routes of trade over land and sea. */
  boats: number;
  routes: number;
  /** Kinds of animals that have died out. */
  gone: number;
  verdict: YearVerdict;
}

export interface YearVerdict {
  seasons: boolean;
  weather: boolean;
  alive: boolean;
  pass: boolean;
}

export function judgeYear(r: Omit<YearResult, 'seed' | 'verdict' | 'blows' | 'cities' | 'boats' | 'routes'>): YearVerdict {
  const { snow, air, wet } = r;
  const seasons = r.round === r.years && snow[3] - snow[1] >= YEAR_TEST.whiter && air[1] - air[3] >= YEAR_TEST.warmer;
  const weather = r.fronts >= r.years * YEAR_TEST.fronts && r.travel >= YEAR_TEST.travel && wet.every((share) => share >= YEAR_TEST.wet);
  const alive = r.people > 0 && r.gone === 0;
  return { seasons, weather, alive, pass: seasons && weather && alive };
}

/** Four peoples through all weathers: do seasons come and go, do fronts cross the land, and can they live with it (`yeartest`)? */
export class YearTest extends WorldTest<YearResult> {
  private readonly blows = new Map<Blow, number>();
  /** Tiles of land that are looked at. */
  private spots: number[] = [];
  /** Sums of this year and of all years, by season. */
  private readonly now = { snow: [0, 0, 0, 0], air: [0, 0, 0, 0] };
  private readonly all = { snow: [0, 0, 0, 0], air: [0, 0, 0, 0], wet: [0, 0, 0, 0], looks: 0 };
  private round = 0;
  /** Where every front was born. */
  private readonly born = new Map<number, { x: number; y: number; far: number }>();

  constructor(seeds: readonly string[], years: number, hooks: SimHooks, onResult: (result: YearResult) => void, onEnd: (ms: number, cancelled: boolean) => void) {
    super(seeds, years, hooks, onResult, onEnd);
  }

  protected open(sim: Sim): void {
    const { world } = sim;
    this.blows.clear();
    this.born.clear();
    this.round = this.all.looks = 0;
    for (const sums of [this.now, this.all]) {
      sums.snow.fill(0);
      sums.air.fill(0);
    }
    this.all.wet.fill(0);
    this.spots = [];
    for (let i = 0; i < world.size; i += YEAR_TEST.step) if (world.water[i] === WATER.none) this.spots.push(i);
    for (const type of BLOWS) sim.events.on(type, () => this.blows.set(type, (this.blows.get(type) ?? 0) + 1));
    settlePeoples(sim);
  }

  protected override watch(sim: Sim): void {
    for (const front of sim.weather.fronts) this.follow(front);
    if (sim.tick % YEAR_TEST.every !== 0) return;
    const { world, seasons, weather } = sim;
    const { now, all, spots } = this;
    const season = seasonIndexOf(sim.tick);
    let [snow, air, wet] = [0, 0, 0];
    for (const i of spots) {
      snow += seasons.snowAt(world, i);
      air += seasons.airAt(world, i);
      if (weather.rainAt(i % world.w, Math.floor(i / world.w)) > YEAR_TEST.drop) wet++;
    }
    const share = 1 / spots.length;
    now.snow[season] += snow * share;
    now.air[season] += air * share;
    all.wet[season] += wet * share;
    all.looks++;
  }

  /** Once per season: a year is judged when it is over. */
  protected sample(sim: Sim): void {
    if (sim.tick % TICKS_PER_YEAR !== 0) return;
    const { now, all } = this;
    if (now.snow[3] === Math.max(...now.snow) && now.air[1] === Math.max(...now.air)) this.round++;
    for (const key of ['snow', 'air'] as const) {
      for (let k = 0; k < SEASONS.length; k++) {
        all[key][k] += now[key][k];
        now[key][k] = 0;
      }
    }
  }

  protected close(sim: Sim, seed: string): YearResult {
    const { all, years } = this;
    const mean = (sums: readonly number[]): number[] => sums.map((sum) => (sum * SEASONS.length) / all.looks);
    // Those that are still on their way tell nothing yet.
    const there = new Set(sim.weather.fronts.map(({ id }) => id));
    const crossed = [...this.born].filter(([id]) => !there.has(id)).map(([, { far }]) => far / sim.world.w);
    const { counts, people } = sim.ecology;
    const facts = {
      years, snow: mean(all.snow), air: mean(all.air), wet: mean(all.wet), round: this.round,
      fronts: crossed.length,
      travel: crossed.reduce((sum, far) => sum + far, 0) / Math.max(1, crossed.length),
      people,
      gone: counts.slice(0, SPECIES_COUNT).filter((n) => n === 0).length,
    };
    return { seed, ...facts, blows: BLOWS.map((type) => this.blows.get(type) ?? 0), cities: sim.cities.list.length, boats: sim.boats.fleet.living, routes: sim.trade.list.length, verdict: judgeYear(facts) };
  }

  private follow({ id, x, y }: Front): void {
    const from = this.born.get(id);
    if (!from) this.born.set(id, { x, y, far: 0 });
    else from.far = Math.max(from.far, Math.hypot(x - from.x, y - from.y));
  }
}

/** Four lines for the console: the seasons, the sky, what it did to people, and the judgement. */
export function describeYear(r: YearResult): string[] {
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  const percent = (share: number): string => (share * 100).toFixed(0);
  const each = SEASONS.map((season, k) => t('yeartest.season', { season: t(`season.${season}`), air: r.air[k].toFixed(0), snow: percent(r.snow[k]), wet: percent(r.wet[k]) }));
  return [
    `${r.seed}: ${each.join(' · ')}`,
    t('yeartest.sky', { fronts: r.fronts, years: r.years, travel: percent(r.travel) }),
    t('yeartest.blows', { list: BLOWS.map((type, k) => t(`yeartest.${type}`, { n: r.blows[k] })).join(' · '), people: r.people, cities: r.cities, boats: r.boats, routes: r.routes }),
    t('yeartest.verdict', { seasons: word(r.verdict.seasons), weather: word(r.verdict.weather), alive: word(r.verdict.alive) }),
  ];
}
