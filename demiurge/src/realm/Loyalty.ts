import { creedDef } from '../faith/Kinds';
import { ALTAR, AURA_KIND, CREED, CULTURE, HOUSE, JOB, KINSHIP, LEAGUE, LOYALTY, MINT, OFFICE, POLITICS, POST, REMEMBER, SICKNESS, SKILL, TENET, TICKS_PER_YEAR, TOWN, UNREST } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { because, reasonsIn } from './Because';
import { sumOf, type Reason } from './Opinions';
import { weariness } from './Peace';
import { rulerOf, swayOf } from './Rulers';
import { fervorOf, quarrelOf } from './Touched';
import { edgeIn } from '../folk/Skill';
import { leanOf } from '../culture/Culture';
import { standOf, teaches } from '../faith/Faith';
import { heldFor } from './Houses';
import { knob } from '../politics/State';
import { governorOf, handOf } from '../politics/Bodies';
import { leansTo } from '../mind/Temper';

export type LoyaltyKey = 'league' | 'gods' | 'laws' | 'governor' | 'memory' | 'coin' | 'joy' | 'pride' | 'filth' | 'habit' | 'seat' | 'distance' | 'rule' | 'custom' | 'creed' | 'altar.same' | 'altar.other' | 'altar.heresy' | 'altar.none' | 'teaching' | 'house' | 'craft' | 'reign' | 'vacant' | 'famine' | 'plague' | 'larder' | 'homeless' | 'guard' | 'weary' | 'foreign' | 'conquered' | 'sprawl' | 'blessing' | 'curse' | 'discord' | 'inspired';

/** How tired of war a kingdom is, whether it goes on or is over. */
function tiredOf(s: Sim, k: Kingdom): number {
  let most = k.weary;
  if (s.wars.list.length > 0) for (const war of s.wars.of(k.id)) most = Math.max(most, sumOf(weariness(s, war, k)));
  return Math.min(100, most);
}

/** An old house on the throne is honored; one that has taken it from another has to earn that, three times as fast. */
function honorOf(s: Sim, k: Kingdom): number {
  const [each, most] = HOUSE.honor;
  const years = heldFor(s, k) / TICKS_PER_YEAR;
  const first = k.reigns[0]?.house === k.reigns.at(-1)?.house;
  return Math.min(most, first ? years * each : HOUSE.strange + years * each * 3);
}

