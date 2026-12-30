import { ADULT, BEARS, TIE_ROOTS, WED } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { MatchKey } from '../folk/Couples';
import { siblingsOf, spouseOf } from '../folk/Kin';
import { ageOf, lives, slotOf, type Person, type Tie } from '../folk/Person';
import { isFriend, isRival } from '../folk/Ties';
import { listOf } from './grounds';
import type { InspectorModel, InspectorRow, PersonLink } from './model';
import { houseRow } from './house';
import { householdRows } from './line';
import { officeRow, standsRow } from './politics';
import { classRows } from './society';

/** Names in one row at most; the rest is counted. */
const NAMES = 12;

const linkTo = (p: Person): PersonLink => ({ id: p.id, name: p.name, gone: !lives(p) });

/** A row of names, with a word for one and a word for many. Those nobody remembers any more are left out. */
function people(s: Sim, one: string, many: string, ids: readonly number[], why?: string): InspectorRow[] {
  const all = ids.map((id) => s.folk.get(id)).filter((p): p is Person => p !== null);
  if (all.length === 0) return [];
  const more = all.length - NAMES;
  return [{ label: all.length === 1 ? one : many, value: more > 0 ? t('family.more', { n: more }) : '', links: all.slice(0, NAMES).map(linkTo), why }];
}

/** One row per wedding, the last one first. */
function marriages(s: Sim, p: Person): InspectorRow[] {
  return [...p.marriages].reverse().flatMap(({ to, since, until, why, by, because, arranged, warmth, end }) => {
    const other = s.folk.get(to);
    if (!other) return [];
    const list = listOf(because, 'suit.');
    const asked = by === p.id ? p : other;
    const reason = `${arranged ? `${t('family.arranged')} ` : ''}${t(`match.${why as Exclude<MatchKey, 'unlike' | 'age' | 'far'> | 'only'}`)}${list === '' ? '' : ` ${t('family.wed.saw', { name: asked.name, list })}`}`;
    const feels = t(warmth > 45 ? 'family.feels.deep' : warmth > 10 ? 'family.feels.warm' : warmth > -25 ? 'family.feels.cool' : 'family.feels.cold', { name: p.name });
    const note = until < 0 ? `${t('family.wed', { year: yearOf(since), why: reason })}${lives(p) ? ` ${feels}` : ''}` : end === 'divorce' ? t('family.wed.divorced', { from: yearOf(since), to: yearOf(until), why: reason }) : t('family.wed.past', { from: yearOf(since), to: yearOf(until), why: reason });
    return people(s, t(other.female ? 'family.wife' : 'family.husband'), '', [to], note);
  });
}

/** Why somebody who is alive has nobody by their side. */
function alone(s: Sim, p: Person): InspectorRow[] {
  if (!lives(p) || spouseOf(s, p)) return [];
  const age = ageOf(s, p);
  const last = s.folk.get(p.marriages.at(-1)?.to ?? 0);
  const value = age < ADULT[p.race] ? t('family.alone.young')
    : last && p.mourns > s.tick ? t('family.alone.mourns', { name: last.name })
      : t(age > BEARS[p.race] * WED.until ? 'family.alone.old' : 'family.alone.seeks');
  return [{ label: t('family.alone'), value: '', why: value }];
}

function family(s: Sim, p: Person): InspectorRow[] {
  const alive = p.children.filter((id) => slotOf(s, s.folk.get(id)) >= 0).length;
  const brothers = siblingsOf(s, p);
  const only = brothers.length === 1 ? s.folk.get(brothers[0]) : null;
  const rows = [
    ...houseRow(s, p),
    ...classRows(s, p),
    ...officeRow(s, p),
    ...standsRow(s, p),
    ...householdRows(s, p),
    ...alone(s, p),
    ...marriages(s, p),
    ...people(s, t('family.child'), t('family.children'), p.children, p.children.length > 1 ? t('family.children.why', { n: alive, all: p.children.length }) : undefined),
    ...people(s, t('family.fosters'), t('family.fosters'), p.fosters),
    ...people(s, t('family.foster'), '', p.foster === 0 ? [] : [p.foster], t('family.foster.why', { name: p.name })),
    ...people(s, t('family.mother'), '', [p.mother]),
    ...people(s, t('family.father'), '', [p.father]),
    ...people(s, t(only?.female ? 'family.sibling.sister' : 'family.sibling.brother'), t('family.siblings'), brothers),
  ];
  return rows.length > 0 ? rows : [{ label: t('family.none'), value: '', why: t('family.none.why') }];
}

/** Friends or rivals, and how it came to that. */
function ties(s: Sim, p: Person, kind: 'friend' | 'rival', test: (tie: Tie) => boolean): InspectorRow[] {
  const list = p.ties.filter((tie) => test(tie) && s.folk.get(tie.with)).sort((a, b) => Math.abs(b.warmth) - Math.abs(a.warmth));
  const why = list.map((tie) => t(`tie.${kind}.${TIE_ROOTS[tie.root]}`, { name: s.folk.get(tie.with)?.name ?? '' })).join(' ');
  return people(s, t(`tie.${kind}`), t(`tie.${kind}s`), list.map((tie) => tie.with), why);
}

/** Everybody who means something to somebody. */
export function familySections(s: Sim, p: Person): InspectorModel['sections'] {
  const close = [...ties(s, p, 'friend', isFriend), ...ties(s, p, 'rival', isRival)];
  return [
    { label: t('inspect.family'), rows: family(s, p) },
    { label: t('inspect.ties'), rows: close.length > 0 ? close : [{ label: t('tie.none'), value: '', why: lives(p) ? t('tie.none.why') : undefined }] },
  ];
}
