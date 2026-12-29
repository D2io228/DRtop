import { ADULT, AIM, AIMS, FIRST_RACE, JOB, MOVING, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, type City } from '../civ/City';
import { follow, neighbors, settled } from '../folk/Couples';
import { spouseOf } from '../folk/Kin';
import { slotOf, type Person } from '../folk/Person';
import { sumOf, type Reason } from '../realm/Opinions';
import { fearOf, kinOf, recall } from './Recall';

export type MoveKey = 'food' | 'bed' | 'danger' | 'roots' | 'gold' | 'kin' | 'habit' | 'far' | 'foreign' | 'love';

const RESTLESS: ReadonlySet<number> = new Set([AIM.food, AIM.home, AIM.haven, AIM.roots, AIM.riches, AIM.love]);
const DECISIONS = TICKS_PER_YEAR / 40;

const larder = (c: City): number => (c.famine ? 0 : Math.min(1, foodOf(c) / Math.max(1, hungerOf(c) * 0.5)));
const wealth = (c: City): number => Math.min(1, c.equipped * 0.5 + (c.stock[7] / Math.max(1, c.members.length)) * 0.7 + c.rank * 0.1);

/** Everything that draws a family to another town, or keeps it where it is. */
export function weighMove(s: Sim, p: Person, from: City, to: City): Array<Reason<MoveKey>> {
  const kin = kinOf(s, p).map((id) => s.folk.get(id)).filter((one) => one !== null && one.died < 0);
  const at = (c: City): number => kin.filter((one) => s.animals.pool.city[slotOf(s, one)] === c.id).length;
  const aim = AIMS[p.aim];
  const beds = (c: City): number => (c.beds > c.members.length ? 1 : 0);
  return ([
    { key: 'food', points: (larder(to) - larder(from)) * MOVING.food * (aim === 'food' ? 1 : 0.3) },
    { key: 'bed', points: aim === 'home' ? (beds(to) - beds(from)) * MOVING.bed : beds(to) * 4 - 4 },
    { key: 'danger', points: aim === 'haven' ? (fearOf(s, p, from.name) - fearOf(s, p, to.name)) * MOVING.danger * 2 : 0 },
    { key: 'roots', points: aim === 'roots' && (to.name === p.birthplace || (to.culture === p.culture && from.culture !== p.culture)) ? MOVING.roots : 0 },
    { key: 'gold', points: (wealth(to) - wealth(from)) * MOVING.gold * (aim === 'riches' ? 2.5 : 0.5) },
    { key: 'love', points: aim === 'love' && to.members.length > from.members.length ? MOVING.love : 0 },
    { key: 'kin', points: Math.max(-2, Math.min(2, at(to) - at(from) * 0.5)) * MOVING.kin * 0.5 },
    { key: 'habit', points: MOVING.habit * (0.5 + p.temper[9]) },
    { key: 'far', points: Math.hypot(to.x - from.x, to.y - from.y) * MOVING.far },
    { key: 'foreign', points: to.realm === from.realm ? 0 : MOVING.foreign },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.5);
}

/** Now and then a family that has wanted something for long goes where it may find it. */
export function wander(s: Sim, c: City): void {
  const { pool } = s.animals;
  if (c.members.length < MOVING.few || c.locked !== 0 || s.sieges.of(c.id)) return;
  if (s.rng.float() * DECISIONS > c.members.length * MOVING.most) return;
  const i = c.members[s.rng.int(0, c.members.length - 1)];
  if (pool.alive[i] === 0 || pool.city[i] !== c.id || pool.job[i] === JOB.ruler || pool.hero[i] !== 0 || pool.age[i] < ADULT[pool.species[i] - FIRST_RACE] || !settled(s, i)) return;
  const p = s.folk.of(s, i);
  if (!RESTLESS.has(p.aim) || s.tick - p.aimSince < MOVING.years * TICKS_PER_YEAR || s.faiths.isProphet(p)) return;
  const mate = slotOf(s, spouseOf(s, p));
  if (mate >= 0 && (pool.job[mate] === JOB.ruler || !settled(s, mate))) return;
  let best: City | null = null;
  let most: number = MOVING.least;
  for (const to of s.cities.list) {
    if (to === c || to.members.length === 0 || to.locked !== 0 || !neighbors(s, c, to, MOVING.reach)) continue;
    const points = sumOf(weighMove(s, p, c, to));
    if (points <= most) continue;
    most = points;
    best = to;
  }
  if (!best) return;
  const company = mate >= 0 && pool.city[mate] === c.id ? [i, mate] : [i];
  for (const one of company) follow(s, one, best);
  for (const one of company) recall(s, s.folk.of(s, one), 'moved', c.name);
  c.gone++;
  best.come++;
}
