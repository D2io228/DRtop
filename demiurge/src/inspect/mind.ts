import { AIMS, MEMORIES, MEMORY_DEFS, NEED_KEYS, TEMPERS } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { Person } from '../folk/Person';
import { weightOf } from '../mind/Needs';
import { murderer } from '../mind/Recall';
import type { InspectorModel, InspectorRow } from './model';
import { percent, tone } from './tile';

type Section = InspectorModel['sections'][number];
/** Memories shown at once: those that are felt most. */
const SHOWN = 6;

/** What somebody wants, and how much of what they need they have. */
export function wishSection(s: Sim, p: Person): Section {
  const aim = AIMS[p.aim];
  const foe = aim === 'vengeance' ? s.folk.get(murderer(s, p))?.name ?? '' : '';
  const rows: InspectorRow[] = [{ label: t('inspect.wants'), value: t(`aim.${aim}`), why: t(`aim.${aim}.why`, { name: p.name, foe }) }];
  for (const [n, key] of NEED_KEYS.entries()) {
    const counts = weightOf(p, key) / weightOf({ ...p, temper: EVEN }, key);
    const weight = t(counts > 1.12 ? 'inspect.need.much' : counts < 0.88 ? 'inspect.need.less' : 'inspect.need.same');
    rows.push({ label: t(`need.${key}`), value: percent(p.needs[n]), bar: p.needs[n], tone: tone(p.needs[n]), why: t('inspect.need.why', { n: Math.round(p.needs[n] * 100), name: p.name, weight }) });
  }
  return { label: t('inspect.wishes'), rows };
}
const EVEN = new Float32Array(TEMPERS.length).fill(0.5);

export function temperSection(p: Person): Section {
  return {
    label: t('inspect.temper'),
    rows: TEMPERS.map((key, n) => ({
      label: t(`temper.${key}`), value: String(Math.round(p.temper[n] * 100)), bar: p.temper[n], tone: 'plain',
      why: t('temper.why', { n: Math.round(p.temper[n] * 100), what: t(`temper.${key}.what`) }),
    })),
  };
}

export function memorySection(s: Sim, p: Person): Section {
  const list = [...p.memories].sort((a, b) => Math.abs(b.feeling) - Math.abs(a.feeling)).slice(0, SHOWN);
  const rows = list.map(({ key, about, who, tick, feeling }): InspectorRow => {
    const { key: name } = MEMORIES[key];
    const by = who === 0 ? '' : s.folk.get(who)?.name ?? '';
    const why = [t(feeling >= 0 ? 'memory.feels.good' : 'memory.feels.bad', { n: Math.round(feeling) })];
    if (by !== '' && (name === 'slain' || name === 'hunger')) why.unshift(t(`memory.${name}.by`, { by }));
    if (MEMORY_DEFS[key].fear > 0) why.push(t('memory.fear'));
    return { label: tick < 0 ? t('inspect.memory.before') : t('inspect.memory.year', { n: yearOf(tick) }), value: t(`memory.${name}`, { name: about }), why: why.join(' ') };
  });
  return { label: t('inspect.memories'), rows: rows.length > 0 ? rows : [{ label: t('inspect.memories.none'), value: '', why: t('inspect.memories.none.why') }] };
}
