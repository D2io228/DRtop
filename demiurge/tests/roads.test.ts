import { describe, expect, it } from 'vitest';
import { BUILDING, CHUNK, FIRST_RACE, GOOD, HARVEST, ROAD, ROADS, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { yearly } from '../src/civ/Traffic';
import { describeTile } from '../src/inspect/tile';
import { ChunkBaker } from '../src/render/ChunkBaker';
import { paintRoads, roadCode } from '../src/render/Roads';
import { paceAt } from '../src/sim/Ground';
import { go } from '../src/sim/Travel';
import { aged, live, meadow } from './worlds';

function empty(): Sim {
  const s = live('velmora');
  for (let k = 0; k < FIRST_RACE; k++) s.animals.eraseAll(s, k);
  return s;
}

/** Lets time pass for the ground alone; nothing else matters here. */
function weather(s: Sim, ticks: number): void {
  for (let k = 0; k < ticks; k++) {
    s.tick++;
    s.seasons.tick(s);
    s.traffic.tick(s);
    s.grass.tick(s);
  }
}

/** Wears a tile down for some seasons. */
function wear(s: Sim, i: number, steps: number, seasons: number): void {
  for (let k = 0; k < seasons; k++) {
    s.traffic.tread(s, i, steps * ROADS.step);
    weather(s, TICKS_PER_SEASON);
  }
}

describe('desire paths', () => {
  it('appear under many feet, grow with traffic and fade without it', () => {
    const s = empty();
    const { world } = s;
    const { x, y } = meadow(s, HARVEST.mild);
    const busy = world.at(x, y);
    const quiet = world.at(x + 4, y);
    world.treeStage[busy] = STAGE.none;
    const seen = new Set<number>();
    for (let k = 0; k < 16; k++) {
      wear(s, busy, 12, 1);
      s.traffic.tread(s, quiet, ROADS.step);
      seen.add(world.road[busy]);
    }
    expect([...seen]).toEqual([ROAD.none, ROAD.path, ROAD.road]);
    expect(world.road[quiet]).toBe(ROAD.none);
    expect(world.grass[busy]).toBe(0);
    expect(yearly(world, busy)).toBeGreaterThan(20);
    expect(paceAt(world, busy, FIRST_RACE)).toBeGreaterThan(paceAt(world, quiet, FIRST_RACE));
    const row = describeTile(s, busy).sections[0].rows.find(({ label }) => label === 'Way');
    expect(row?.value).toBe('Road');

    // Hysteresis: the way lasts a while, then the grass takes it back.
    weather(s, TICKS_PER_SEASON);
    expect(world.road[busy]).toBe(ROAD.road);
    weather(s, 9 * TICKS_PER_YEAR);
    expect(world.road[busy]).toBe(ROAD.none);
    weather(s, TICKS_PER_YEAR);
    expect(world.grass[busy]).toBeGreaterThan(10);
    expect(s.traffic.tiles[ROAD.path] + s.traffic.tiles[ROAD.road]).toBe(0);
  });

  it('are paved only by towns that know how, and have the stone', () => {
    const s = empty();
    const { x, y } = meadow(s);
    const tile = s.world.at(x + 3, y);
    s.world.treeStage[tile] = STAGE.none;
    wear(s, tile, 90, 5);
    expect(s.world.road[tile]).toBe(ROAD.road);
    const c = s.cities.found(s, 0, x, y);
    s.cities.join(s, s.animals.spawn(s, FIRST_RACE, x, y, 0), c);
    c.rank = ROADS.paver;
    c.stock[GOOD.stone] = ROADS.spare + 1;
    const pass = tile % ROADS.slices;
    s.world.traffic[tile] = 60000;
    s.tick = Math.ceil(s.tick / ROADS.slices) * ROADS.slices + pass;
    s.traffic.tick(s);
    expect(s.world.road[tile]).toBe(ROAD.road);
    aged(c, ROADS.era);
    s.world.traffic[tile] = 60000;
    s.traffic.tick(s);
    expect(s.world.road[tile]).toBe(ROAD.stone);
    expect(c.stock[GOOD.stone]).toBe(ROADS.spare);
  });

  it('cross a river in one place, not everywhere', () => {
    const s = empty();
    const { world } = s;
    const river = world.water.findIndex((kind, i) => kind === WATER.river && world.water[i + 1] === WATER.river && world.landmass[i] > 0);
    expect(river).toBeGreaterThan(0);
    for (let k = 0; k < 4; k++) {
      s.traffic.tread(s, river, 20 * ROADS.step);
      s.traffic.tread(s, river + 1, 20 * ROADS.step);
      weather(s, TICKS_PER_SEASON);
    }
    expect([world.road[river] > 0, world.road[river + 1] > 0].filter(Boolean).length).toBe(1);
  });

  it('draw walkers in, and give way to houses and floods', () => {
    const s = empty();
    const { world } = s;
    const { x, y } = meadow(s);
    const { pool } = s.animals;
    // A road two tiles beside the straight line.
    for (let k = 0; k < 12; k++) {
      const i = world.at(x - 6 + k, y + 1);
      world.treeStage[i] = STAGE.none;
      s.traffic.lay(s, i, ROAD.road);
      world.traffic[i] = 100 * ROADS.step;
    }
    const i = s.animals.spawn(s, FIRST_RACE, x - 6, y, 0);
    let onRoad = 0;
    for (let k = 0; k < 90; k++) {
      go(s, i, x + 5, y, 1.6, 20);
      s.tick++;
      s.movement.tick(s);
      if (world.road[world.at(pool.x[i], pool.y[i])] > 0) onRoad++;
    }
    expect(onRoad).toBeGreaterThan(40);
    expect(pool.x[i]).toBeGreaterThan(x);

    const b = s.buildings.begin(s, { type: BUILDING.house, race: 0, look: 0, color: 0, x: Math.floor(x) - 1, y: Math.floor(y), city: 0 });
    s.buildings.eachTile(world, b, (tile) => {
      expect(world.road[tile]).toBe(ROAD.none);
      expect(world.traffic[tile]).toBe(0);
    });
  });

  it('are painted as one connected band', () => {
    const s = empty();
    const { world } = s;
    const { x, y } = meadow(s);
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const np = 8;
    const side = CHUNK * np;
    const at = (k: number): number => (cy * CHUNK + 10) * world.w + cx * CHUNK + 8 + k;
    for (let k = 0; k < 8; k++) {
      world.water[at(k)] = WATER.none;
      world.landmass[at(k)] = 1;
      world.crop[at(k)] = 0;
      s.traffic.lay(s, at(k), ROAD.road);
    }
    const codes = new Uint16Array(side * side);
    paintRoads(world, codes, side, np, cx, cy);
    // Every column between the first and the last tile is covered.
    for (let px = 9 * np; px < 15 * np; px++) {
      let covered = 0;
      for (let py = 9 * np; py < 12 * np; py++) if (codes[py * side + px] !== 0) covered++;
      expect(covered).toBeGreaterThan(3);
    }
    expect(roadCode(world, at(2), 0)).not.toBe(0);
    // And the baker shows it.
    const baker = new ChunkBaker(np);
    const steps = baker.bake(world, cx, cy);
    while (!steps.next().done);
    const middle = (10 * np + 4) * side + 11 * np + 4;
    expect(codes[middle]).toBe(baker.codes[middle]);
  });
});
