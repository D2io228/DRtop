import { ADULT, CALLING_OF, CALLINGS, FEATS, JOB, JOBS, LEGENDS, RACES, type Calling } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import { fameOf } from '../folk/Deeds';
import { likenessOf, type Likeness } from '../folk/Guise';
import { siblingsOf } from '../folk/Kin';
import { ageOf, lives, slotOf, type Deed, type Person } from '../folk/Person';
import { deedText } from './deeds';
import { fullName, realmName } from './names';

export type Lives = 'all' | 'living' | 'dead';

/** One of the notable people. */
export interface LegendRow {
  readonly id: number;
  readonly name: string;
  readonly likeness: Likeness;
  /** "Elven ruler of Shanieth, years 1 to 88". */
  readonly who: string;
  readonly fame: string;
  /** Their greatest deed, apart from what is said before. */
  readonly deed: string;
  readonly gone: boolean;
}

/** Somebody of the family, with their picture. */
export interface Relative {
  readonly id: number;
  readonly role: string;
  readonly name: string;
  readonly likeness: Likeness;
}

const worth = ({ key, n }: Deed): number => FEATS[key].points * n;

/** What somebody has done, the greatest first; what brought no renown is left out. */
export const greatest = ({ deeds }: Person): Deed[] => deeds.filter((deed) => worth(deed) > 0).sort((a, b) => worth(b) - worth(a) || a.first - b.first);

/** What somebody is known for above all. */
export function callingOf({ deeds }: Person): Calling {
  const sums: Record<Calling, number> = { crown: 0, sword: 0, faith: 0, craft: 0 };
  for (const deed of deeds) sums[CALLING_OF[FEATS[deed.key].key]] += worth(deed);
  return CALLINGS.reduce((best, calling) => (sums[calling] > sums[best] ? calling : best));
}

/** Everybody who has made a name for themselves, the most famous first. */
export function notable(s: Sim, which: Lives, callings: readonly Calling[]): Person[] {
  const list: Person[] = [];
  for (const p of s.folk.all) {
    if (!p || p.renown < LEGENDS.from || (which !== 'all' && lives(p) !== (which === 'living'))) continue;
    if (callings.length < CALLINGS.length && !callings.includes(callingOf(p))) continue;
    list.push(p);
  }
  return list.sort((a, b) => b.renown - a.renown || a.id - b.id);
}

/** The latest deed of a kind: whose crown it was, or which faith. */
const lastOf = ({ deeds }: Person, ...keys: string[]): Deed | undefined => deeds.filter(({ key }) => keys.includes(FEATS[key].key)).sort((a, b) => b.last - a.last)[0];

/** "ruler of Shanieth", "smith of Thornwell". */
function stationOf(s: Sim, p: Person): string {
  const [crown, faith] = [lastOf(p, 'crown', 'throne'), lastOf(p, 'faith')];
  if (faith && (!crown || callingOf(p) === 'faith')) return t('legends.prophet', { about: realmName(faith.about) });
  if (crown) return t('legends.ruler', { about: realmName(crown.about) });
  const { pool } = s.animals;
  const i = slotOf(s, p);
  const place = i < 0 ? p.home : (s.cities.get(pool.city[i])?.name ?? '');
  const job = i < 0 ? (p.guise?.job ?? JOB.none) : pool.job[i];
  if (job !== JOB.none) return t(place === '' ? 'legends.job.wild' : 'legends.job', { job: t(`job.${JOBS[job]}`).toLowerCase(), place });
  const young = ageOf(s, p) < ADULT[p.race];
  const sex = t(young ? (p.female ? 'sex.girl' : 'sex.boy') : p.female ? 'sex.woman' : 'sex.man');
  return t(place === '' ? 'legends.person.wild' : 'legends.person', { sex, place });
}

function spanOf(p: Person): string {
  const key = `legends.span${lives(p) ? '' : '.gone'}${p.born < 0 ? '.first' : ''}` as StrKey;
  return t(key, { from: yearOf(Math.max(0, p.born)), to: yearOf(Math.max(0, p.died)) });
}

/** What `stationOf` already says about somebody. */
const SAID = new Set(['crown', 'throne', 'faith']);

export function legendRow(s: Sim, p: Person): LegendRow {
  const deeds = greatest(p);
  const best = deeds.find(({ key }) => !SAID.has(FEATS[key].key)) ?? deeds[0];
  return {
    id: p.id, name: fullName(p), likeness: likenessOf(s, p), gone: !lives(p), fame: t(`fame.${fameOf(p)}`), deed: best ? deedText(best) : '',
    who: t('legends.who', { race: t(`adjective.${RACES[p.race].key}`), what: stationOf(s, p), span: spanOf(p) }),
  };
}

/** Parents, husbands and wives, children, brothers and sisters: as many as there is room for. */
export function relativesOf(s: Sim, p: Person): { faces: Relative[]; more: number } {
  const faces: Relative[] = [];
  const add = (id: number, roleOf: (other: Person) => StrKey): void => {
    const other = s.folk.get(id);
    if (other) faces.push({ id, role: t(roleOf(other)), name: other.name, likeness: likenessOf(s, other) });
  };
  add(p.mother, () => 'family.mother');
  add(p.father, () => 'family.father');
  for (const { to } of p.marriages) add(to, ({ female }) => (female ? 'family.wife' : 'family.husband'));
  for (const id of p.children) add(id, ({ female }) => (female ? 'story.daughter' : 'story.son'));
  for (const id of siblingsOf(s, p)) add(id, ({ female }) => (female ? 'family.sibling.sister' : 'family.sibling.brother'));
  return { faces: faces.slice(0, LEGENDS.family), more: Math.max(0, faces.length - LEGENDS.family) };
}
