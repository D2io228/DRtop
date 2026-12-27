import { CAUSES, FIRST_RACE, TICKS_PER_YEAR, UNDEAD, WAR_TEST, type CauseKey } from './config';
import type { City } from '../civ/City';
import { isAlive, type Dragon } from '../dragon/Dragon';
import { lairNear } from '../dragon/Lair';
import type { EventData, EventType } from './EventBus';
import { settlePeoples, settleShores } from './Peoples';
import type { Seed } from './Seed';
import type { Sim, SimHooks } from './Sim';
import { t } from './strings';
import type { WorldParams } from '../world/World';
import { WorldTest } from './WorldTest';

export interface WarResult {
  seed: string;
  /** At the end. */
  people: number;
  kingdoms: number;
  /** Year of the first war, and how often each reason has led to one. */
  first: number;
  wars: number;
  causes: Partial<Record<CauseKey, number>>;
  /** Armies that have set out, and what came of it. */
  marches: number;
  battles: number;
  sieges: number;
  taken: number;
  razed: number;
  revolts: number;
  /** Wars that have ended, and treaties that have given land to the winner. */
  ended: number;
  treaties: number;
  overseas?: SeaFacts;
  dragon: DragonFacts | null;
  verdict: WarVerdict;
}

/** What has happened over the water. */
export interface SeaFacts {
  /** Do the peoples live on both sides of a sea? */
  shores: boolean;
  /** Armies that have landed on a foreign shore, battles between ships, and cities taken over there. */
  landings: number;
  fights: number;
  conquests: number;
  /** Year of the first landing, and of the first of these cities. */
  landed: number;
  conquered: number;
}

export interface DragonFacts {
  readonly name: string;
  readonly alive: boolean;
  readonly raids: number;
  readonly people: number;
  readonly houses: number;
  /** Tiles of ash around its lair when they were most. */
  readonly waste: number;
}

export interface WarVerdict {
  reasons: boolean;
  armies: boolean;
  treaties: boolean;
  dragon: boolean;
  pass: boolean;
}

export function judgeWar(r: Omit<WarResult, 'verdict' | 'seed'>): WarVerdict {
  const reasons = r.wars > 0 && Object.values(r.causes).reduce((sum, n) => sum + n, 0) === r.wars;
  const armies = r.marches > 0 && r.sieges > 0;
  const treaties = r.treaties > 0;
  const dragon = r.dragon !== null && r.dragon.houses >= WAR_TEST.houses && r.dragon.waste + r.dragon.houses * WAR_TEST.ground >= WAR_TEST.ash;
  // Between two shores one thing counts: does somebody come over and stay?
  return { reasons, armies, treaties, dragon, pass: r.overseas?.shores ? r.overseas.conquests > 0 : reasons && armies && treaties && dragon };
}

const nothing = (): Omit<WarResult, 'seed' | 'verdict'> => ({
  people: 0, kingdoms: 0, first: 0, wars: 0, causes: {}, marches: 0, battles: 0, sieges: 0, taken: 0, razed: 0, revolts: 0, ended: 0, treaties: 0, dragon: null,
});

/** Four peoples on a fresh default world, and late in it a dragon: does history happen on its own (`wartest`)? */
export class WarTest extends WorldTest<WarResult> {
  private facts: Omit<WarResult, 'seed' | 'verdict'> = nothing();
  private beast: Dragon | null = null;
  /** How far the ash around its lair has reached: when a dragon is slain, the land heals. */
  private waste = 0;

  constructor(seeds: readonly string[], years: number, hooks: SimHooks, onResult: (result: WarResult) => void, onEnd: (ms: number, cancelled: boolean) => void, private readonly sea = false) {
    super(seeds, years, hooks, onResult, onEnd);
  }

  protected override params(seed: Seed): WorldParams {
    const usual = super.params(seed);
    return this.sea ? { ...usual, preset: 'archipelago' } : usual;
  }

