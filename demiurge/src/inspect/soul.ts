import { ADULT, RACES } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { likenessOf } from '../folk/Guise';
import { ageOf, type Person } from '../folk/Person';
import { cultureRow } from './culture';
import { faithRow } from './faith';
import { deedSection, skillSection } from './deeds';
import { familySections } from './family';
import { memorySection, temperSection } from './mind';
import type { InspectorModel } from './model';
import { fullName } from './names';
import { afterRow, immuneRows } from './plague';
import { birthRow, natureRows } from './nature';

/** What is remembered of somebody whose body is gone. */
export function describeSoul(s: Sim, p: Person): InspectorModel {
  const { key } = RACES[p.race];
  const age = Math.floor(ageOf(s, p));
  const sex = t(age < ADULT[p.race] ? (p.female ? 'sex.girl' : 'sex.boy') : p.female ? 'sex.woman' : 'sex.man');
  const words = { race: t(`adjective.${key}`), sex, from: yearOf(p.born), to: yearOf(p.died) };
  return {
    key: `person ${p.id}`,
    title: fullName(p),
    subtitle: t(p.born < 0 ? 'soul.subtitle.before' : 'soul.subtitle', words),
    icon: key,
    likeness: likenessOf(s, p),
    sections: [
      {
        label: t('inspect.life'),
        rows: [
          birthRow(p),
          ...cultureRow(s, p.culture),
          ...faithRow(s, p),
          { label: t('soul.died'), value: t('inspect.born.year', { n: yearOf(p.died) }), why: t('soul.died.why', { cause: t(`end.${p.cause ?? 'age'}`), n: age }) },
          ...afterRow(s, p),
          ...immuneRows(s, p),
          { label: t('soul.home'), value: p.home || t('soul.home.wild') },
        ],
      },
      ...deedSection(p),
      memorySection(s, p),
      { label: t('inspect.character'), rows: natureRows(p, false) },
      temperSection(p),
      skillSection(p, -1, ''),
      ...familySections(s, p),
    ],
    actions: [],
  };
}
