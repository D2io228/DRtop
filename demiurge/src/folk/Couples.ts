import { manner, mannerOf } from '../culture/Customs';
import { ADULT, AIM, BEARS, CHILDREN, FAMILY, FIRST_RACE, HOUSE, JOB, LEARNING, LORE, RENOWN, STRANGERS, TEMPER, TRAIT_DEFS, WED, WEDLOCK, yearsToTicks } from '../engine/config';
import { hash01 } from '../engine/Rng';
import { atFeud } from '../society/Clan';
import { weightOfClass } from '../society/Honor';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { BLOCKER, blockersOf } from '../civ/Growth';
import { because } from '../realm/Because';
import type { Reason } from '../realm/Opinions';
import { sumOf } from '../realm/Opinions';
import { FLAG, NONE, STATE } from '../sim/Creatures';
import { shunned } from '../plague/Quarantine';
import { recall } from '../mind/Recall';
import { leansTo } from '../mind/Temper';
import { related, spouseOf } from './Kin';
import { ORIGIN, slotOf, type Person } from './Person';
import { tieOf, warm } from './Ties';

export type MatchKey = 'spark' | 'friend' | 'alike' | 'unlike' | 'charm' | 'age' | 'fame' | 'late' | 'far' | 'house' | 'wealth' | 'class' | 'feud';

const MOURNING = yearsToTicks(WED.mourning);
const PAUSE = yearsToTicks(STRANGERS.every);

/** Free to go where they like: no crown, no war, no journey. */
export function settled(s: Sim, i: number): boolean {
  const { pool } = s.animals;
  return pool.army[i] === 0 && pool.captive[i] === 0 && pool.raid[i] === 0 && pool.trek[i] === 0 && pool.errand[i] === 0 && pool.boat[i] === 0 && pool.state[i] <= STATE.indoors;
}

/** Would this one marry at all right now? */
export function single(s: Sim, c: City, i: number): boolean {
  const { pool } = s.animals;
  if (pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.city[i] !== c.id || pool.species[i] !== c.race + FIRST_RACE) return false;
  if (pool.age[i] < ADULT[c.race] || pool.age[i] > BEARS[c.race] * WED.until || pool.resolve(pool.mate[i]) >= 0) return false;
  return settled(s, i) && s.folk.of(s, i).mourns <= s.tick;
}

/** Rulers and their children, of two houses that both sit on a throne: a wedding of interest to more than two. */
const allied = (s: Sim, a: Person, b: Person): boolean => a.house !== b.house && royal(s, a) && royal(s, b);
const royal = (s: Sim, p: Person): boolean => p.house !== 0 && p.branch <= 1 && s.houses.get(p.house)?.reigns.at(-1)?.until === -1;