  protected open(sim: Sim): void {
    this.beast = null;
    this.waste = 0;
    const facts = (this.facts = nothing());
    const overseas: SeaFacts = (facts.overseas = { shores: this.sea && settleShores(sim), landings: 0, fights: 0, conquests: 0, landed: 0, conquered: 0 });
    if (!overseas.shores) settlePeoples(sim);
    const year = (): number => Math.max(1, Math.round(sim.tick / TICKS_PER_YEAR));
    const on = (type: EventType, note: (data: EventData) => void): void => {
      sim.events.on(type, ({ data = {} }) => note(data));
    };
    on('war.declared', ({ cause }) => {
      facts.wars++;
      facts.first ||= year();
      const key = CAUSES[Number(cause)];
      if (key) facts.causes[key] = (facts.causes[key] ?? 0) + 1;
    });
    on('war.ended', ({ cities, throne }) => {
      facts.ended++;
      if (cities !== '' || throne === 1) facts.treaties++;
    });
    on('army.marches', () => facts.marches++);
    on('battle.ended', () => facts.battles++);
    on('siege.begun', () => facts.sieges++);
    on('city.captured', ({ city, byId }) => {
      facts.taken++;
      if (!sim.armies.of(Number(byId)).some((army) => army.voyage !== null && army.goal === city)) return;
      overseas.conquests++;
      overseas.conquered ||= year();
    });
    on('army.landed', () => {
      overseas.landings++;
      overseas.landed ||= year();
    });
    on('sea.battle', () => overseas.fights++);
    on('city.razed', () => facts.razed++);
    on('city.revolted', () => facts.revolts++);
  }

  protected sample(sim: Sim): void {
    if (this.beast) this.waste = Math.max(this.waste, this.beast.waste);
    if (this.sea || this.beast || sim.tick < this.years * TICKS_PER_YEAR * WAR_TEST.dragon) return;
    // Where a player would call it: over the largest city.
    const city = sim.cities.list.reduce<City | null>((most, c) => (most && most.members.length >= c.members.length ? most : c), null);
    const lair = city && lairNear(sim, city.x, city.y);
    if (city && lair) this.beast = sim.dragons.call(sim, city.x, city.y, lair);
  }

  protected close(sim: Sim, seed: string): WarResult {
    const { facts, beast } = this;
    facts.people = sim.ecology.counts.slice(FIRST_RACE, UNDEAD).reduce((sum, n) => sum + n, 0);
    facts.kingdoms = sim.kingdoms.list.length;
    if (beast) {
      const { name, raids, people, houses } = beast;
      facts.dragon = { name, alive: isAlive(beast), raids: raids.length, people, houses, waste: Math.round(Math.max(this.waste, beast.waste) ** 2 * Math.PI * 0.68) };
    }
    return { seed, ...facts, verdict: judgeWar(facts) };
  }
}

/** The history of a world for the console, then the judgement. */
export function describeWar(r: WarResult): string[] {
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  const { verdict, dragon, overseas } = r;
  const causes = (Object.keys(r.causes) as CauseKey[]).map((key) => `${t(`cause.${key}.for`)} ${r.causes[key]}`).join(', ');
  const lines = [
    r.wars > 0 ? t('wartest.world', { seed: r.seed, wars: r.wars, first: r.first, causes }) : t('wartest.peace', { seed: r.seed }),
    t('wartest.armies', { marches: r.marches, battles: r.battles, sieges: r.sieges, taken: r.taken, razed: r.razed }),
    t('wartest.end', { ended: r.ended, treaties: r.treaties, revolts: r.revolts, kingdoms: r.kingdoms, people: r.people }),
  ];
  if (overseas && (overseas.shores || overseas.landings + overseas.fights > 0)) {
    const { shores, landings, fights, conquests, landed, conquered } = overseas;
    lines.push(t('wartest.sea', { landings, fights, conquests }));
    if (shores) lines.push(conquests > 0 ? t('wartest.sea.taken', { landed, conquered }) : t('wartest.sea.none'));
  }
  if (dragon) {
    const { alive, ...deeds } = dragon;
    lines.push(t(alive ? 'wartest.dragon' : 'wartest.dragon.slain', deeds));
  }
  if (!overseas?.shores) lines.push(t('wartest.verdict', { reasons: word(verdict.reasons), armies: word(verdict.armies), treaties: word(verdict.treaties), dragon: word(verdict.dragon) }));
  return lines;
}
