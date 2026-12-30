import { expect } from 'vitest';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { meet } from '../src/civ/Knowledge';
import { BOAT, BOAT_DEFS, BUILDING, CITY, GOOD, JOB, SEA, secondsToTicks } from '../src/engine/config';
import type { GameEvent } from '../src/engine/EventBus';
import type { Sim } from '../src/engine/Sim';
import { AFLOAT, ORDER } from '../src/sea/Fleet';
import { turnTo } from '../src/sea/Orders';
import { layKeel } from '../src/sea/Shipyard';
import type { Army } from '../src/war/Army';
import type { Building } from '../src/world/Building';
import { aged, build, flat, realmOf, run, temper, town } from './worlds';

/** A strait from west to east: the south is one land, the north another. */
export const SOUTH = 130;
export const NORTH = 98;

export function strait(): Sim {
  const s = flat();
  const { world } = s;
  for (let y = NORTH; y < SOUTH; y++) for (let x = 0; x < world.w; x++) s.land.shape(y * world.w + x, SEA - 0.15);
  s.land.finish(s);
  s.boats.ways.begin(world);
  const there = world.landmass[world.at(80, 60)];
  const here = world.landmass[world.at(80, 180)];
  if (here === there) {
    world.landmassTiles.push(0);
    const other = world.landmassTiles.length;
    for (let i = 0; i < world.size; i++) if (world.landmass[i] === there && Math.floor(i / world.w) < NORTH) world.landmass[i] = other;
  }
  return s;
}

export interface Shores {
  readonly s: Sim;
  readonly a: Kingdom;
  readonly b: Kingdom;
  readonly from: City;
  readonly to: City;
  readonly dock: Building;
  readonly news: GameEvent[];
}

const NEWS = ['army.marches', 'army.landed', 'sea.battle', 'city.captured', 'army.home', 'boat.lost', 'battle.ended'] as const;

/** Two towns that see each other's smoke over the water. The southern one has a harbor. */
export function shores(here = 70, there = 24): Shores {
  const s = strait();
  const from = town(s, here, 100, 146);
  const dock = build(s, from, BUILDING.dock, 104, SOUTH - 2);
  const to = town(s, there, 100, 76);
  run(s, CITY.census * 3);
  const [a, b] = [realmOf(s, from), realmOf(s, to)];
  for (const k of [a, b]) temper(k);
  s.diplomacy.init();
  meet(a, b);
  for (const c of [from, to]) c.stock[GOOD.grain] = 900;
  from.stock[GOOD.wood] = 400;
  const news: GameEvent[] = [];
  for (const type of NEWS) s.events.on(type, (e) => news.push({ ...e }));
  return { s, a, b, from, to, dock, news };
}

/** A finished ship at its place in the harbor. */
export function moor({ s, from, dock }: Shores, kind: number, city = from, pier = dock): number {
  city.stock[GOOD.wood] = 400;
  aged(city, Math.max(city.era, BOAT_DEFS[kind].era));
  const b = layKeel(s, city, pier, kind);
  const { fleet, harbors } = s.boats;
  const harbor = harbors.of(s, pier.id);
  if (!harbor || b < 0) throw new Error('no harbor');
  const { x, y, dir } = harbors.berth(harbor, kind, fleet.berth[b]);
  fleet.x[b] = fleet.prevX[b] = x;
  fleet.y[b] = fleet.prevY[b] = y;
  fleet.dir[b] = dir;
  fleet.work[b] = 1;
  turnTo(s, b, AFLOAT.moored, ORDER.none);
  return b;
}

export function until(s: Sim, seconds: number, done: () => boolean): boolean {
  for (let k = 0; k < secondsToTicks(seconds); k++) {
    if (done()) return true;
    s.step();
  }
  return done();
}

/** Everything is ready: the captains know the way, a transport lies at anchor, and war is declared. */
export function campaign(men: number, there = 14, more = 0): Shores & { ship: number } {
  const w = shores(90, there);
  const { s, a, b, from, to } = w;
  for (const i of from.members.slice(0, men)) s.animals.pool.job[i] = JOB.soldier;
  moor(w, BOAT.fisher);
  expect(until(s, 40, () => s.lanes.best(s, a, to.id) !== null)).toBe(true);
  const ship = moor(w, BOAT.transport);
  for (let n = 0; n < more; n++) moor(w, BOAT.transport);
  s.wars.declare(s, a, b);
  return { ...w, ship };
}

export const armyOf = (s: Sim, k: Kingdom): Army => {
  const army = s.armies.of(k.id).find(({ voyage }) => voyage !== null);
  if (!army) throw new Error('no army');
  return army;
};

export const heard = (news: readonly GameEvent[], type: string): boolean => news.some((e) => e.type === type);

/** Two harbors at war, each on its own side of the strait. */
export function harbors(): Shores & { pier: Building } {
  const w = shores(60, 60);
  const { s, a, b, to } = w;
  const pier = build(s, to, BUILDING.dock, 104, NORTH);
  expect(s.boats.harbors.of(s, pier.id)).not.toBeNull();
  s.wars.declare(s, a, b);
  return { ...w, pier };
}

/** So many people of a city go on board. */
export function crew(s: Sim, c: City, b: number, n: number, order: number): number[] {
  const hands = c.members.filter((i) => s.animals.pool.boat[i] === 0 && s.animals.pool.age[i] > 15).slice(0, n);
  for (const i of hands) expect(s.boats.enter(s, b, i, order)).toBe(true);
  return hands;
}
