import { describe, expect, it, vi } from 'vitest';
import { BIOME, BUILDING, CLIME, CROP, DROUGHT, FLOOD, STAGE, TICKS_PER_YEAR, TREE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { exodus } from '../src/civ/Exodus';
import { airRows } from '../src/inspect/air';
import { callClime, degreesOf } from '../src/sim/Climes';
import { build, calm, city, flat, hush, live, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const years = (s: Sim, n: number): void => run(s, Math.round(n * TICKS_PER_YEAR));
/** Lets only the sky and the land live, which is a lot faster. */
const sky = (s: Sim, n: number): void => {
  for (let k = Math.round(n * TICKS_PER_YEAR); k > 0; k--) {
    s.tick++;
    s.climes.tick(s);
    s.seasons.tick(s);
  }
};
const share = ({ world }: Sim, biomes: readonly number[]): number => {
  let n = 0;
  let land = 0;
  for (let i = 0; i < world.size; i++) {
    if (world.isDeep(i)) continue;
    land++;
    if (biomes.includes(world.biome[i])) n++;
  }
  return n / land;
};
const COLD = [BIOME.snow, BIOME.tundra, BIOME.taiga];

describe('the climate of the world', () => {
  it('pushes ice toward the equator, and gives everything back afterwards', () => {
    const s = hush(live('velmora'));
    const { world } = s;
    const [biome, warmth, soil] = [world.biome.slice(), world.temperature.slice(), world.fertility.slice()];
    const before = share(s, COLD);
    callClime(s, 'iceAge', 12);
    sky(s, 1);
    // Snow and frost are there long before the forests have given way.
    expect(s.climes.ahead(s)).toBeLessThan(-1);
    sky(s, 6);
    expect(s.climes.offset).toBeCloseTo(degreesOf('iceAge', 12), 1);
    expect(share(s, COLD)).toBeGreaterThan(before * 1.8);
    expect(world.fertility.reduce((a, b) => a + b)).toBeLessThan(soil.reduce((a, b) => a + b) * 0.95);
    sky(s, CLIME.iceAge.years);
    expect(s.climes.offset).toBe(0);
    expect(s.climes.ahead(s)).toBeCloseTo(0, 5);
    let changed = 0;
    let warmer = 0;
    let poorer = 0;
    for (let i = 0; i < world.size; i++) {
      if (world.biome[i] !== biome[i]) changed++;
      warmer = Math.max(warmer, Math.abs(world.temperature[i] - warmth[i]));
      poorer = Math.max(poorer, Math.abs(world.fertility[i] - soil[i]));
    }
    expect(changed).toBe(0);
    expect(warmer).toBeLessThan(1e-3);
    expect(poorer).toBeLessThan(0.01);
  });

  it('follows the dial of the player, and stays where it is put', () => {
    const s = hush(live('velmora'));
    s.climes.wish = 8;
    sky(s, 0.25);
    expect(s.climes.offset).toBeCloseTo(3, 1);
    sky(s, 6);
    expect(s.climes.offset).toBe(8);
    expect(s.kit.climate.shift).toBe(8);
    const hot = share(s, [BIOME.desert, BIOME.savanna, BIOME.jungle]);
    s.climes.wish = 0;
    sky(s, 6);
    expect(hot).toBeGreaterThan(share(s, [BIOME.desert, BIOME.savanna, BIOME.jungle]) * 1.5);
  });

  it('leaves painted ground alone, and knows about it when land is shaped', () => {
    const s = flat();
    const i = s.world.at(128, 128);
    s.land.paint(i, BIOME.desert);
    s.land.finish(s);
    s.climes.wish = -10;
    sky(s, 6);
    expect(s.world.biome[i]).toBe(BIOME.desert);
    const j = s.world.at(100, 100);
    const { [j]: cold } = s.world.temperature;
    s.land.shape(j, s.world.height[j] + 1e-5);
    s.land.finish(s);
    expect(s.world.temperature[j]).toBeCloseTo(cold, 1);
  });

  it('kills the trees it leaves behind', () => {
    const s = flat();
    for (let x = 90; x < 160; x += 2) {
      const i = s.world.at(x, 128);
      s.world.treeSpecies[i] = TREE.oak;
      s.world.treeStage[i] = STAGE.mature;
    }
    const oaks = (): number => s.world.treeStage.reduce((n, stage, i) => n + (stage === STAGE.mature && s.world.treeSpecies[i] === TREE.oak ? 1 : 0), 0);
    expect(oaks()).toBe(35);
    const { [s.world.at(128, 128)]: mean } = s.world.temperature;
    expect(mean).toBeGreaterThan(5);
    s.climes.push(s, 'iceAge', -mean - 4, 40 * TICKS_PER_YEAR);
    sky(s, 10);
    years(s, 7);
    expect(oaks()).toBeLessThan(6);
  });

  it('can be read from the ground', () => {
    const s = flat();
    callClime(s, 'iceAge', 20);
    sky(s, 3);
    const row = airRows(s, s.world.at(128, 128)).find(({ label }) => label === 'Climate');
    expect(row?.value).toMatch(/colder/);
    expect(row?.why).toMatch(/ice age/i);
  });
});

describe('a drought', () => {
  it('dries the ground out, starves the grass and lets go again', () => {
    const s = flat();
    const { world } = s;
    const [inside, outside] = [world.at(128, 128), world.at(40, 128)];
    const grass = world.grass[inside];
    const damp = world.moistureAt(inside);
    s.droughts.begin(s, 128, 128, 30, 1.5, 1);
    years(s, 1.1);
    expect(world.dry[inside]).toBeGreaterThan(200);
    expect(world.dry[outside]).toBe(0);
    expect(world.moistureAt(inside)).toBeLessThan(damp - DROUGHT.moisture * 0.7);
    expect(world.grass[inside]).toBeLessThan(grass * 0.6);
    years(s, 1.3);
    expect(world.dry[inside]).toBe(0);
    expect(s.droughts.list).toHaveLength(0);
  });

  it('is healed by rain, and brought by great heat', () => {
    const s = flat();
    const { world } = s;
    const i = world.at(128, 128);
    callClime(s, 'heatwave', 20);
    years(s, 0.8);
    const { [i]: dry } = world.dry;
    expect(dry).toBeGreaterThan(60);
    world.wet[i] = 255;
    run(s, DROUGHT.pass * 2);
    expect(world.dry[i]).toBeLessThan(dry * 0.6);
  });

  it('keeps the rain away from its land, and heat the clouds from the whole world', () => {
    const s = flat();
    s.world.moisture.fill(0.6);
    s.weather.init(s);
    s.droughts.begin(s, 100, 128, 24, 4, 1);
    years(s, 1);
    s.weather.call(s, 'rain', 128, 128, { length: 120, depth: 90 });
    let [there, here] = [0, 0];
    for (let k = 0; k < 120; k++) {
      run(s, 1);
      there = Math.max(there, s.weather.rainAt(150, 128));
      here = Math.max(here, s.weather.rainAt(100, 128));
    }
    expect(there).toBeGreaterThan(0.3);
    expect(here).toBeLessThan(0.05);
    expect(s.weather.dryness).toBe(0);
    callClime(s, 'heatwave', 20);
    years(s, 0.6);
    expect(s.weather.dryness).toBeGreaterThan(0.1);
  });
});

/** A river from north to south through flat land. */
function river(s: Sim): number {
  const { world } = s;
  for (let y = 90; y < 170; y++) {
    const i = world.at(128, y);
    world.water[i] = WATER.river;
    world.flow[i] = 5000;
    world.level[i] = world.height[i] = world.height[world.at(127, y)] - 0.002;
  }
  s.waters.init(s);
  return world.at(128, 130);
}

describe('a flood', () => {
  it('takes fields and houses beside the river, and leaves better soil', () => {
    const s = flat();
    const { world } = s;
    const at = river(s);
    const c = city(s, 132, 130, 4);
    const house = build(s, c, BUILDING.house, 130, 128);
    const field = world.at(126, 131);
    world.crop[field] = CROP.ripe;
    world.field[field] = 999;
    const { [field]: soil } = world.fertility;
    const { health } = house;
    const seen: string[] = [];
    s.events.on('river.flood', ({ data }) => seen.push(String(data?.name)));
    expect(s.floods.rise(s, at, 0.012)).not.toBeNull();
    run(s, FLOOD.rise + 15);
    expect(world.flood[field]).toBeGreaterThan(FLOOD.wet);
    expect(s.floods.at(world, field)).not.toBeNull();
    expect(world.crop[field]).toBe(CROP.tilled);
    expect(house.health).toBeLessThan(health);
    // It is told of once it has reached its height.
    run(s, FLOOD.told);
    expect(seen).toEqual([c.name]);
    run(s, TICKS_PER_YEAR * 2);
    expect(world.flood[field]).toBe(0);
    expect(world.fertility[field]).toBeGreaterThan(soil);
    expect(s.floods.list).toHaveLength(0);
  });

  it('comes with rain that does not end, and not with a shower', { timeout: 60_000 }, () => {
    const wettest = (fronts: number): { most: number; from: Set<string> } => {
      const s = calm(live('eden 1'));
      const { world, weather } = s;
      let mouth = 0;
      for (let i = 0; i < world.size; i++) if (world.water[i] === WATER.river && world.flow[i] > world.flow[mouth]) mouth = i;
      const from = new Set<string>();
      let most = 0;
      for (let k = 0; k < fronts; k++) {
        weather.call(s, 'rain', (mouth % world.w) - 14, Math.floor(mouth / world.w) - 14, { dense: fronts > 1 ? 1.8 : 1 });
        run(s, 40);
      }
      for (let k = 0; k < 60; k++) {
        run(s, 10);
        for (const { covers, source } of s.floods.list) {
          most = Math.max(most, covers);
          from.add(source);
        }
      }
      return { most, from };
    };
    const [shower, flood] = [wettest(1), wettest(9)];
    expect(flood.most).toBeGreaterThan(Math.max(FLOOD.least * 2, shower.most * 2));
    expect([...flood.from]).toEqual(['rain']);
  });
});

describe('people without harvests', () => {
  it('leave a frozen land for a city that can feed them', () => {
    const s = flat();
    const [north, south] = [city(s, 100, 100, 8), city(s, 140, 128, 8)];
    north.realm = south.realm;
    north.famine = true;
    north.starving = 0;
    north.climate = 0.2;
    s.tick = 2 * TICKS_PER_YEAR;
    expect(exodus(s, south, '')).toBe(false);
    const people = north.members.length;
    expect(exodus(s, north, 'cold')).toBe(true);
    expect(north.members).toHaveLength(0);
    expect(s.treks.list.at(-1)).toMatchObject({ city: south.id, flight: true, people });
    const told: string[] = [];
    s.events.on('city.abandoned', ({ data }) => told.push(String(data?.name)));
    years(s, 3);
    expect(s.cities.get(north.id)).toBeNull();
    expect(told).toEqual([]);
  });
});
