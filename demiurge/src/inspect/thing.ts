import { GLACIER, GOODS, SOURCE, SOURCES, THING, THINGS, TICKS_PER_YEAR, TREES, WATER } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import { bodyRows } from './loads';
import { KIND, LIE, type Loose } from '../physics/Loose';
import { DX, DY, NO_FLOW, type World } from '../world/World';
import { followActions } from './creature';
import type { InspectorModel, InspectorRow } from './model';
import { percent, years } from './tile';

/** Kilograms that a mass of 1 stands for, so that a grown human weighs seventy. */
const KILOS = 64;
/** Steps down a river that are looked ahead for its mouth. */
const MOUTH = 900;

type Family = 'tree' | 'rock' | 'ice' | 'goods';
const familyOf = (kind: number): Family => (kind === THING.log ? 'tree' : kind === THING.boulder ? 'rock' : kind === THING.floe ? 'ice' : 'goods');

export function thingName(p: Loose, i: number): string {
  const kind = p.kind[i];
  if (kind === THING.log) return t('thing.name.log', { tree: t(`tree.${TREES[p.look[i]].key}`) });
  if (kind === THING.boulder) return t(`thing.name.boulder.${(['grey', 'basalt', 'sand'] as const)[p.look[i]] ?? 'grey'}`);
  if (kind === THING.floe && p.size[i] > GLACIER.bergs[0]) return t('thing.name.berg');
  return t(`thing.name.${THINGS[kind]}` as StrKey);
}

/** Where it came from, in one sentence with the year, and with the name of its town if it had one. */
function origin(p: Loose, i: number): string {
  const family = familyOf(p.kind[i]);
  const why = SOURCES[p.why[i]] ?? 'god';
  const year = yearOf(p.born[i]);
  const from = p.from[i];
  if (family === 'ice') return t('thing.from.ice', { year });
  if (why === 'god') return t('thing.from.god', { year });
  if (family === 'tree') return t(`thing.from.tree.${why}` as StrKey, { year });
  if (family === 'rock') return t(`thing.from.rock.${why}` as StrKey, { year });
  if (why === 'wreck') return from === '' ? t('thing.from.wreck.nobody', { year }) : t('thing.from.wreck', { year, city: from });
  if (why === 'caravan') return t('thing.from.caravan', { year, city: from });
  if (from === '') return t('thing.from.house', { year });
  return t(`thing.from.town.${why}` as StrKey, { year, city: from });
}

/** Where the water of a river ends: 'the sea', a lake by its name, or nothing. */
function mouthOf(world: World, tile: number): string | null {
  let at = tile;
  for (let n = 0; n < MOUTH; n++) {
    const water = world.water[at];
    if (water === WATER.ocean) return t('thing.to.sea');
    if (water === WATER.lake) {
      const lake = world.lakes[-world.landmass[at] - 1];
      return lake ? t('thing.to.lake', { name: lake.name }) : null;
    }
    const d = world.flowDir[at];
    if (d === NO_FLOW) return null;
    at += DX[d] + DY[d] * world.w;
  }
  return null;
}

const way = (p: Loose, i: number): string => t(`compass.${(Math.round(Math.atan2(p.vy[i], p.vx[i]) / (Math.PI / 4)) + 8) % 8}` as StrKey);

