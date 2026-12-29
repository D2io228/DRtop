import { CLANS, FATES, HOUSE, JOB, LAW, LAWS, RACES, RENOWN, RULER, type ClaimKey, type LawKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { mightOf } from '../civ/Combat';
import type { Kingdom } from '../civ/Kingdoms';
import { siblingsOf } from '../folk/Kin';
import type { Person } from '../folk/Person';
import { isFriend, those } from '../folk/Ties';
import { STATE } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import { leaning, traitsOf } from './Character';
import { sumOf, type Reason } from './Opinions';
import { leansTo } from '../mind/Temper';
import { formOf } from '../politics/State';

/** How close somebody is to the last ruler, the closest first. */
export const BLOOD = ['child', 'grandchild', 'sibling', 'house'] as const;
export type BloodKey = (typeof BLOOD)[number];
export type ClaimReason = BloodKey | 'place' | 'age' | 'fame' | 'trade' | 'charm' | 'friends' | 'hero' | 'arm' | 'will' | 'clan';

/** Somebody who could wear the crown. */
export interface Claimant {
  readonly i: number;
  readonly points: number;
  /** A child of the last ruler. */
  readonly heir: boolean;
  readonly blood: BloodKey | null;
  readonly reasons: ReadonlyArray<Reason<ClaimReason>>;
}

const HONORED = RACES.map(({ key }) => JOB[RULER.honors[key]]);

/** What the people of the capital are used to. */
export const customOf = (s: Sim, k: Kingdom): LawKey => LAWS[s.cultures.of(s, k.id)?.law ?? 0];

/** Who follows a ruler: the form of rule decides, or the custom of the people of the capital. */
export function lawOf(s: Sim, k: Kingdom): LawKey {
  const custom = customOf(s, k);
  const st = s.states.of(k.id);
  if (!st) return custom;
  const { heir, blood } = formOf(st);
  return heir ?? (blood && LAW[custom].blood === 'none' ? 'eldest' : custom);
}

function bloodOf(p: Person, last: Person | null, siblings: readonly number[]): BloodKey | null {
  if (!last || p === last) return null;
  if (p.mother === last.id || p.father === last.id) return 'child';
  if (last.children.some((id) => id !== 0 && (p.mother === id || p.father === id))) return 'grandchild';
  if (siblings.includes(p.id)) return 'sibling';
  return p.house !== 0 && p.house === last.house ? 'house' : null;
}

/** Everything somebody has beside their blood. */
function merits(s: Sim, k: Kingdom, i: number, p: Person): Array<Reason<ClaimReason>> {
  const { pool } = s.animals;
  const { claim } = RULER;
  const clan = s.clans.ofPerson(p);
  return [
    { key: 'age', points: Math.min(pool.age[i], 50) * claim.year },
    { key: 'fame', points: Math.min(RENOWN.claim[1], p.renown * RENOWN.claim[0]) },
    { key: 'trade', points: pool.job[i] === HONORED[k.race] ? claim.honored : 0 },
    { key: 'charm', points: leaning(traitsOf(s, i), 'charm') * claim.charm },
    { key: 'will', points: (leansTo(p, 'ambition') + leansTo(p, 'charisma') * 0.7) * claim.will },
    { key: 'friends', points: those(s, p, isFriend).length * claim.friend },
    { key: 'clan', points: clan ? (clan.power / 100) * CLANS.claim * (clan.aim === 'throne' ? 1.4 : 1) : 0 },
    { key: 'hero', points: pool.hero[i] !== 0 ? FATES.hero.claim : 0 },
  ];
}

/** Everybody who could follow, the strongest claim by the law first. */
export function claimants(s: Sim, k: Kingdom, key: LawKey = lawOf(s, k)): Claimant[] {
  const { pool } = s.animals;
  const law = LAW[key];
  const last = s.folk.get(k.ruler?.person ?? 0);
  const siblings = last ? siblingsOf(s, last) : [];
  const seat = s.cities.get(k.capital);
  const land = seat ? s.world.landmass[s.world.at(seat.x, seat.y)] : -1;
  const list: Array<{ i: number; p: Person; blood: BloodKey | null }> = [];
  for (const c of k.cities) {
    if (s.world.landmass[s.world.at(c.x, c.y)] !== land) continue;
    for (const i of c.members) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.city[i] !== c.id) continue;
      const p = s.folk.of(s, i);
      const blood = bloodOf(p, last, siblings);
      const oldest = key === 'elder' && blood !== null ? HOUSE.oldest : RULER.oldest;
      if (pool.age[i] < MATURITY[pool.species[i]] * (blood === null ? 1 : law.blood === 'line' && blood === 'child' ? HOUSE.child : RULER.heirFrom) || pool.age[i] > pool.life[i] * oldest) continue;
      list.push({ i, p, blood });
    }
  }
  // The line: by closeness, then by what the law puts first, then by age.
  const first = (p: Person): number => (law.before === null || p.female === (law.before === 'daughters') ? 0 : 1);
  const line = list.filter(({ blood }) => blood !== null).sort((a, b) =>
    (law.near ? BLOOD.indexOf(a.blood ?? 'house') - BLOOD.indexOf(b.blood ?? 'house') : 0) || first(a.p) - first(b.p) || (a.p.born - b.p.born) * (law.youngest ? -1 : 1) || a.p.id - b.p.id);
  const all = list.map((one): Claimant & { place: number } => {
    const { i, p, blood } = one;
    const place = blood === null ? -1 : line.indexOf(one);
    const reasons: Array<Reason<ClaimReason>> = [];
    if (blood !== null && law.blood === 'line') reasons.push({ key: blood, points: HOUSE.blood }, { key: 'place', points: -Math.min(HOUSE.blood - HOUSE.least, place * HOUSE.place) });
    else {
      if (blood !== null && law.blood === 'house') reasons.push({ key: blood, points: HOUSE.worthy });
      else if (blood === 'child') reasons.push({ key: blood, points: HOUSE.known });
      reasons.push(...merits(s, k, i, p));
      if (law.might > 0) reasons.push({ key: 'arm', points: mightOf(s, i) * law.might });
    }
    const told = reasons.filter(({ points }) => Math.abs(points) >= 0.05);
    return { i, points: sumOf(told), heir: blood === 'child', blood, reasons: told, place };
  });
  return all.sort((a, b) => b.points - a.points || a.place - b.place || a.i - b.i);
}

/** In a word: how did this one come to the throne? */
export function claimBy(key: LawKey, { blood }: Claimant): ClaimKey {
  if (key === 'might') return 'strongest';
  if (key === 'council') return 'elected';
  if (blood === null) return 'council';
  return key === 'worthy' ? 'worthiest' : blood === 'child' ? 'child' : 'house';
}
