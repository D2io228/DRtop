import { yearOf } from '../engine/Calendar';
import { BUILDING, CANALS, DITCH, LORE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { bogsOf, isFresh, thirsty, type Canal } from '../town/Canals';
import { STAND } from '../world/Building';
import { percent } from './tile';
import type { InspectorRow } from './model';

/** What a town has dug, what it does, or why there is nothing. */
export function canalRows(s: Sim, c: City): InspectorRow[] {
  const own = s.waterworks.of(c.id);
  if (own.length === 0) return [{ label: t('inspect.canals'), value: t('inspect.canals.none'), why: t(`inspect.canals.${whyNone(s, c)}`) }];
  const rows = own.map((canal) => canalRow(s, canal));
  if (c.buildings.some((b) => b.type === BUILDING.reservoir && b.stand === STAND.whole)) {
    rows.push({ label: t('inspect.basin'), value: percent(c.basin), bar: c.basin, tone: c.basin > 0.4 ? 'good' : 'bad', why: t('inspect.basin.why') });
  }
  return rows;
}

function whyNone(s: Sim, c: City): 'wet' | 'young' | 'far' | 'soon' {
  const wants = thirsty(s, c).length >= CANALS.fields || bogsOf(s, c).length >= CANALS.bog;
  if (!wants) return 'wet';
  if (c.ages[LORE.farming] < CANALS.age) return 'young';
  return s.waterworks.refused.has(c.id) ? 'far' : 'soon';
}

function canalRow(s: Sim, canal: Canal): InspectorRow {
  const { world } = s;
  const label = t(canal.kind === 'drain' ? 'inspect.drain' : 'inspect.canal');
  const all = canal.tiles.length;
  if (canal.opened < 0) {
    const n = canal.tiles.filter((i) => world.ditch[i] !== DITCH.none).length;
    return { label, value: t('inspect.canal.work', { n, all }), bar: n / all, tone: 'plain', why: t(canal.kind === 'drain' ? 'inspect.canal.work.drain' : 'inspect.canal.work.why') };
  }
  const year = yearOf(canal.opened);
  if (!canal.runs) return { label, value: t('inspect.canal.dry'), tone: 'bad', why: t(isFresh(world, canal.source) ? 'inspect.canal.dry.why' : 'inspect.canal.moved') };
  if (canal.kind === 'drain') return { label, value: t('inspect.canal.dries'), tone: 'good', why: t('inspect.canal.dries.why', { all, year }) };
  return { label, value: t('inspect.canal.runs', { n: canal.serves }), tone: 'good', why: t('inspect.canal.runs.why', { all, year }) };
}

/** What a tile has to do with it. */
export function ditchRows({ world }: Sim, i: number): InspectorRow[] {
  const { ditch: { [i]: ditch } } = world;
  if (ditch !== DITCH.none) return [{ label: t('inspect.ditch'), value: t(ditch === DITCH.full ? 'inspect.ditch.full' : ditch === DITCH.drain ? 'inspect.ditch.drain' : 'inspect.ditch.dug') }];
  if (world.field[i] === 0 || world.watered[i] === 0) return [];
  return [{ label: t('inspect.watered'), value: t('inspect.watered.value'), tone: 'good', why: t('inspect.watered.why') }];
}
