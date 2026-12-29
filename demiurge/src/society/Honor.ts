import { BUILDING, CLASS, CLASS_DEFS, CLASS_OF, HONOR, JOB, MARKET, ORGAN, PEERAGE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { lives, type Person } from '../folk/Person';
import type { Family } from '../family/Families';
import { officeOf } from '../politics/Bodies';
import { sumOf, type Reason } from '../realm/Opinions';

export type HonorKey = 'trade' | 'skill' | 'wealth' | 'estate' | 'fame' | 'noble' | 'blood' | 'crown' | 'poor' | 'clan';

/** Is this somebody who wears a crown, or a child of theirs? */
export const royal = (s: Sim, p: Person): boolean => p.house !== 0 && p.branch <= 1 && s.houses.get(p.house)?.reigns.at(-1)?.until === -1;

/** What each of them has, compared with what people in this town usually have, in doublings. */
function riches(s: Sim, f: Family): number {
  const c = s.cities.get(f.city);
  if (!c) return 0;
  const usual = Math.max(MARKET.norm * c.level * 0.5, c.wealth / Math.max(1, c.members.length));
  return Math.log2((f.purse / Math.max(1, f.members.length) + usual * 0.15) / usual);
}

/** Everything a family is honored for in its town. */
export function weighHonor(s: Sim, f: Family): Array<Reason<HonorKey>> {
  let [renown, skill, crowned, blood] = [0, 0, false, false];
  for (const id of f.members) {
    const p = s.folk.get(id);
    if (!p) continue;
    renown += p.renown;
    skill = Math.max(skill, p.skills[f.trade] ?? 0);
    crowned ||= royal(s, p);
    blood ||= p.house !== 0;
  }
  const manor = f.estate.some((id) => s.world.buildings[id]?.type === BUILDING.manor);
  const clan = s.clans.of(f.line);
  return ([
    { key: 'trade', points: CLASS_DEFS[CLASS_OF[f.trade]].weight * HONOR.trade },
    { key: 'skill', points: skill * HONOR.skill },
    { key: 'wealth', points: Math.max(HONOR.least, Math.min(HONOR.most, riches(s, f) * HONOR.wealth)) },
    { key: 'estate', points: Math.min(HONOR.estates, f.estate.length * HONOR.estate) + (manor ? HONOR.manor : 0) },
    { key: 'fame', points: Math.min(1, renown / HONOR.renown) * HONOR.fame },
    { key: 'noble', points: f.noble >= 0 ? HONOR.noble : 0 },
    { key: 'blood', points: blood && !crowned ? HONOR.blood : 0 },
    { key: 'crown', points: crowned ? HONOR.crown : 0 },
    { key: 'poor', points: -f.poor * HONOR.poor },
    { key: 'clan', points: clan ? (clan.power / 100) * HONOR.clan : 0 },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.005);
}

/** The class a family belongs to right now. */
function classOf(s: Sim, f: Family): number {
  if (f.members.some((id) => {
    const p = s.folk.get(id);
    return p !== null && royal(s, p);
  })) return CLASS.royal;
  if (f.noble >= 0) return CLASS.nobles;
  // Who is paid by the state lives as its officials do, whatever they did before.
  const head = s.folk.get(f.head);
  if (head && lives(head) && (officeOf(s, head)?.body.kind ?? 0) >= ORGAN.treasury) return CLASS.officials;
  if (f.estate.length === 0 && f.poor > (f.rank === CLASS.destitute ? HONOR.rises : HONOR.falls)) return CLASS.destitute;
  if (f.trade === JOB.none && f.rank > CLASS.destitute && f.rank < CLASS.officials) return f.rank;
  const own = CLASS_OF[f.trade];
  if (own !== CLASS.crafts) return own;
  let works = 0;
  for (const id of f.estate) {
    const type = s.world.buildings[id]?.type;
    if (type !== undefined && type !== BUILDING.house && type !== BUILDING.manor) works++;
  }
  return works >= HONOR.works ? CLASS.merchants : own;
}

/** Twice a year: what do people think of a family, and where does it belong? */
export function place(s: Sim, f: Family, years: number): void {
  const goal = Math.max(0, Math.min(1, sumOf(weighHonor(s, f))));
  f.honor += (goal - f.honor) * Math.min(1, f.past.length === 0 ? 1 : HONOR.pace * years);
  const old = f.rank;
  // Children and grandchildren of a ruler stay noble when the crown goes to somebody else.
  if (old === CLASS.royal && f.noble < 0 && classOf(s, f) !== CLASS.royal && f.honor >= PEERAGE.honor * 0.7) f.noble = s.tick;
  const rank = classOf(s, f);
  if (rank === old && f.past.length > 0) return;
  f.rank = rank;
  f.past.push({ tick: s.tick, rank });
  if (f.past.length > HONOR.past) f.past.splice(1, 1);
  if (f.past.length > 1) s.clans.count[CLASS_DEFS[rank].weight > CLASS_DEFS[old].weight ? 'risen' : 'fallen']++;
}

/** The class of somebody: that of the family they live in. */
export const rankOf = (s: Sim, p: Person): number => (royal(s, p) ? CLASS.royal : (s.families.of(p)?.rank ?? CLASS_OF[JOB.none]));
/** What a name in this class is worth, 0..1. */
export const weightOfClass = (s: Sim, p: Person): number => CLASS_DEFS[rankOf(s, p)].weight;
export const alive = (s: Sim, f: Family): Person[] => f.members.map((id) => s.folk.get(id)).filter((p): p is Person => p !== null && lives(p));