/** What it is doing, and where that will take it. */
function doing({ world, tick }: Sim, p: Loose, i: number): { value: string; why?: string } {
  const speed = Math.hypot(p.vx[i], p.vy[i]);
  const fast = { way: way(p, i), n: speed.toFixed(1) };
  if (p.burning[i] !== 0) return { value: t('thing.now.burning') };
  switch (p.state[i]) {
    case LIE.held:
      return { value: t('thing.now.held') };
    case LIE.air:
      return { value: t('thing.now.air'), why: t('thing.now.air.why', fast) };
    case LIE.sink:
      return { value: t('thing.now.sink') };
    case LIE.afloat: {
      const mouth = p.bed[i] >= 0 ? mouthOf(world, p.bed[i]) : null;
      if (p.turn[i] < 0) return { value: t('thing.now.stuck'), why: t('thing.now.stuck.why') };
      if (mouth) return { value: t('thing.now.river'), why: t('thing.now.river.why', { ...fast, mouth }) };
      return { value: t('thing.now.afloat'), why: speed > 0.1 ? t('thing.now.afloat.why', fast) : t('thing.now.afloat.still') };
    }
    default:
  }
  if (speed > 0.3) return { value: t(p.kind[i] === THING.crate || p.kind[i] === THING.plank ? 'thing.now.slides' : 'thing.now.rolls'), why: t('thing.now.rolls.why', fast) };
  return { value: t('thing.now.lies'), why: p.claimed[i] > tick ? t('thing.now.claimed') : undefined };
}

function weightRow(p: Loose, i: number): InspectorRow {
  const kilos = p.mass[i] * KILOS;
  const value = kilos >= 1000 ? t('thing.weight.tons', { n: (kilos / 1000).toFixed(1) }) : t('thing.weight.kilos', { n: kilos < 100 ? Math.round(kilos) : Math.round(kilos / 10) * 10 });
  const people = Math.round(p.mass[i] / 1.1);
  return { label: t('thing.weight'), value, why: people > 1 ? t('thing.weight.why', { n: people }) : undefined };
}

/** What time makes of it. */
function fateRow(s: Sim, p: Loose, i: number): InspectorRow | null {
  const kind = p.kind[i];
  if (kind === THING.boulder) return null;
  const left = Math.max(0, p.until[i] - s.tick) / TICKS_PER_YEAR;
  const share = Math.min(1, left / Math.max(0.1, (p.until[i] - p.born[i]) / TICKS_PER_YEAR));
  return { label: t('thing.lasts'), value: percent(share), bar: share, tone: 'plain', why: t(kind === THING.floe ? 'thing.lasts.ice' : p.state[i] === LIE.afloat ? 'thing.lasts.water' : 'thing.lasts.why', { years: years(left) }) };
}

/** Everything there is to know about something that lies, rolls or swims about. */
export function describeThing(s: Sim, i: number, following: boolean): InspectorModel {
  const p = s.things.pool;
  const kind = p.kind[i];
  const rows: InspectorRow[] = [{ label: t('inspect.doing'), ...doing(s, p, i) }];
  if (kind === THING.crate || kind === THING.barrel) {
    rows.push({ label: t('thing.holds'), value: p.amount[i] >= 0.5 ? t('thing.holds.of', { n: Math.round(p.amount[i]), good: t(`good.${GOODS[p.good[i]].key}`).toLowerCase() }) : t('thing.holds.nothing') });
  }
  rows.push(weightRow(p, i));
  const fate = fateRow(s, p, i);
  if (fate) rows.push(fate);
  rows.push({ label: t('thing.origin'), value: p.why[i] === SOURCE.god ? t('thing.origin.god') : t('thing.origin.year', { year: yearOf(p.born[i]) }), why: origin(p, i) });
  if (KIND.wood[kind] > 0 && s.world.owner[p.tile[i]] !== 0) {
    const city = s.cities.get(s.world.owner[p.tile[i]]);
    if (city) rows.push({ label: t('thing.use'), value: t('thing.use.wood', { n: KIND.wood[kind] * p.size[i] < 1.5 ? 1 : Math.round(KIND.wood[kind] * p.size[i]) }), why: t('thing.use.why', { city: city.name }) });
  }
  return { key: `thing ${p.handle(i)}`, title: thingName(p, i), icon: iconOf(kind), sections: [{ label: t('thing.section'), rows }, { label: t('thing.body'), rows: bodyRows(p, i) }], actions: followActions(following) };
}

const iconOf = (kind: number): 'log' | 'crate' | 'boulder' | 'snow' => (kind === THING.boulder ? 'boulder' : kind === THING.floe ? 'snow' : kind === THING.crate || kind === THING.barrel ? 'crate' : 'log');
