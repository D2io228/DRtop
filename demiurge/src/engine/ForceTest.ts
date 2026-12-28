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
  /** How high the waves are where the wind is strong, compared with where it is weak. */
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
  /** Sums of the sea in weak and in strong wind, and looks. */
  private readonly weak = { sea: 0, looks: 0 };
  private readonly strong = { sea: 0, looks: 0 };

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
    for (const sums of [this.weak, this.strong]) sums.sea = sums.looks = 0;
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
    for (const i of this.spots) {
      const [x, y] = [i % world.w, Math.floor(i / world.w)];
      const force = air.forceAt(x, y);
      const sums = force < FORCE_TEST.weak ? this.weak : force > FORCE_TEST.strong ? this.strong : null;
      if (!sums) continue;
      sums.sea += seas.heightAt(x, y);
      sums.looks++;
    }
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
    const mean = ({ sea, looks }: { sea: number; looks: number }): number => (looks === 0 ? 0 : sea / looks);
    const { water, leak } = waters.books();
    const facts = { water, leak, answer: mean(this.strong) / Math.max(0.02, mean(this.weak)), people: ecology.people };
    return {
      seed, years: this.years, ...facts, lives, taken: strand.taken, built: strand.built,
      floods: WATER_SOURCES.map((source) => this.floods.get(source) ?? 0),
      deeds: DEEDS.map((type) => this.deeds.get(type) ?? 0),
      verdict: judgeForces(facts),
    };
  }
}

/** Four lines for the console: water, earth and air, what it has cost, and the judgement. */
export function describeForces(r: ForceResult): string[] {
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  return [
    `${r.seed}: ${t('forcetest.floods', { list: WATER_SOURCES.map((source, k) => t('forcetest.flood', { why: t(`flood.why.${source}`), n: r.floods[k] })).join(' · ') })}`,
    `  ${DEEDS.map((type, k) => t(`forcetest.${type}`, { n: r.deeds[k] })).join(' · ')}`,
    t('forcetest.cost', { list: ENDS.map((cause, k) => t('forcetest.lives', { cause: t(`death.${cause}`), n: r.lives[k] })).join(' · '), people: r.people, taken: r.taken, built: r.built }),
    t('forcetest.verdict', { water: word(r.verdict.water), leak: (Math.abs(r.leak) * 100).toFixed(2), sea: word(r.verdict.sea), times: r.answer.toFixed(1), alive: word(r.verdict.alive) }),
  ];
}
