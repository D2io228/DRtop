import { BIOME, BUILDING, CUSTOM, CUSTOMS, FACTS, HABIT, JOB, MANNER, MANNERS, MANY, TICKS_PER_YEAR, VALUES, type BiomeKey, type CustomKey, type FactKey, type MannerKey } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Person } from '../folk/Person';
import { lawIn } from '../politics/State';
import type { Reason } from '../realm/Opinions';
import { sumOf } from '../realm/Opinions';
import { STAND } from '../world/Building';
import { leanOf, type Culture } from './Culture';
import { pullOf } from './Drift';

export type CustomReason = FactKey | 'cares' | 'habit' | 'others' | 'whim';
export type Life = Record<FactKey, number>;

const DRY: readonly BiomeKey[] = ['desert', 'savanna'];
const COLD: readonly BiomeKey[] = ['tundra', 'taiga', 'snow'];
const WET: readonly BiomeKey[] = ['swamp', 'jungle'];
const HIGH: readonly BiomeKey[] = ['hills', 'mountains', 'peaks'];
const WOODS: readonly BiomeKey[] = ['forest', 'jungle', 'taiga'];
const kindOf = (keys: readonly BiomeKey[]): Uint8Array => Uint8Array.from(Object.keys(BIOME), (key) => (keys.includes(key as BiomeKey) ? 1 : 0));
const LANDS = [['dry', kindOf(DRY)], ['cold', kindOf(COLD)], ['wet', kindOf(WET)], ['high', kindOf(HIGH)], ['woods', kindOf(WOODS)]] as const;

const share = (n: number, of: number, all: number): number => Math.min(1, n / Math.max(1, of) / all);

/** How the people of some towns live: the land they see from their doors, and what they do all day. */
export function lifeOf(s: Sim, cities: readonly City[]): Life {
  const life = Object.fromEntries(FACTS.map((key) => [key, 0])) as Life;
  const { world } = s;
  let [looks, hands, people, docks, temples, written, age, known] = [0, 0, 0, 0, 0, 0, 0, 0];
  const jobs = new Uint16Array(Object.keys(JOB).length);
  for (const c of cities) {
    for (let dy = -HABIT.reach; dy <= HABIT.reach; dy += 6) {
      for (let dx = -HABIT.reach; dx <= HABIT.reach; dx += 6) {
        const biome = world.biome[world.at(c.x + dx, c.y + dy)];
        looks++;
        for (const [key, is] of LANDS) life[key] += is[biome];
      }
    }
    for (let n = 0; n < jobs.length; n++) jobs[n] += c.jobs[n];
    hands += c.hands;
    people += c.members.length;
    docks += c.buildings.some((b) => b.type === BUILDING.dock && b.stand === STAND.whole) ? 1 : 0;
    temples += c.faith !== 0 ? 1 : 0;
    const state = s.states.of(c.realm);
    written += state && lawIn(state, 'justice') === 'written' ? 1 : 0;
    age += (s.tick - c.founded) / TICKS_PER_YEAR;
  }
  for (const clan of s.clans.living()) if (cities.some(({ id }) => id === clan.seat)) known += clan.power / 100;
  const n = Math.max(1, cities.length);
  for (const [key] of LANDS) life[key] /= Math.max(1, looks);
  life.farms = share(jobs[JOB.farmer], hands, 0.5);
  life.fish = share(jobs[JOB.fisher], hands, 0.4);
  life.hunt = share(jobs[JOB.hunter], hands, 0.4);
  life.herds = share(jobs[JOB.shepherd] + jobs[JOB.groom], hands, 0.2);
  life.gather = share(jobs[JOB.gatherer], hands, 0.6);
  life.harbor = docks / n;
  life.swords = share(jobs[JOB.soldier], hands, 0.25);
  life.trade = share(jobs[JOB.trader] + jobs[JOB.banker], hands, 0.12);
  life.cloth = share(jobs[JOB.weaver], hands, 0.15);
  life.clay = share(jobs[JOB.potter], hands, 0.15);
  life.metal = share(jobs[JOB.smith] + jobs[JOB.miner], hands, 0.25);
  life.clans = Math.min(1, known / n / 1.5);
  life.written = written / n;
  life.crowd = Math.min(1, people / n / 90);
  life.old = Math.min(1, age / n / 80);
  life.faithful = temples / n;
  return life;
}

/** What those do with whom a people lives, trades and prays: by topic and choice, the pull of each, and who does it most. */
export function othersOf(s: Sim, culture: Culture, cities: readonly City[]): Map<number, number> {
  const pulls = new Map<number, number>();
  const add = (id: number, n: number): void => {
    if (id !== culture.id && id !== 0) pulls.set(id, (pulls.get(id) ?? 0) + n / cities.length);
  };
  for (const c of cities) {
    for (const [id, n] of c.customs) add(id, (n / Math.max(1, c.members.length)) * HABIT.live);
    for (const o of s.cities.list) {
      if (o === c || o.culture === culture.id) continue;
      const pull = pullOf(s, o, c);
      if (pull <= 0) continue;
      const ahead = 1 + Math.max(0, o.era - c.era) * HABIT.ahead;
      add(o.culture, (pull / (pull + c.members.length)) * HABIT.trade * ahead * (s.kingdoms.isCapital(o) && o.realm === c.realm ? HABIT.court / HABIT.trade : 1));
    }
  }
  return pulls;
}

