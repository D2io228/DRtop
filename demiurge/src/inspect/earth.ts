import { BIOME, DUNE, EARTH } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { InspectorRow } from './model';
import { percent } from './tile';

/** Metres of one slab of sand. */
const SLAB = 1.5;

/** What feet, rain and wind have made of the ground. */
export function earthRows({ world }: Sim, i: number): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const pressed = world.packed[i] / 255;
  if (world.mud[i] !== 0) rows.push({ label: t('inspect.earth'), value: t('inspect.earth.mud'), tone: 'bad', why: t('inspect.earth.mud.why', { n: Math.round((1 - EARTH.mud.pace) * 100) }) });
  else if (pressed > 0.12) rows.push({ label: t('inspect.earth'), value: t('inspect.earth.pressed', { n: percent(pressed) }), bar: pressed, tone: 'fair', why: t('inspect.earth.pressed.why', { n: percent(pressed * EARTH.sheds) }) });
  const sand = world.dune[i] / DUNE.slab;
  if (sand >= 1) rows.push({ label: t('inspect.dune'), value: t('inspect.dune.value', { n: (sand * SLAB).toFixed(1) }), why: t(world.biome[i] === BIOME.desert ? 'inspect.dune.why' : 'inspect.dune.far') });
  if (world.bog[i] > 6) rows.push({ label: t('inspect.bog'), value: percent(world.bog[i] / EARTH.bog.most), bar: world.bog[i] / EARTH.bog.most, tone: 'plain', why: t('inspect.bog.why') });
  return rows;
}
