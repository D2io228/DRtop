import { FIRST_RACE, FORCE_TEST, RACES } from './config';
import type { EventData, EventType } from './EventBus';
import { settlePeoples } from './Peoples';
import type { Sim, SimHooks } from './Sim';
import { t } from './strings';
import { WorldTest } from './WorldTest';
import { floodSource, WATER_SOURCES } from '../physics/Origin';
import { CAUSES, type Cause } from '../sim/Creatures';

/** What the forces do, in the order in which it is told. */
const DEEDS = ['slide.fell', 'gale.over', 'tempest.over', 'wave.rose', 'water.watch', 'dike.closed'] as const satisfies readonly EventType[];
/** Ways to die by them. */
const ENDS = ['drowned', 'buried', 'crushed', 'fall'] as const satisfies readonly Cause[];

export interface ForceResult {
  seed: string;
  years: number;
  /** By source, in the order of `WATER_SOURCES`. */
  floods: number[];
  /** In the order of `DEEDS`, and lives taken in the order of `ENDS`. */
  deeds: number[];
  lives: number[];
  /** Tiles the sea has taken, and tiles rivers and calm bays have won. */
  taken: number;
  built: number;
  /** Water that has come over the land in height units × tiles, and the share of it that nobody can account for. */
  water: number;
  leak: number;
  /** How closely the waves follow the wind: 1 = always, 0 = not at all. */
  answer: number;
  people: number;
  verdict: ForceVerdict;
}

export interface ForceVerdict {
  water: boolean;
  sea: boolean;
  alive: boolean;
  pass: boolean;
}

export function judgeForces({ leak, answer, people }: Pick<ForceResult, 'leak' | 'answer' | 'people'>): ForceVerdict {
  const water = Math.abs(leak) <= FORCE_TEST.leak;
  const sea = answer >= FORCE_TEST.answer;
  const alive = people > 0;
  return { water, sea, alive, pass: water && sea && alive };
}

/** Worlds in which somebody keeps the books of the forces (`forcetest`): does no water get lost, does the sea answer the wind, and what does it all do to people? */
export class ForceTest extends WorldTest<ForceResult> {
  private readonly deeds = new Map<EventType, number>();
  private readonly floods = new Map<string, number>();
  /** Mean square of the wind over the sea, for that is what raises waves, and their mean height, at every look. */
  private readonly hours: { wind: number; sea: number }[] = [];

  /** Tiles of deep water that are looked at. */
  private spots: number[] = [];

  constructor(seeds: readonly string[], years: number, hooks: SimHooks, onResult: (result: ForceResult) => void, onEnd: (ms: number, cancelled: boolean) => void) {
    super(seeds, years, hooks, onResult, onEnd);
  }

  protected open(sim: Sim): void {
    this.deeds.clear();
    this.floods.clear();
    this.spots = [];
    for (let i = 0; i < sim.world.size; i += FORCE_TEST.step) if (sim.world.isDeep(i)) this.spots.push(i);
    this.hours.length = 0;
    for (const type of DEEDS) sim.events.on(type, () => this.deeds.set(type, (this.deeds.get(type) ?? 0) + 1));
    sim.events.on('river.flood', ({ data }: { data?: EventData }) => {
      const source = floodSource(data?.source);
      this.floods.set(source, (this.floods.get(source) ?? 0) + 1);
    });
    settlePeoples(sim);
  }

  protected override watch(sim: Sim): void {
    if (sim.tick % FORCE_TEST.every !== 0) return;
    const { air, seas, world } = sim;
    if (this.spots.length === 0) return;
    let [wind, sea] = [0, 0];
    for (const i of this.spots) {
      const [x, y] = [i % world.w, Math.floor(i / world.w)];
      wind += air.forceAt(x, y) ** 2;
      sea += seas.heightAt(x, y);
    }
    this.hours.push({ wind: wind / this.spots.length, sea: sea / this.spots.length });
  }

  protected sample(): void {
    // Everything is counted as it happens.
  }

  protected close(sim: Sim, seed: string): ForceResult {
    const { ecology, strand, waters } = sim;
    const lives = ENDS.map((cause) => {
      let sum = 0;
      for (let race = 0; race < RACES.length; race++) sum += ecology.deaths[(FIRST_RACE + race) * CAUSES.length + CAUSES.indexOf(cause)];
      return sum;
    });
    const { water, leak } = waters.books();
    const facts = { water, leak, answer: follows(this.hours), people: ecology.people };
    return {
      seed, years: this.years, ...facts, lives, taken: strand.taken, built: strand.built,
      floods: WATER_SOURCES.map((source) => this.floods.get(source) ?? 0),
      deeds: DEEDS.map((type) => this.deeds.get(type) ?? 0),
      verdict: judgeForces(facts),
    };
  }
}

/** Correlation of the waves with what the wind should have made of them: they need time to grow, and longer to fade. */
export function follows(hours: ReadonlyArray<{ wind: number; sea: number }>): number {
  const n = hours.length;
  if (n < 2) return 0;
  const due = new Float64Array(n);
  for (let k = 0, now = hours[0].wind; k < n; k++) {
    const goal = hours[k].wind;
    due[k] = now += (goal - now) * (goal > now ? FORCE_TEST.grows : FORCE_TEST.fades);
  }
  let [wind, sea] = [0, 0];
  for (let k = 0; k < n; k++) {
    wind += due[k] / n;
    sea += hours[k].sea / n;
  }
  let [both, winds, seas] = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    const [a, b] = [due[k] - wind, hours[k].sea - sea];
    both += a * b;
    winds += a * a;
    seas += b * b;
  }
  return winds < 1e-12 || seas < 1e-12 ? 0 : both / Math.sqrt(winds * seas);
}

/** Four lines for the console: water, earth and air, what it has cost, and the judgement. */
export function describeForces(r: ForceResult): string[] {
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  return [
    `${r.seed}: ${t('forcetest.floods', { list: WATER_SOURCES.map((source, k) => t('forcetest.flood', { why: t(`flood.why.${source}`), n: r.floods[k] })).join(' · ') })}`,
    `  ${DEEDS.map((type, k) => t(`forcetest.${type}`, { n: r.deeds[k] })).join(' · ')}`,
    t('forcetest.cost', { list: ENDS.map((cause, k) => t('forcetest.lives', { cause: t(`death.${cause}`), n: r.lives[k] })).join(' · '), people: r.people, taken: r.taken, built: r.built }),
    t('forcetest.verdict', { water: word(r.verdict.water), leak: (Math.abs(r.leak) * 100).toFixed(2), sea: word(r.verdict.sea), share: (Math.max(0, r.answer) * 100).toFixed(0), alive: word(r.verdict.alive) }),
  ];
}
