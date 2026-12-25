import { GIFTS, JOB, TRAIT_DEFS, TRAIT_GIFTS, TRAITS } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { ROOT } from '../folk/Person';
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

/** What kind of person somebody is: one row per trait, what it does, and from whom they have it. */
export function natureSection(s: Sim, i: number): InspectorModel['sections'][number] {
  const { pool } = s.animals;
  const { roots } = s.folk.of(s, i);
  const crowned = pool.job[i] === JOB.ruler && pool.state[i] !== STATE.dead;
  const rows = traitsOf(s, i).map((trait, n): InspectorRow => {
    const { key } = TRAITS[trait];
    const why = [t(`nature.${key}`), n < roots.length ? effects(trait) : t('inspect.nature.given')];
    if (n < roots.length && roots[n] !== ROOT.own) why.push(t(roots[n] === ROOT.mother ? 'inspect.nature.mother' : 'inspect.nature.father'));
    if (crowned) why.push(t('inspect.nature.crown', { why: t(`trait.${key}.why`, { n: Math.round(Math.abs(TRAIT_DEFS[trait].wit) * 100) }) }));
    return { label: t(`trait.${key}`), value: '', why: why.join(' ') };
  });
  return { label: t('inspect.nature'), rows };
}

/** When and where somebody was born, and to whom. */
export function birthRow(s: Sim, i: number): InspectorRow {
  const { born, birthplace, mother, father } = s.folk.of(s, i);
  const nameOf = (id: number): string => s.folk.get(id)?.name ?? t('inspect.born.nobody');
  const parents = { mother: nameOf(mother), father: nameOf(father), place: birthplace };
  return {
    label: t('inspect.born'),
    value: born < 0 ? t('inspect.born.before') : t('inspect.born.year', { n: yearOf(born) }),
    why: mother === 0 ? t('inspect.born.unknown') : t(birthplace === '' ? 'inspect.born.wild' : 'inspect.born.in', parents),
  };
}
