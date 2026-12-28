import { GIFTS, JOB, TRAIT_DEFS, TRAIT_GIFTS, TRAITS } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { ORIGIN, ROOT, type Person } from '../folk/Person';
import { traitsOf } from '../realm/Character';
import { STATE } from '../sim/Creatures';
import type { InspectorModel, InspectorRow } from './model';
import { signed } from './stores';

/** "Blows +25 %, harm taken −10 %." Everything a trait does to the one who has it. */
function effects(trait: number): string {
  const gifts = TRAIT_GIFTS[trait];
  const parts = GIFTS.filter((key) => gifts[key] !== 0).map((key) => {
    const n = Math.round(gifts[key] * 100);
    return t(`gift.${key}`, { n: key === 'luck' ? n : signed(n) });
  });
  const list = parts.join(', ');
  return t('inspect.nature.effects', { gifts: list.charAt(0).toUpperCase() + list.slice(1) });
}

/** From whom somebody has a trait, by ROOT. */
const FROM = ['inspect.nature.own', 'inspect.nature.mother', 'inspect.nature.father', 'inspect.nature.notMother', 'inspect.nature.notFather'] as const;

/** What kind of person somebody is: one row per trait, what it does, and from whom they have it. */
export function natureRows({ traits, roots, mother, father }: Pick<Person, 'traits' | 'roots' | 'mother' | 'father'>, crowned: boolean): InspectorRow[] {
  return traits.map((trait, n) => {
    const { key } = TRAITS[trait];
    const why = [t(`nature.${key}`), n < roots.length ? effects(trait) : t('inspect.nature.given')];
    // Whoever has no known parents has nobody to have it from.
    if (n < roots.length && (roots[n] !== ROOT.own || mother + father > 0)) why.push(t(FROM[roots[n]]));
    if (crowned) why.push(t('inspect.nature.crown', { why: t(`trait.${key}.why`, { n: Math.round(Math.abs(TRAIT_DEFS[trait].wit) * 100) }) }));
    return { label: t(`trait.${key}`), value: '', why: why.join(' ') };
  });
}

/** The character of somebody who is alive, or whose body still lies there. */
export function natureSection(s: Sim, i: number): InspectorModel['sections'][number] {
  const { job, state } = s.animals.pool;
  return { label: t('inspect.character'), rows: natureRows({ ...s.folk.of(s, i), traits: traitsOf(s, i) }, job[i] === JOB.ruler && state[i] !== STATE.dead) };
}

/** When and where somebody was born. */
export function birthRow({ born, birthplace, origin }: Person): InspectorRow {
  const why = origin === ORIGIN.afar ? t('inspect.born.afar') : origin === ORIGIN.first ? t('inspect.born.first') : birthplace === '' ? t('inspect.born.wild') : t('inspect.born.in', { place: birthplace });
  return { label: t('inspect.born'), value: born < 0 ? t('inspect.born.before') : t('inspect.born.year', { n: yearOf(born) }), why };
}
