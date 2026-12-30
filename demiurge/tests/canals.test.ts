import { describe, expect, it } from 'vitest';
import { BIOME, BUILDING, CANALS, CROP, DITCH, GOOD, JOB, LORE, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import { climateAt, wateredShare } from '../src/civ/Supply';
import { canalRows, ditchRows } from '../src/inspect/canals';
import { planCanal, thirsty, type Canal } from '../src/town/Canals';
import { build, flat, run, town } from './worlds';

/** A town with thirsty fields, and a river eleven tiles to the west of them. */
function dry(people = 30): { s: Sim; c: City; river: number } {
  const s = flat();
  const { world } = s;
  const c = town(s, people);
  c.ages[LORE.farming] = CANALS.age;
  const x = Math.floor(c.x) - 14;
  for (let y = 60; y < 200; y++) {
    world.water[y * world.w + x] = WATER.river;
    world.flow[y * world.w + x] = 400;
  }
  world.moisture.fill(0.2);
  const farm = build(s, c, BUILDING.farm, c.x - 6, c.y + 5);
  if (farm.land.length === 0) {
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 4; dx++) farm.land.push((farm.y + 3 + dy) * world.w + farm.x + dx);
  }
  for (const i of farm.land) {
    world.field[i] = farm.id;
    world.crop[i] = CROP.tilled;
  }
  return { s, c, river: x };
}

/** Lets builders do their work, and gives them all they need for it. */
function work(s: Sim, c: City, years: number, until: () => boolean): void {
  for (let t = 0; t < years * TICKS_PER_YEAR && !until(); t += 25) {
    c.stock[GOOD.grain] = c.foodRoom * 0.8;
    c.stock[GOOD.wood] = Math.max(c.stock[GOOD.wood], 60);
    run(s, 25);
  }
}

/** Digs a ditch at once. */
function dug(s: Sim, c: City): Canal {
  const canal = planCanal(s, c);
  if (!canal) throw new Error('no way for a canal');
  s.waterworks.add(canal);
  for (const i of canal.tiles) s.world.ditch[i] = DITCH.dug;
  s.waterworks.begin(s, c.members[0], c);
  return canal;
}

const season = (s: Sim, n = 1): void => {
  for (let k = 0; k < n; k++) {
    s.tick = (Math.floor(s.tick / TICKS_PER_SEASON) + 1) * TICKS_PER_SEASON;
    for (let t = 0; t < TICKS_PER_SEASON; t += CANALS.every) {
      s.waterworks.tick(s);
      s.tick += CANALS.every;
    }
  }
};

