import { ATLAS, TICKS_PER_YEAR, type SplitKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { yearOf } from '../engine/Calendar';
import type { Subject } from '../chronicle/Subjects';
import { CELLS, cellAt, unroll, type Plate, type Town } from '../chronicle/Atlas';
import { toMeters } from '../world/World';
import { dateOf } from './course';
import { NONE, groupOf, shareOf } from './stats';
import { goneOf, inOrder, tellEntry, type TaleLine } from './tales';

/** One of those who shared the land. */
export interface AtlasRow {
  readonly id: number;
  readonly name: string;
  readonly color: number;
  readonly to: Subject | null;
  readonly gone: boolean;
  /** Part of all land that is held, people, and towns. */
  readonly share: string;
  readonly note: string;
}

/** What lies under the colors. */
export const GROUND = { sea: 0, land: 1, high: 2 } as const;

/** Everything that is needed to paint a plate, cell by cell from the north-west to the south-east. */
export interface AtlasPicture {
  readonly split: SplitKey;
  /** Number of the group plus one; 0 = nobody's land. */
  readonly groups: Uint16Array;
  readonly ground: Uint8Array;
  readonly dots: ReadonlyArray<{ readonly x: number; readonly y: number; readonly big: boolean }>;
  /** Color of every group, 0 = none. */
  readonly colors: ReadonlyMap<number, number>;
}

export interface AtlasView {
  readonly split: SplitKey;
  /** Number of the plate and of the last one; does it run by itself? */
  readonly at: number;
  readonly last: number;
  readonly playing: boolean;
  /** Is it the map of today? */
  readonly today: boolean;
  readonly when: string;
  readonly age: string;
  readonly picture: AtlasPicture;
  /** What the picture shows, in one sentence. */
  readonly caption: string;
  readonly rows: readonly AtlasRow[];
  readonly more: number;
  /** Historic moments on the line of time, 0..1. */
  readonly marks: readonly number[];
  readonly told: readonly TaleLine[];
}

/** To which group a town belonged. */
export function partOf(split: SplitKey, { realm, race, faith, culture }: Town): number {
  switch (split) {
    case 'realms': return realm;
    case 'peoples': return race + 1;
    case 'faiths': return faith;
    case 'cultures': return culture;
  }
}

interface Part {
  cells: number;
  people: number;
  towns: number;
}

function partsOf(split: SplitKey, { runs, towns }: Plate): Map<number, Part> {
  const parts = new Map<number, Part>();
  const part = (id: number): Part => {
    let one = parts.get(id);
    if (!one) parts.set(id, (one = { cells: 0, people: 0, towns: 0 }));
    return one;
  };
  for (const town of towns.values()) {
    const one = part(partOf(split, town));
    one.people += town.people;
    one.towns++;
  }
  for (let k = 0; k < runs.length; k += 2) {
    const town = towns.get(runs[k]);
    if (town) part(partOf(split, town)).cells += runs[k + 1];
  }
  return parts;
}

/** Sea, plains and mountains as they are today. */
function groundOf({ world }: Sim): Uint8Array {
  const { side } = ATLAS;
  const ground = new Uint8Array(CELLS);
  for (let k = 0; k < CELLS; k++) {
    const i = cellAt(world, k % side, (k / side) | 0);
    ground[k] = world.isDeep(i) ? GROUND.sea : toMeters(world.height[i]) > ATLAS.high ? GROUND.high : GROUND.land;
  }
  return ground;
}

function pictureOf(s: Sim, split: SplitKey, plate: Plate, colors: ReadonlyMap<number, number>): AtlasPicture {
  const groups = unroll(plate);
  const parts = new Map<number, number>([[0, 0]]);
  for (const town of plate.towns.values()) parts.set(town.id, partOf(split, town) + 1);
  for (let k = 0; k < groups.length; k++) groups[k] = parts.get(groups[k]) ?? 0;
  const { side } = ATLAS;
  const dots = [...plate.towns.values()].map(({ x, y, people }) => ({ x: Math.round((x * side) / s.world.w), y: Math.round((y * side) / s.world.h), big: people >= ATLAS.city }));
  return { split, groups, ground: groundOf(s), dots, colors };
}

const counted = (n: number, one: 'atlas.people' | 'atlas.towns'): string => t(n === 1 ? `${one}.one` : one, { n: n.toLocaleString('en') });

/** One plate of the atlas: a map, who shared the land, and what happened around that time. */
export function atlasOf(s: Sim, split: SplitKey, tick: number | null, playing: boolean): AtlasView {
  const { atlas, ages, entries } = s.chronicle;
  const { plates } = atlas;
  const last = plates.length - 1;
  const at = tick === null ? last : atlas.at(tick);
  const { [at]: plate } = plates;
  const parts = partsOf(split, plate);
  const all = [...parts.values()].reduce((sum, { cells }) => sum + cells, 0);
  const rows: AtlasRow[] = [];
  const colors = new Map<number, number>();
  for (const [id, { cells, people, towns }] of [...parts].sort(([a, one], [b, other]) => other.cells - one.cells || a - b)) {
    const group = id === NONE ? null : groupOf(s, split, id);
    colors.set(id, group?.color ?? 0);
    rows.push({
      id: group ? id : NONE, name: group?.name ?? t(`stats.none.${split}`), color: group?.color ?? 0, to: group?.to ?? null, gone: group?.to ? goneOf(s, group.to.to, id) : false,
      share: shareOf(cells, all), note: t('atlas.row', { people: counted(people, 'atlas.people'), towns: counted(towns, 'atlas.towns') }),
    });
  }
  const before = at === 0 ? -1 : plates[at - 1].tick;
  const until = at === last ? s.tick : plate.tick;
  const near = inOrder(entries.filter((e) => e.tick > before && e.tick <= until && e.weight >= ATLAS.weight));
  const told = [...near].sort((a, b) => b.weight - a.weight).slice(0, ATLAS.told);
  const age = ages.at(plate.tick);
  return {
    split, at, last, playing, today: at === last, when: dateOf(plate.tick), age: age.name,
    picture: pictureOf(s, split, plate, colors),
    caption: t('atlas.caption', { when: dateOf(plate.tick), list: rows.slice(0, 3).map(({ name, share }) => t('atlas.caption.part', { name, share })).join(', '), land: shareOf(all, CELLS) }),
    rows: rows.slice(0, ATLAS.named), more: Math.max(0, rows.length - ATLAS.named),
    marks: last === 0 ? [] : [...new Set(entries.filter((e) => e.weight === 3).map((e) => atlas.at(e.tick) / last))],
    told: near.filter((e) => told.includes(e)).map((e) => tellEntry(s, e)),
  };
}

/** How much land a kingdom had, and when it had the most; null while the atlas is too young to tell. */
export function landPast(s: Sim, realm: number): { readonly before: number; readonly years: number; readonly most: number; readonly year: number } | null {
  const { atlas } = s.chronicle;
  const scale = s.world.size / CELLS;
  const { plates } = atlas;
  if (plates.length < 2) return null;
  const { [atlas.at(s.tick - ATLAS.back * TICKS_PER_YEAR)]: then } = plates;
  let [most, year] = [0, 0];
  for (const plate of plates) {
    const land = atlas.landOf(plate, realm);
    if (land > most) [most, year] = [land, yearOf(plate.tick)];
  }
  return { before: Math.round(atlas.landOf(then, realm) * scale), years: Math.max(1, Math.round((s.tick - then.tick) / TICKS_PER_YEAR)), most: Math.round(most * scale), year };
}
