import { LAVA, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { MOOD_OF_FIRE, type Volcano } from '../sim/Volcanoes';
import { dateOf } from './course';
import type { InspectorModel, InspectorRow } from './model';
import { percent, years } from './tile';

type Section = InspectorModel['sections'][number];

/** How the stone on a tile came to be, and how old it is. */
export function basaltReason(s: Sim, i: number): string {
  const age = s.lava.basalt.ageOf(i, s.tick) / TICKS_PER_YEAR;
  return age < 1 ? t('why.basalt') : t('why.basalt.when', { years: years(age) });
}

function moodRow(s: Sim, v: Volcano): InspectorRow {
  const label = t('inspect.volcano.state');
  switch (v.mood) {
    case MOOD_OF_FIRE.rising: return { label, value: t('inspect.volcano.rising'), why: t('inspect.volcano.rising.why') };
    case MOOD_OF_FIRE.erupting: return { label, value: t('inspect.volcano.erupting'), why: t('inspect.volcano.erupting.why') };
    case MOOD_OF_FIRE.stirring: return { label, value: t('inspect.volcano.stirring'), why: t('inspect.volcano.stirring.why') };
    default: return { label, value: t('inspect.volcano.asleep'), why: t('inspect.volcano.asleep.why', { years: years((s.tick - v.quiet) / TICKS_PER_YEAR) }) };
  }
}

function volcanoRows(s: Sim, v: Volcano): InspectorRow[] {
  const rows = [moodRow(s, v), { label: t('inspect.volcano.eruptions'), value: String(v.eruptions), why: t('inspect.volcano.eruptions.why', { date: dateOf(v.born) }) }];
  if (v.island !== '') rows.push({ label: t('inspect.volcano.island'), value: v.island, why: t('inspect.volcano.island.why') });
  if (v.dead + v.ruined > 0) rows.push({ label: t('inspect.volcano.toll'), value: t('inspect.volcano.toll.value', { dead: v.dead, ruined: v.ruined }) });
  return rows;
}

/** Everything that has to do with fire from below: the volcano, lava on its way, and cracks. */
export function upheavalSections(s: Sim, i: number): Section[] {
  const { world } = s;
  const list: Section[] = [];
  const rows: InspectorRow[] = [];
  const heat = world.lava[i] / 255;
  if (heat > 0) {
    const hot = heat > LAVA.crust;
    rows.push({ label: t('inspect.lava'), value: hot && heat > 0.7 ? t('inspect.lava.hot') : hot ? percent(heat) : t('inspect.lava.crust'), bar: heat, tone: 'bad', why: t(hot ? 'inspect.lava.flows' : 'inspect.lava.sets') });
  }
  if (world.rift[i] !== 0) rows.push({ label: t('inspect.rift'), value: t('inspect.rift.open'), why: t('inspect.rift.why') });
  const v = s.volcanoes.at((i % world.w) + 0.5, ((i / world.w) | 0) + 0.5);
  if (v) list.push({ label: t('inspect.volcano.name', { name: v.name }), rows: [...rows, ...volcanoRows(s, v)] });
  else if (rows.length > 0) list.push({ label: t('inspect.upheaval'), rows });
  return list;
}