describe('canals', () => {
  it('lead from the river to thirsty fields, and people dig them', { timeout: 60000 }, () => {
    const { s, c, river } = dry();
    const { world } = s;
    const before = thirsty(s, c).length;
    expect(before).toBeGreaterThanOrEqual(CANALS.fields);
    const canal = planCanal(s, c);
    if (!canal) throw new Error('no way');
    expect(canal.kind).toBe('canal');
    expect(world.water[canal.source]).toBe(WATER.river);
    // One tile after the other, from the bank of the river on.
    expect(canal.tiles[0] % world.w).toBe(river + 1);
    for (let k = 1; k < canal.tiles.length; k++) {
      const [a, b] = [canal.tiles[k - 1], canal.tiles[k]];
      expect(Math.abs((a % world.w) - (b % world.w)) + Math.abs(((a / world.w) | 0) - ((b / world.w) | 0))).toBe(1);
      expect(world.building[b] + world.field[b]).toBe(0);
    }
    s.waterworks.add(canal);
    const heard: string[] = [];
    s.events.on('canal.opened', ({ data }) => heard.push(String(data?.kind)));
    let diggers = 0;
    work(s, c, 6, () => {
      if (c.members.some((i) => s.animals.pool.job[i] === JOB.builder && s.animals.pool.spot[i] >= 1 << 25)) diggers++;
      return canal.opened >= 0;
    });
    expect(diggers).toBeGreaterThan(0);
    expect(canal.opened).toBeGreaterThan(0);
    s.events.flush();
    expect(heard).toEqual(['canal']);
    for (const i of canal.tiles) expect(world.ditch[i]).toBe(DITCH.full);
    expect(thirsty(s, c).length).toBeLessThan(before);
    expect(wateredShare(s, c)).toBeGreaterThan(0.3);
    expect(canalRows(s, c)[0].value).toContain('waters');
    expect(ditchRows(s, canal.tiles[0]).length).toBe(1);
  });

  it('nobody digs one uphill, through the land of others, or before they know how', () => {
    const { s, c } = dry();
    const { world } = s;
    for (let y = 60; y < 200; y++) world.height[y * world.w + Math.floor(c.x) - 12] += CANALS.cut + CANALS.lifts * CANALS.age + 0.01;
    expect(planCanal(s, c)).toBeNull();
    const other = dry();
    other.s.world.owner.fill(99);
    expect(planCanal(other.s, other.c)).toBeNull();
    const young = dry();
    young.c.ages[LORE.farming] = CANALS.age - 1;
    season(young.s, 13);
    expect(young.s.waterworks.of(young.c.id).length).toBe(0);
  });

  it('take most of a drought off the fields, and run dry when the river does', () => {
    const { s, c } = dry();
    const { world } = s;
    const canal = dug(s, c);
    expect(canal.runs).toBe(true);
    world.dry.fill(200);
    const at = world.at(c.x, c.y);
    expect(climateAt(s, at, 1)).toBeGreaterThan(climateAt(s, at, 0) * 1.3);
    world.dry.fill(CANALS.source + 5);
    season(s);
    expect(canal.runs).toBe(false);
    expect(wateredShare(s, c)).toBe(0);
    expect(s.waterworks.failed(c.id)).toBe(true);
    world.dry.fill(0);
    season(s);
    expect(canal.runs).toBe(true);
    // The river finds another bed: there will never be water in it again.
    for (let i = 0; i < world.size; i++) if (world.water[i] === WATER.river) world.water[i] = WATER.none;
    season(s, 2);
    expect(canal.runs).toBe(false);
    expect(canalRows(s, c)[0].tone).toBe('bad');
  });

  it('a reservoir carries them through about a year', () => {
    const { s, c } = dry();
    build(s, c, BUILDING.reservoir, c.x + 6, c.y + 6);
    const canal = dug(s, c);
    season(s, 3);
    expect(c.basin).toBe(1);
    s.world.dry.fill(CANALS.source + 5);
    season(s, 3);
    expect(canal.runs).toBe(true);
    season(s, 4);
    expect(canal.runs).toBe(false);
  });

  it('a drain turns a bog into a meadow', () => {
    const { s, c, river } = dry();
    const { world } = s;
    world.moisture.fill(0.6);
    const [x, y] = [Math.floor(c.x), Math.floor(c.y)];
    const bog: number[] = [];
    for (let dy = -9; dy < -5; dy++) for (let dx = -10; dx < -5; dx++) bog.push((y + dy) * world.w + x + dx);
    for (const i of bog) {
      world.moisture[i] = 0.9;
      world.bog[i] = 80;
      world.biome[i] = BIOME.swamp;
      world.owner[i] = c.id;
    }
    for (let k = 60; k < 200; k++) world.height[k * world.w + river] -= 0.002;
    const drain = dug(s, c);
    expect(drain.kind).toBe('drain');
    expect(world.ditch[drain.tiles[0]]).toBe(DITCH.drain);
    const wet = (): number => bog.filter((i) => world.biome[i] === BIOME.swamp).length;
    const before = wet();
    season(s, 12);
    expect(wet()).toBeLessThan(before * 0.5);
  });

  it('fall in when nobody is left to clear them', () => {
    const { s, c } = dry();
    const canal = dug(s, c);
    const tiles = [...canal.tiles];
    for (const i of [...c.members]) s.animals.kill(s, i, 'age');
    for (let k = 0; k < 60 && s.cities.get(c.id); k++) run(s, 50);
    expect(s.cities.get(c.id) ?? null).toBeNull();
    season(s, 120);
    expect(tiles.every((i) => s.world.ditch[i] === DITCH.none)).toBe(true);
    expect(s.world.watered.some((n) => n !== 0)).toBe(false);
  });
});
