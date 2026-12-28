import type { City } from '../civ/City';
import { dikeShare } from '../civ/Dikes';
import { DIKES, FORCES, TICKS_PER_YEAR, WATCH } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { floodSource, storyOf } from '../physics/Origin';
import type { InspectorModel, InspectorRow } from './model';

const yearOf = (tick: number): number => Math.floor(tick / TICKS_PER_YEAR) + 1;
/** Metres with one digit. */
const metres = (height: number): string => String(Math.round(height * FORCES.meters * 10) / 10);

/** What a town remembers of floods, and what it does about them. Nothing for towns that have never seen one. */
export function waterSection(s: Sim, c: City): InspectorModel['sections'] {
  const { high } = c;
  if (!high) return [];
  const { world } = s;
  const year = yearOf(high.last);
  const above = high.mark - world.height[world.at(c.x, c.y)];
  const why = t(`flood.why.${floodSource(high.source)}`);
  const rows: InspectorRow[] = [
    {
      label: t('inspect.water.floods'),
      value: high.times === 1 ? t('inspect.water.floods.one', { year }) : t('inspect.water.floods.many', { n: high.times, year }),
      why: t(above >= 0 ? 'inspect.water.floods.why' : 'inspect.water.floods.below', { why, m: metres(Math.abs(above)) }),
    },
    {
      label: t('inspect.water.lives'), value: high.lost === 0 ? t('inspect.water.lives.none') : String(high.lost), tone: high.lost === 0 ? 'good' : 'bad',
      why: high.before < 0 ? t('inspect.water.lives.why') : t(high.lost >= high.before ? 'inspect.water.lives.more' : high.fled > 0 ? 'inspect.water.lives.less' : high.dike ? 'inspect.water.lives.less.dike' : 'inspect.water.lives.more', { n: high.before }),
    },
    watchRow(s, c),
    dikeRow(s, c),
  ];
  return [{ label: t('inspect.waters'), rows }];
}

function watchRow(s: Sim, c: City): InspectorRow {
  const high = c.high!;
  const label = t('inspect.water.watch');
  const n = Math.round(Math.hypot(high.safeX - c.x, high.safeY - c.y));
  if (s.tick < high.until) return { label, value: t('inspect.water.watch.now'), tone: 'bad', why: t('inspect.water.watch.now.why', { n }) };
  const known = t(high.source === 'sea' || high.source === 'wave' ? 'inspect.water.watch.on.sea' : 'inspect.water.watch.on.river', { n });
  const rung = high.fled === 0 ? '' : ` ${high.fled === 1 ? t('inspect.water.watch.fled.one') : t('inspect.water.watch.fled', { n: high.fled })}`;
  return { label, value: t('inspect.water.watch.on'), tone: 'good', why: known + rung };
}

function dikeRow(s: Sim, c: City): InspectorRow {
  const { dike, mark } = c.high!;
  const label = t('inspect.water.dike');
  if (!dike) {
    const ground = s.world.height[s.world.at(c.x, c.y)];
    const why = c.buildings.length < DIKES.houses ? 'small' : mark - ground > DIKES.most * 2 ? 'high' : 'dry';
    return { label, value: t('inspect.water.dike.none'), why: t(`inspect.water.dike.${why}`) };
  }
  if (dike.closed >= 0) {
    let most = 0;
    for (const [k, i] of dike.tiles.entries()) most = Math.max(most, s.world.height[i] - dike.ground[k]);
    return { label, value: t('inspect.water.dike.closed'), tone: 'good', why: t('inspect.water.dike.closed.why', { n: dike.tiles.length, m: metres(most) }) };
  }
  const done = dikeShare(s, dike);
  return { label, value: t('inspect.water.dike.work', { n: Math.round(done * 100) }), bar: done, tone: 'plain', why: t('inspect.water.dike.work.why') };
}

/** The dike a tile belongs to, if it is one. */
export function dikeRows(s: Sim, i: number): InspectorRow[] {
  const c = s.cities.get(s.world.owner[i]);
  const dike = c?.high?.dike;
  const k = dike ? dike.tiles.indexOf(i) : -1;
  if (!c?.high || !dike || k < 0) return [];
  const high = s.world.height[i] - dike.ground[k];
  if (high < DIKES.spade) return [];
  return [{ label: t('inspect.dike', { name: c.name }), value: t('inspect.dike.value', { m: metres(high) }), why: t('inspect.dike.why', { year: yearOf(c.high.last) }) }];
}

/** What somebody thinks who runs from the water: called by the bells, or by their own eyes. */
export function waterThought(s: Sim, i: number): string {
  const { pool } = s.animals;
  const high = s.cities.get(pool.city[i])?.high;
  if (!high || s.tick >= high.until) return t('mind.flee.water');
  const there = Math.hypot(high.safeX - pool.x[i], high.safeY - pool.y[i]) < WATCH.stand + 2;
  return t(there ? 'mind.flee.waiting' : 'mind.flee.warned', { year: yearOf(high.last) });
}

/** How deep it is here, whether it still rises, and everything that has brought it, one thing after the other. */
export function floodRow(s: Sim, i: number): InspectorRow {
  const { waters, floods, world } = s;
  const flood = floods.at(world, i);
  const source = flood?.source ?? waters.sourceOf(s, i);
  const story = flood ? storyOf(flood.valley, source) : '';
  const trend = waters.trendAt(i);
  const why = [t(`inspect.flood.${source}`)];
  if (story !== '') why.push(t(`inspect.flood.${story}`, { year: (flood?.valley.year ?? 0) + 1 }));
  if (trend < 0) why.push(t('inspect.flood.mud'));
  return { label: t('inspect.flood'), value: t(trend > 0 ? 'inspect.flood.rises' : trend < 0 ? 'inspect.flood.falls' : 'inspect.flood.stands', { m: metres(waters.depthAt(i)) }), tone: 'bad', why: why.join(' ') };
}
