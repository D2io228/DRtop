import { FAME, FEATS, FEATS_MOST, GRADES, JOB, JOBS, RENOWN, SERMON, SKILL, TICKS_PER_YEAR, TITLES, type JobKey } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { fameOf, worth as renownOf } from '../folk/Deeds';
import type { Deed, Person } from '../folk/Person';
import { gradeOf, tradesOf } from '../folk/Skill';
import { findText } from './finds';
import type { InspectorModel, InspectorRow } from './model';
import { epithetOf, realmName } from './names';
import { signed, signedFine } from './stores';

/** Trades shown at most, and deeds. */
const SHOWN = 4;

/** What practice in a trade is good for, in numbers. */
function worth(job: number, level: number): string {
  const percent = (share: number): string => signed(Math.round(share * 100));
  const edge = level - SKILL.usual;
  switch (JOBS[job]) {
    case 'soldier': return t('inspect.skills.fight', { n: percent(level * SKILL.might) });
    case 'scholar': return t('inspect.skills.study', { n: percent(edge * SKILL.work) });
    case 'trader': return t('inspect.skills.trade', { n: percent(edge * SKILL.haggle) });
    case 'priest': return t('inspect.skills.preach', { n: signed(Math.round(level * SERMON.skill)) });
    case 'ruler': return t('inspect.skills.rule', { n: signed(Math.round((level - SKILL.crown) * SKILL.statecraft)) });
    default: {
      const n = Math.round(edge * SKILL.work * 100);
      return n === 0 ? t('inspect.skills.common') : t('inspect.skills.work', { n: signed(n) });
    }
  }
}

/** The trades somebody knows, the best first. `job` = the one they work in now, or -1. */
export function skillSection(p: Person, job: number, teacher: string): InspectorModel['sections'][number] {
  const rows: InspectorRow[] = tradesOf(p).slice(0, SHOWN).map((trade) => {
    const why = [worth(trade, p.skills[trade])];
    if (trade === job && teacher !== '') why.push(t('inspect.skills.taught', { name: teacher }));
    return { label: t(`job.${JOBS[trade]}`), value: t(`grade.${gradeOf(p.skills[trade])}`), bar: p.skills[trade], tone: 'plain', why: why.join(' ') };
  });
  return { label: t('inspect.skills'), rows: rows.length > 0 ? rows : [{ label: t('inspect.skills.none'), value: '', why: p.died < 0 ? t('inspect.skills.none.why') : undefined }] };
}

/** Who has mastered the trade somebody works in, in the same town; empty = nobody, or they are the master. */
export function teacherOf(s: Sim, i: number, city: City | null): string {
  const { pool } = s.animals;
  const { [i]: job } = pool.job;
  if (!city || job === JOB.none || city.masters[job] === 0 || s.folk.of(s, i).skills[job] >= GRADES[4].from) return '';
  const other = city.members.find((j) => j !== i && pool.job[j] === job && s.folk.of(s, j).skills[job] >= GRADES[4].from);
  return other === undefined ? '' : s.folk.of(s, other).name;
}

/** "Took Thornwell", "Felled 7 enemies". */
export function deedText({ key, about, n }: Deed): string {
  const { key: feat } = FEATS[key];
  switch (feat) {
    case 'master': return about === 'ruler' ? t('deed.master.ruler') : t('deed.master', { about: t(`job.${about as JobKey}`).toLowerCase() });
    case 'discovery': case 'insight': return t(`deed.${feat}`, { about: findText(about) });
    case 'age': return t('deed.age', { about: t(`era.${about as 'iron'}`) });
    case 'built': return t(n === 1 ? 'deed.built' : 'deed.built.many', { n, about: t(`building.${about as 'hall'}`).toLowerCase() });
    case 'beast': return t(n === 1 ? 'deed.beast' : 'deed.beast.many', { n, about: t(n === 1 ? `species.${about as 'wolf'}` : `species.${about as 'wolf'}.many`).toLowerCase() });
    case 'reign': case 'peace': return t(`deed.${feat}`, { about: realmName(about), n: n * RENOWN.reign });
    case 'crown': case 'throne': return t(`deed.${feat}`, { about: realmName(about) });
    case 'war': case 'pact': return t(n === 1 ? `deed.${feat}` : `deed.${feat}.many`, { about: realmName(about), n });
    case 'faith': return t('deed.faith', { about });
    case 'dragon': case 'stood': case 'champion': case 'settler': return t(`deed.${feat}`, { about });
    default: return t(n === 1 ? `deed.${feat}` : `deed.${feat}.many`, { about, n });
  }
}

function when({ key, first, last }: Deed): string {
  // Times are counted when they are over.
  const { [key]: feat } = FEATS;
  const lasted = feat.key === 'reign' || feat.key === 'peace' ? RENOWN.reign * TICKS_PER_YEAR : 0;
  const [from, to] = [yearOf(Math.max(0, first - lasted)), yearOf(last)];
  return from === to ? t('inspect.deeds.year', { n: from }) : t('inspect.deeds.years', { from, to });
}

/** "+22", or "+0.4" for small things. */
const brought = (points: number): string => (points <= 0 ? '' : points < 1 ? signedFine(points) : signed(points));

/** What somebody is known for, and by which name. The latest deeds come first. */
export function deedSection(p: Person): InspectorModel['sections'] {
  const fame = fameOf(p);
  if (p.deeds.length === 0) return [];
  const forgotten = p.renown - p.deeds.reduce((sum, deed) => sum + renownOf(deed), 0);
  const next = FAME[FAME.findIndex(({ key }) => key === fame) + 1];
  const why = [t(next ? 'inspect.fame.points' : 'inspect.fame.most', next ? { n: Math.round(p.renown), from: next.from, fame: t(`fame.${next.key}`).toLowerCase() } : { n: Math.round(p.renown) })];
  if (p.title >= 0) why.push(t('inspect.fame.title', { title: epithetOf(p.title), why: t(`epithet.${TITLES[p.title].key}.why`) }));
  else if (fame === 'nobody') why.push(t('inspect.fame.none'));
  return [{
    label: t('inspect.deeds'),
    rows: [
      { label: t('inspect.fame'), value: t(`fame.${fame}`), why: why.join(' ') },
      ...[...p.deeds].sort((a, b) => b.last - a.last).map((deed) => ({ label: deedText(deed), value: brought(renownOf(deed)), why: when(deed) })),
      ...(forgotten >= 0.5 ? [{ label: t('inspect.deeds.small'), value: brought(forgotten), why: t('inspect.deeds.small.why', { n: FEATS_MOST }) }] : []),
    ],
  }];
}

/** The masters of a town, one click away. */
export function masterRow(s: Sim, c: City): InspectorRow[] {
  const { pool } = s.animals;
  const list = c.members.map((i) => ({ p: s.folk.of(s, i), job: pool.job[i] })).filter(({ p, job }) => job !== JOB.none && p.died < 0 && p.skills[job] >= GRADES[4].from);
  if (list.length === 0) return [];
  list.sort((a, b) => b.p.renown - a.p.renown || a.p.id - b.p.id);
  const shown = list.slice(0, 8);
  return [{
    label: t('inspect.city.masters'), value: list.length > shown.length ? t('family.more', { n: list.length - shown.length }) : '', links: shown.map(({ p }) => ({ id: p.id, name: p.name, gone: false })),
    why: t('inspect.city.masters.why', { list: shown.map(({ p, job }) => `${p.name}: ${t(`job.${JOBS[job]}`).toLowerCase()}`).join(', '), n: Math.round(SKILL.taught * 100) }),
  }];
}