/** Everything that ties a city to its crown, or drives it away. The sum is where its loyalty is heading. */
export function weighLoyalty(s: Sim, k: Kingdom, c: City): Array<Reason<LoyaltyKey>> {
  const list: Array<Reason<LoyaltyKey>> = [{ key: 'habit', points: LOYALTY.habit }];
  const add = (key: LoyaltyKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const seat = s.cities.get(k.capital);
  if (k.capital === c.id) add('seat', LOYALTY.seat);
  else if (seat) {
    const [free, each, most] = LOYALTY.distance;
    add('distance', Math.max(most, Math.max(0, Math.hypot(seat.x - c.x, seat.y - c.y) - free) * each) * knob(c, 'far') * (s.tidings.linked(c, seat) ? POST.near : 1));
  }
  if (s.leagues.of(c.id)) add('league', LEAGUE.free);
  if (k.proclaimed && rulerOf(s, k) < 0) add('vacant', LOYALTY.vacant);
  else if (k.ruler && rulerOf(s, k) >= 0) {
    add('rule', swayOf(k, 'rule') * LOYALTY.rule);
    add('house', honorOf(s, k));
    add('craft', edgeIn(s, rulerOf(s, k), JOB.ruler) * SKILL.statecraft);
    add('reign', Math.min(LOYALTY.reign[1], ((s.tick - k.ruler.since) / TICKS_PER_YEAR) * LOYALTY.reign[0]));
  }
  if (s.tick < k.debased + MINT.years * TICKS_PER_YEAR) add('coin', MINT.shame * (1 - (s.tick - k.debased) / (MINT.years * TICKS_PER_YEAR)));
  add('laws', c.mood * POLITICS.loyalty);
  const governor = governorOf(s, c);
  if (governor) add('governor', (0.3 + handOf(governor) + leansTo(governor, 'loyalty') * 0.4) * OFFICE.governor);
  add('joy', c.joy * TOWN.joy);
  add('pride', c.pride * TOWN.pride);
  add('filth', Math.max(0, 0.5 - c.clean) * 2 * TOWN.filth);
  add('memory', c.remembers * REMEMBER.loyalty);
  const [creed, altar] = [s.faiths.get(c.faith), s.faiths.of(s, k.id)];
  const alms = teaches(creed, 'alms');
  if (c.famine) add('famine', LOYALTY.famine * (alms ? TENET.alms.famine : 1));
  else if (c.foodRoom > 0) add('larder', LOYALTY.larder * Math.min(1, foodOf(c) / (c.foodRoom * 0.6)));
  const people = Math.max(1, c.members.length);
  add('plague', (c.sick / people) * SICKNESS.loyalty);
  add('homeless', Math.max(0, 1 - c.beds / people - 0.1) * LOYALTY.homeless);
  add('guard', Math.min(LOYALTY.guard[1], (c.jobs[JOB.soldier] / people) * LOYALTY.guard[0]));
  const customs = s.cultures.get(c.culture);
  const faith = leanOf(customs, 'spiritual');
  add('weary', tiredOf(s, k) * LOYALTY.weary * (1 + faith * CREED.spiritual.weary));
  add('creed', faith * CREED.spiritual.loyalty);
  const stand = creed ? standOf(creed, altar) : null;
  if (creed && creed === altar) add('gods', creedDef(creed).loyalty);
  if (stand) add(`altar.${stand}`, ALTAR[stand] * knob(c, 'altar'));
  add('teaching', (alms ? TENET.alms.loyalty : 0) + (teaches(creed, 'mercy') ? TENET.mercy.loyalty : 0) + (teaches(creed, 'crown') ? (stand === 'same' ? TENET.crown.loyal : TENET.crown.apart) : 0));
  if (c.race === k.race && customs !== s.cultures.of(s, k.id)) add('custom', CULTURE.rule);
  if (c.race !== k.race) add('foreign', LOYALTY.foreign + KINSHIP[c.race][k.race] * LOYALTY.kin);
  if (c.taken !== 0) add('conquered', LOYALTY.conquered[0] * Math.max(0, 1 - (s.tick - c.taken) / (LOYALTY.conquered[1] * TICKS_PER_YEAR)));
  add('sprawl', Math.max(LOYALTY.sprawl[2], Math.max(0, k.cities.length - LOYALTY.sprawl[0]) * LOYALTY.sprawl[1]));
  const over = s.auras.list.length === 0 ? 0 : s.auras.at(s.world, c.x, c.y);
  if (over & (1 << AURA_KIND.bless)) add('blessing', LOYALTY.blessing);
  if (over & (1 << AURA_KIND.curse)) add('curse', LOYALTY.curse);
  add('discord', quarrelOf(k));
  add('inspired', fervorOf(k));
  return list;
}

/** Why a city has had enough: loyalty sinks slowly, and what drove it down may be better by now. */
export function griefOf(s: Sim, k: Kingdom, c: City): ReadonlyArray<Reason<LoyaltyKey>> {
  const now = weighLoyalty(s, k, c);
  return sumOf(now) > c.loyalty && c.grief !== '' ? reasonsIn(c.grief) : now;
}

/** A little closer to where the reasons lead. */
export function settleLoyalty(s: Sim, k: Kingdom, c: City, ticks: number): void {
  const reasons = weighLoyalty(s, k, c);
  const aim = Math.max(0, Math.min(100, sumOf(reasons)));
  if (aim < c.loyalty && aim < UNREST.murmur) c.grief = because(reasons);
  const step = (LOYALTY.pace * ticks) / TICKS_PER_YEAR;
  c.loyalty = c.loyalty < aim ? Math.min(aim, c.loyalty + step) : Math.max(aim, c.loyalty - step);
}

/** How firmly a kingdom stands, from 0 to 100: what its cities think, each by the number of its people. */
export function stabilityOf(k: Kingdom): number {
  let [sum, people] = [0, 0];
  for (const c of k.cities) {
    sum += c.loyalty * Math.max(1, c.members.length);
    people += Math.max(1, c.members.length);
  }
  return people === 0 ? 0 : sum / people;
}

/** Where that is heading: the reasons of all cities, each by the number of its people. */
export function weighStability(s: Sim, k: Kingdom): Array<Reason<LoyaltyKey>> {
  const sums = new Map<LoyaltyKey, number>();
  let people = 0;
  for (const c of k.cities) people += Math.max(1, c.members.length);
  for (const c of k.cities) {
    const share = Math.max(1, c.members.length) / people;
    for (const { key, points } of weighLoyalty(s, k, c)) sums.set(key, (sums.get(key) ?? 0) + points * share);
  }
  return [...sums].map(([key, points]) => ({ key, points })).filter(({ points }) => Math.abs(points) >= 0.5);
}
