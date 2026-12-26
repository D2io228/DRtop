import { CAUSES, FIRST_RACE, RACES, TICKS_PER_YEAR, UNDEAD, WAR_TEST, type CauseKey } from './config';
import type { City } from '../civ/City';
import { isAlive, type Dragon } from '../dragon/Dragon';
import { lairNear } from '../dragon/Lair';
import type { EventData, EventType } from './EventBus';
import type { Sim, SimHooks } from './Sim';
import { t } from './strings';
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
  dragon: DragonFacts | null;
  verdict: WarVerdict;
}

export interface DragonFacts {
  readonly name: string;
  readonly alive: boolean;
  readonly raids: number;
  readonly people: number;
  readonly houses: number;
  /** Tiles of ash around its lair. */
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
  return { reasons, armies, treaties, dragon, pass: reasons && armies && treaties && dragon };
}

const nothing = (): Omit<WarResult, 'seed' | 'verdict'> => ({
  people: 0, kingdoms: 0, first: 0, wars: 0, causes: {}, marches: 0, battles: 0, sieges: 0, taken: 0, razed: 0, revolts: 0, ended: 0, treaties: 0, dragon: null,
});

/** Four peoples on a fresh default world, and late in it a dragon: does history happen on its own (`wartest`)? */
export class WarTest extends WorldTest<WarResult> {
  private facts = nothing();
  private beast: Dragon | null = null;

  constructor(seeds: readonly string[], years: number, hooks: SimHooks, onResult: (result: WarResult) => void, onEnd: (ms: number, cancelled: boolean) => void) {
    super(seeds, years, hooks, onResult, onEnd);
  }

  protected open(sim: Sim): void {
    this.beast = null;
    const facts = (this.facts = nothing());
    this.settle(sim);
    const on = (type: EventType, note: (data: EventData) => void): void => {
      sim.events.on(type, ({ data = {} }) => note(data));
    };
    on('war.declared', ({ cause }) => {
      facts.wars++;
      facts.first ||= Math.max(1, Math.round(sim.tick / TICKS_PER_YEAR));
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
    on('city.captured', () => facts.taken++);
    on('city.razed', () => facts.razed++);
    on('city.revolted', () => facts.revolts++);
  }

  /** Bands of every race on the largest land, around the most beautiful spot: each race on its own side. */
  private settle(sim: Sim): void {
    const { animals, world } = sim;
    const land = 1 + world.landmassTiles.indexOf(Math.max(...world.landmassTiles));
    const heart = this.ground(sim, FIRST_RACE, world.beautyX, world.beautyY, land) ?? { x: world.beautyX, y: world.beautyY };
    const scale = world.w / WAR_TEST.size;
    for (let race = 0; race < RACES.length; race++) {
      for (let band = 0; band < WAR_TEST.bands; band++) {
        const angle = (race / RACES.length + band / (RACES.length * WAR_TEST.bands)) * Math.PI * 2;
        const far = (WAR_TEST.near + band * WAR_TEST.step) * scale;
        const home = this.ground(sim, FIRST_RACE + race, heart.x + Math.cos(angle) * far, heart.y + Math.sin(angle) * far, land) ?? heart;
        for (let n = 0; n < WAR_TEST.heads; n++) {
          const spot = animals.place(sim, FIRST_RACE + race, home.x, home.y, WAR_TEST.spread) ?? home;
          animals.spawn(sim, FIRST_RACE + race, spot.x, spot.y);
        }
      }
    }
  }

  /** A green spot of this land, as near to a point as it gets: nobody settles in the snow on purpose. */
  private ground(sim: Sim, species: number, x: number, y: number, land: number): { x: number; y: number } | null {
    const { animals, world } = sim;
    for (let reach: number = WAR_TEST.spread; reach < world.w; reach *= 1.3) {
      const spot = animals.place(sim, species, x, y, reach);
      const tile = spot ? world.at(spot.x, spot.y) : 0;
      if (spot && world.landmass[tile] === land && world.grass[tile] >= WAR_TEST.green) return spot;
    }
    return null;
  }

  protected sample(sim: Sim): void {
    if (this.beast || sim.tick < this.years * TICKS_PER_YEAR * WAR_TEST.dragon) return;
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
      const { name, raids, people, houses, waste } = beast;
      facts.dragon = { name, alive: isAlive(beast), raids: raids.length, people, houses, waste: Math.round(waste ** 2 * Math.PI * 0.68) };
    }
    return { seed, ...facts, verdict: judgeWar(facts) };
  }
}

/** The history of a world for the console, then the judgement. */
export function describeWar(r: WarResult): string[] {
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  const { verdict, dragon } = r;
  const causes = (Object.keys(r.causes) as CauseKey[]).map((key) => `${t(`cause.${key}.for`)} ${r.causes[key]}`).join(', ');
  const lines = [
    r.wars > 0 ? t('wartest.world', { seed: r.seed, wars: r.wars, first: r.first, causes }) : t('wartest.peace', { seed: r.seed }),
    t('wartest.armies', { marches: r.marches, battles: r.battles, sieges: r.sieges, taken: r.taken, razed: r.razed }),
    t('wartest.end', { ended: r.ended, treaties: r.treaties, revolts: r.revolts, kingdoms: r.kingdoms, people: r.people }),
  ];
  if (dragon) {
    const { alive, ...deeds } = dragon;
    lines.push(t(alive ? 'wartest.dragon' : 'wartest.dragon.slain', deeds));
  }
  lines.push(t('wartest.verdict', { reasons: word(verdict.reasons), armies: word(verdict.armies), treaties: word(verdict.treaties), dragon: word(verdict.dragon) }));
  return lines;
}