/** Everything that speaks for and against a wedding, from the side of the one who asks. */
export function weighMatch(s: Sim, i: number, j: number, arranged = false): Array<Reason<MatchKey>> {
  const { pool } = s.animals;
  const [a, b] = [s.folk.of(s, i), s.folk.of(s, j)];
  let [alike, unlike, charm] = [0, 0, 0];
  for (const trait of b.traits) {
    if (a.traits.includes(trait)) alike += WED.alike;
    if (a.traits.includes(trait ^ 1)) unlike += WED.unlike;
    charm += TRAIT_DEFS[trait].charm * WED.charm;
  }
  const waiting = Math.max(0, pool.age[i] / pool.life[i] - ADULT[a.race] / pool.life[i]);
  return ([
    { key: 'spark', points: hash01(Math.min(a.id, b.id), Math.max(a.id, b.id), 5167) * WED.spark * (arranged ? FAMILY.love : 1) },
    { key: 'friend', points: (tieOf(a, b.id)?.warmth ?? 0) * WED.warmth * (arranged ? FAMILY.love : 1) },
    { key: 'wealth', points: fortune(s, a, b) * (arranged ? 1 : Math.max(0, leansTo(a, 'greed'))) },
    { key: 'alike', points: alike },
    { key: 'unlike', points: unlike },
    { key: 'charm', points: charm },
    { key: 'age', points: -(Math.abs(pool.age[i] - pool.age[j]) / Math.min(pool.life[i], pool.life[j])) * WED.age },
    { key: 'fame', points: (pool.job[j] === JOB.ruler ? WED.crown : 0) + (pool.hero[j] !== 0 ? WED.hero : 0) + Math.min(RENOWN.match[1], b.renown * RENOWN.match[0]) },
    // Whoever has been alone for long is less particular. The same for all races, however long they live.
    { key: 'late', points: waiting * WED.late },
    { key: 'house', points: allied(s, a, b) ? HOUSE.match : 0 },
    { key: 'class', points: -Math.abs(weightOfClass(s, a) - weightOfClass(s, b)) * WED.class * (arranged ? 1 : 0.4 + leansTo(a, 'tradition')) },
    { key: 'feud', points: atFeud(s.clans.pact(s.clans.ofPerson(a)?.id ?? 0, s.clans.ofPerson(b)?.id ?? 0)) ? -WED.feud : 0 },
    { key: 'far', points: pool.city[i] === pool.city[j] ? 0 : -WED.far },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.5);
}

/** Worth of a match in points: how much more the family of the other has. */
function fortune(s: Sim, a: Person, b: Person): number {
  const [own, theirs] = [s.families.of(a)?.purse ?? 0, s.families.of(b)?.purse ?? 0];
  return Math.max(-2, Math.min(4, Math.log2((theirs + 10) / (own + 10)))) * FAMILY.worth;
}

/** Do the parents choose? Where people hold on to customs, or have something to lose, and as long as the parents live. */
export function arranges(s: Sim, p: Person): boolean {
  const family = s.families.of(p);
  const head = s.folk.get(family?.head ?? 0);
  if (!family || !head || (head.id !== p.mother && head.id !== p.father && head.id !== p.foster)) return false;
  return head.temper[TEMPER.tradition] * mannerOf(s, p, 'arranged') + Math.min(0.2, family.purse / 1000) - Math.max(0, leansTo(p, 'courage')) * 0.3 > FAMILY.arranges;
}

/** Two become a couple, and live under one roof as soon as there is one. It was `i` who looked around. */
export function wed(s: Sim, i: number, j: number, why: MatchKey | 'only' | 'crown', reasons: ReadonlyArray<Reason> = weighMatch(s, i, j), arranged = false): void {
  const { pool } = s.animals;
  const [a, b] = [s.folk.of(s, i), s.folk.of(s, j)];
  const seen = { why, by: a.id, because: because(reasons) };
  const more = { arranged, warmth: WEDLOCK.start[arranged ? 1 : 0], end: '' } as const;
  a.marriages.push({ to: b.id, since: s.tick, until: -1, ...seen, ...more });
  b.marriages.push({ to: a.id, since: s.tick, until: -1, ...seen, ...more });
  s.families.wed(s, a, b, arranged);
  a.ties.splice(0, a.ties.length, ...a.ties.filter((tie) => tie.with !== b.id));
  b.ties.splice(0, b.ties.length, ...b.ties.filter((tie) => tie.with !== a.id));
  pool.mate[i] = pool.handle(j);
  pool.mate[j] = pool.handle(i);
  // Both leave their old beds; the next census finds them one of their own.
  if (pool.home[i] !== pool.home[j]) pool.home[i] = pool.home[j] = 0;
  pool.lonely[i] = pool.lonely[j] = 0;
  recall(s, a, 'wed', b.name, b.id);
  recall(s, b, 'wed', a.name, a.id);
  for (const k of [i, j]) s.effects.burst('petals', pool.x[k], pool.y[k], 0.7, 1);
  s.effects.burst('heart', pool.x[i], pool.y[i], 1, 1);
  s.effects.sound('wedding', pool.x[i], pool.y[i]);
  const crowned = pool.job[i] === JOB.ruler ? i : pool.job[j] === JOB.ruler ? j : -1;
  const realm = crowned < 0 ? null : s.kingdoms.get(s.cities.get(pool.city[crowned])?.realm ?? 0);
  const court = { kingdom: realm?.id ?? 0, realm: realm?.name ?? '' };
  const bound = allied(s, a, b);
  if (bound) {
    s.houses.bind(a.house, b.house);
    s.events.emit('house.wed', 2, { one: a.name, oneId: a.id, other: b.name, otherId: b.id, from: s.houses.get(a.house)?.name ?? '', fromId: a.house, to: s.houses.get(b.house)?.name ?? '', toId: b.house, race: a.race, ...court, ...seen }, pool.x[i], pool.y[i]);
  }
  if (!realm) return;
  const [ruler, other] = crowned === i ? [a, b] : [b, a];
  s.events.emit('person.wed', 2, { person: ruler.id, other: other.id, name: ruler.name, spouse: other.name, race: ruler.race, female: ruler.female ? 1 : 0, bound: bound ? 1 : 0, ...court, ...seen }, pool.x[crowned], pool.y[crowned]);
}

/** Death has parted two. */
export function part(s: Sim, p: Person): void {
  const other = spouseOf(s, p);
  const last = p.marriages.at(-1);
  if (!last || !other) return;
  last.until = s.tick;
  last.end = 'death';
  const theirs = other.marriages.at(-1);
  if (theirs) {
    theirs.until = s.tick;
    theirs.end = 'death';
  }
  other.mourns = s.tick + MOURNING;
  const i = slotOf(s, other);
  if (i < 0) return;
  s.animals.pool.mate[i] = NONE;
  s.animals.pool.lonely[i] = 1;
}

/** A lonely fire with bread to spare draws people who have none. */
export function beckon(s: Sim, c: City): void {
  if (c.members.length === 0 || c.members.length >= STRANGERS.young || s.kingdoms.get(c.realm)?.cities.length !== 1 || (blockersOf(c) & ~BLOCKER.parents) !== 0) return;
  let women = 0;
  for (const i of c.members) if ((s.animals.pool.flags[i] & FLAG.female) !== 0) women++;
  invite(s, c, women * 2 < c.members.length);
}

/** One of the city looks around for somebody to spend their life with. One wedding per decision at most. */
export function court(s: Sim, c: City): void {
  const { pool } = s.animals;
  const { members } = c;
  if (members.length === 0 || s.sieges.of(c.id)) return;
  const from = s.rng.int(0, members.length - 1);
  let seeker = -1;
  // Whoever longs for somebody looks around first.
  for (let n = 0; n < members.length; n++) {
    const i = members[(from + n) % members.length];
    if (!single(s, c, i)) continue;
    const longs = s.folk.of(s, i).aim === AIM.love;
    if (seeker < 0 || longs) seeker = i;
    if (longs) break;
  }
  if (seeker < 0) return;
  const suitors: Array<{ j: number; reasons: Array<Reason<MatchKey>>; points: number }> = [];
  let strangers = true;
  const arranged = arranges(s, s.folk.of(s, seeker));
  const look = (d: City, royals = false): void => {
    for (const j of d.members) {
      if (royals && !royal(s, s.folk.of(s, j))) continue;
      if (((pool.flags[j] ^ pool.flags[seeker]) & FLAG.female) === 0 || !single(s, d, j)) continue;
      if (related(s, s.folk.of(s, seeker), s.folk.of(s, j))) continue;
      strangers = false;
      const reasons = weighMatch(s, seeker, j, arranged);
      suitors.push({ j, reasons, points: sumOf(reasons) });
    }
  };
  look(c);
  // Nobody here: perhaps in the next town.
  if (suitors.length === 0) for (const d of s.cities.list) if (d !== c && neighbors(s, c, d)) look(d);
  // Children of rulers look further, and over borders.
  const own = s.folk.of(s, seeker);
  if (royal(s, own)) for (const d of s.cities.list) if (d !== c && d.realm !== c.realm && neighbors(s, c, d, HOUSE.far)) look(d, true);
  if (strangers) return invite(s, c, (pool.flags[seeker] & FLAG.female) === 0);
  suitors.sort((a, b) => b.points - a.points || a.j - b.j);
  const [best, second] = suitors;
  // Where there is little choice, nobody is too particular.
  const least = WED.least * Math.min(1, (suitors.length - 1) / WED.choice);
  if (!best || best.points < least) return;
  const [why] = [...best.reasons].sort((a, b) => b.points - a.points);
  wed(s, seeker, best.j, suitors.length === 1 ? 'only' : why.key, best.reasons, arranged);
  if (pool.city[seeker] !== pool.city[best.j]) unite(s, seeker, best.j);
  // Whoever almost had it will not forget who took it from them.
  if (second && best.points - second.points < WED.close && second.points >= least) warm(s, s.folk.of(s, second.j), s.folk.of(s, best.j), WED.jealous, 'love');
}

/** Close enough to look for somebody there, and nobody would be shot at on the way. */
export function neighbors(s: Sim, c: City, d: City, reach: number = WED.reach): boolean {
  if (d.race !== c.race || Math.hypot(c.x - d.x, c.y - d.y) > reach || s.sieges.of(d.id)) return false;
  if (shunned(c, d) || (c.realm !== d.realm && s.wars.between(c.realm, d.realm))) return false;
  const { world } = s;
  return world.landmass[world.at(c.x, c.y)] === world.landmass[world.at(d.x, d.y)];
}

/** Somebody from beyond the horizon turns up one day, and stays. */
function invite(s: Sim, c: City, woman: boolean): void {
  const { rng, animals, world } = s;
  const { pool } = animals;
  if (c.strangers >= STRANGERS.most || c.members.length >= STRANGERS.people || s.tick < c.nextStranger) return;
  c.nextStranger = s.tick + PAUSE * c.way.strangers * manner(s, c, 'guests');
  const home = world.landmass[world.at(c.x, c.y)];
  for (let n = 0; n < STRANGERS.tries; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const away = rng.range(STRANGERS.from[0], STRANGERS.from[1]);
    const spot = animals.place(s, c.race + FIRST_RACE, c.x + Math.cos(angle) * away, c.y + Math.sin(angle) * away, 4);
    if (!spot || world.landmass[world.at(spot.x, spot.y)] !== home) continue;
    const i = animals.spawn(s, c.race + FIRST_RACE, spot.x, spot.y);
    if (i < 0) return;
    // Spawning may have replaced the arrays; the pool itself stays.
    pool.flags[i] = woman ? pool.flags[i] | FLAG.female : pool.flags[i] & ~FLAG.female;
    pool.rations[i] = 1;
    s.folk.of(s, i).origin = ORIGIN.afar;
    s.folk.of(s, i).letters = rng.chance(Math.min(0.9, c.ages[LORE.philosophy] * LEARNING.strangers));
    s.cities.join(s, i, c);
    c.strangers++;
    return;
  }
}

/** Families live in one city: whoever is free to go moves, and takes the children along. */
export function unite(s: Sim, i: number, j: number): void {
  const { pool } = s.animals;
  const [here, there] = [s.cities.get(pool.city[i]), s.cities.get(pool.city[j])];
  if (!here || !there || here === there || !settled(s, i) || !settled(s, j)) return;
  if (!neighbors(s, here, there, allied(s, s.folk.of(s, i), s.folk.of(s, j)) ? HOUSE.far : WED.reach)) return;
  const stays = pool.job[i] === JOB.ruler ? i : pool.job[j] === JOB.ruler ? j : here.members.length > there.members.length ? i : j;
  const goes = stays === i ? j : i;
  follow(s, goes, stays === i ? here : there);
}

/** Somebody moves to another city with the children who still need them. */
export function follow(s: Sim, i: number, to: City): void {
  const { pool } = s.animals;
  const left = pool.city[i];
  s.cities.move(s, i, to);
  for (const id of s.folk.of(s, i).children) {
    const child = slotOf(s, s.folk.get(id));
    if (child >= 0 && pool.city[child] === left && pool.age[child] < ADULT[pool.species[child] - FIRST_RACE] && settled(s, child)) s.cities.move(s, child, to);
  }
}

/** Women of a city who could have a child: married, young enough, and the husband at home. */
export function motherIn(s: Sim, c: City, i: number): boolean {
  const { pool } = s.animals;
  if (pool.alive[i] === 0 || pool.city[i] !== c.id || pool.species[i] !== c.race + FIRST_RACE || (pool.flags[i] & FLAG.female) === 0) return false;
  if (pool.age[i] >= BEARS[c.race] || s.folk.of(s, i).children.length >= CHILDREN[c.race]) return false;
  const husband = pool.resolve(pool.mate[i]);
  return husband >= 0 && pool.state[husband] !== STATE.dead && Math.hypot(pool.x[husband] - pool.x[i], pool.y[husband] - pool.y[i]) < WED.apart;
}

/** Couples who live in different cities find together again, a few at a time. */
export function reunite(s: Sim, c: City): void {
  const { pool } = s.animals;
  for (const i of c.members) {
    if (pool.alive[i] === 0 || pool.city[i] !== c.id) continue;
    const mate = pool.resolve(pool.mate[i]);
    if (mate < 0 || pool.city[mate] === c.id || pool.city[mate] === 0) continue;
    unite(s, i, mate);
    return;
  }
}