/** Everything that speaks for one way to do it. */
export function weighCustom(s: Sim, culture: Culture, life: Life, others: ReadonlyMap<number, number>, topic: number, choice: number): Array<Reason<CustomReason>> {
  const list: Array<Reason<CustomReason>> = [];
  const add = (key: CustomReason, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const { from, suits } = MANY[topic][choice];
  for (const key of FACTS) if (from?.[key]) add(key, from[key] * life[key]);
  let cares = 0;
  for (const value of VALUES) cares += (suits?.[value] ?? 0) * leanOf(culture, value);
  add('cares', cares);
  let pull = 0;
  for (const [id, n] of others) if (s.cultures.get(id)?.customs[topic] === choice) pull += n;
  add('others', Math.min(HABIT.most, pull));
  if (culture.customs[topic] === choice) add('habit', Math.min(HABIT.old[2], HABIT.old[0] + ((s.tick - Math.max(0, culture.since[topic])) / TICKS_PER_YEAR) * HABIT.old[1]));
  add('whim', hash01(culture.id * 31 + topic, choice, 733) * HABIT.whim);
  return list;
}

/** Multiplies what all customs of a people change. */
export function tuneCustoms(culture: Culture): void {
  culture.manners.fill(1);
  for (let topic = 0; topic < MANY.length; topic++) {
    const { does } = MANY[topic][culture.customs[topic]];
    if (does) for (const key of MANNERS) culture.manners[MANNER[key]] *= does[key] ?? 1;
  }
}

/** The first customs of a people that is as old as the world: whatever their land asks for. */
export function settleCustoms(s: Sim, culture: Culture, cities: readonly City[]): void {
  const life = lifeOf(s, cities);
  const none = new Map<number, number>();
  for (let topic = 0; topic < MANY.length; topic++) {
    let most = -Infinity;
    let best = 0;
    for (let choice = 0; choice < MANY[topic].length; choice++) {
      const points = sumOf(weighCustom(s, culture, life, none, topic, choice).filter(({ key }) => key !== 'habit'));
      if (points > most) [most, best] = [points, choice];
    }
    culture.customs[topic] = best;
    culture.since[topic] = s.tick;
  }
  tuneCustoms(culture);
}

/** A daughter people leaves behind whatever makes no sense where it lives now. */
export function shedCustoms(s: Sim, culture: Culture, cities: readonly City[]): void {
  const life = lifeOf(s, cities);
  const none = new Map<number, number>();
  for (let topic = 0; topic < MANY.length; topic++) {
    const old = culture.customs[topic];
    const now = sumOf(weighCustom(s, culture, life, none, topic, old));
    let [best, lead]: [number, number] = [old, HABIT.lead];
    for (let choice = 0; choice < MANY[topic].length; choice++) {
      const by = choice === old ? 0 : sumOf(weighCustom(s, culture, life, none, topic, choice)) - now;
      if (by > lead) [best, lead] = [choice, by];
    }
    if (best === old) continue;
    culture.customs[topic] = best;
    culture.since[topic] = s.tick;
    culture.whence[topic] = 0;
  }
  tuneCustoms(culture);
}

/** Looks at one custom of a people: do they still have a reason for it? Returns whether it has changed. */
export function evolve(s: Sim, culture: Culture, cities: readonly City[], topic: number): boolean {
  const life = lifeOf(s, cities);
  const others = othersOf(s, culture, cities);
  const old = culture.customs[topic];
  const now = sumOf(weighCustom(s, culture, life, others, topic, old));
  let [best, lead, mine]: [number, number, Array<Reason<CustomReason>>] = [old, 0, []];
  for (let choice = 0; choice < MANY[topic].length; choice++) {
    if (choice === old) continue;
    const reasons = weighCustom(s, culture, life, others, topic, choice);
    const by = sumOf(reasons) - now;
    if (by > lead) [best, lead, mine] = [choice, by, reasons];
  }
  if (lead < HABIT.lead || !s.rng.chance(Math.min(0.8, HABIT.chance[0] + lead * HABIT.chance[1]))) return false;
  culture.customs[topic] = best;
  culture.since[topic] = s.tick;
  // Seen at somebody else's, or grown at home?
  const top = mine.reduce((a, b) => (b.points > a.points ? b : a), mine[0]);
  let teacher = 0;
  if (top?.key === 'others') {
    let most = 0;
    for (const [id, n] of others) if (n > most && s.cultures.get(id)?.customs[topic] === best) [teacher, most] = [id, n];
  }
  culture.whence[topic] = teacher;
  tuneCustoms(culture);
  const from = s.cultures.get(teacher);
  s.events.emit('culture.custom', 1, {
    culture: culture.id, name: culture.name, custom: CUSTOMS[topic].key, choice: MANY[topic][best].key, was: MANY[topic][old].key, why: top?.key ?? 'whim', from: from?.name ?? '', fromId: teacher,
  }, s.cities.get(culture.heart)?.x ?? culture.x, s.cities.get(culture.heart)?.y ?? culture.y);
  return true;
}

export const customIn = (culture: Culture | null, topic: CustomKey): string => MANY[CUSTOM[topic]][culture?.customs[CUSTOM[topic]] ?? 0].key;

/** What the customs of a town make of something, 1 = as elsewhere. */
export const manner = (s: Sim, c: City | null, key: MannerKey): number => (c ? (s.cultures.get(c.culture)?.manners[MANNER[key]] ?? 1) : 1);

/** The same for somebody, wherever they live. */
export const mannerOf = (s: Sim, p: Person, key: MannerKey): number => s.cultures.get(p.culture)?.manners[MANNER[key]] ?? 1;
