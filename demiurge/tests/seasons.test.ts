import { describe, expect, it } from 'vitest';
import { bountyOf } from '../src/civ/Fields';
import type { City } from '../src/civ/City';
import { layField } from '../src/civ/Layout';
import { wildFood } from '../src/civ/Nomads';
import { worthOf } from '../src/civ/Settling';
import { BUILDING, CROP, CROP_AIR, GOOD, HARVEST, SEASONS, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, TRADE, TREE, VEGETATION, YEAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeCity } from '../src/inspect/city';
import { describeTile } from '../src/inspect/tile';
import { cropPace, grassPace, snowlineAt, snowOn, swingAt } from '../src/sim/Seasons';
import { setTree } from '../src/sim/Trees';
import { FRUIT } from '../src/sim/Vegetation';
import type { Building } from '../src/world/Building';
import { build, city, flat, live, run, town } from './worlds';

const year = Array.from({ length: TICKS_PER_YEAR }, (_, tick) => tick);
const peak = (f: (tick: number) => number): number => year.reduce((best, tick) => (f(tick) > f(best) ? tick : best), 0);
const seasonAt = (tick: number): string => SEASONS[Math.floor(tick / TICKS_PER_SEASON) % 4];

/** Gives the air around a point a mean temperature of its own. */
function warm(s: Sim, x: number, y: number, mean: number, reach = 20): void {
  const { world } = s;
  for (let ty = y - reach; ty <= y + reach; ty++) for (let tx = x - reach; tx <= x + reach; tx++) if (world.inside(tx, ty)) world.temperature[ty * world.w + tx] = mean;
}

/** A farm with the same soil and the same rain as every other one, and air of its own. */
function field(s: Sim, c: City, x: number, y: number, mean: number): Building {
  warm(s, x, y, mean, 9);
  const farm = build(s, c, BUILDING.farm, x, y);
  layField(s, c, farm);
  for (const i of farm.land) {
    s.world.fertility[i] = 0.6;
    s.world.moisture[i] = 0.6;
    s.world.crop[i] = CROP.sown;
  }
  return farm;
}

/** Only the sun and the fields go on. */
function season(s: Sim, ticks: number, each: () => void = () => undefined): void {
  for (let k = 0; k < ticks; k++) {
    s.tick++;
    s.seasons.tick(s);
    if (s.tick % TRADE.crop.every === 0) s.fields.tick(s);
    each();
  }
}

/** Reaps what is ripe the moment it is, and sows again as soon as the ground allows it. Returns the ripe tiles, those half grown included. */
function tend(s: Sim, farm: Building, years: number): number {
  const { world } = s;
  let ripe = 0;
  season(s, years * TICKS_PER_YEAR, () => {
    for (const i of farm.land) {
      if (world.crop[i] >= CROP.ripe) {
        ripe++;
        world.crop[i] = CROP.tilled;
      }
      if (world.crop[i] < CROP.sown && cropPace(s.seasons.airAt(world, i)) > 0) world.crop[i] = CROP.sown;
    }
  });
  return farm.land.reduce((sum, i) => sum + world.crop[i] / CROP.ripe, ripe) / farm.land.length;
}

describe('the year', () => {
  it('is warmest in summer and whitest in late winter', () => {
    expect(seasonAt(peak(swingAt))).toBe('summer');
    expect(seasonAt(peak((tick) => -swingAt(tick)))).toBe('winter');
    expect(swingAt(peak(swingAt))).toBeCloseTo(YEAR.swing, 1);
    const whitest = peak(snowlineAt);
    expect(seasonAt(whitest)).toBe('winter');
    expect(whitest % TICKS_PER_SEASON).toBeGreaterThan(TICKS_PER_SEASON / 2);
    expect(seasonAt(peak((tick) => -snowlineAt(tick)))).toBe('summer');
  });

  it('comes back every year, without a jump', () => {
    for (const f of [swingAt, snowlineAt]) {
      for (const tick of year) {
        expect(f(tick + TICKS_PER_YEAR * 40)).toBeCloseTo(f(tick), 6);
        expect(Math.abs(f(tick + 1) - f(tick))).toBeLessThan(0.2);
      }
      expect(year.reduce((sum, tick) => sum + f(tick), 0) / TICKS_PER_YEAR).toBeCloseTo(f === swingAt ? 0 : YEAR.snow.middle, 3);
    }
  });

  it('lays snow in patches first, and only where it is cold', () => {
    const s = flat();
    const { world } = s;
    const mean = (n: number): number => {
      world.temperature[7] = n;
      return 7;
    };
    const most = Math.max(...year.map(snowlineAt));
    expect(snowOn(world, mean(most), most)).toBe(0);
    expect(snowOn(world, mean(most - YEAR.snow.soft / 2), most)).toBeCloseTo(0.5, 5);
    expect(snowOn(world, mean(most - YEAR.snow.soft - 1), most)).toBe(1);
    let before = 0;
    for (let line = -15; line < 15; line += 0.1) {
      const cover = snowOn(world, mean(0), line);
      expect(cover - before).toBeGreaterThanOrEqual(0);
      expect(cover - before).toBeLessThan(0.03);
      before = cover;
    }
    // Snow means frost: where it lies thick, nothing grows.
    for (const tick of year) for (let t = -12; t < 14; t += 2) if (snowOn(world, mean(t), snowlineAt(tick)) > YEAR.deep) expect(grassPace(t + swingAt(tick))).toBeLessThan(0.05);
    run(s, 1);
    expect([s.seasons.swing, s.seasons.line]).toEqual([swingAt(1), snowlineAt(1)]);
    expect(s.seasons.airAt(world, mean(9))).toBeCloseTo(9 + swingAt(1), 5);
  });
});

describe('crops', () => {
  it('follow the air', () => {
    expect([cropPace(-5), cropPace(CROP_AIR.none), cropPace(CROP_AIR.good), cropPace(20), cropPace(CROP_AIR.hot)]).toEqual([0, 0, 1, 1, 1]);
    expect(cropPace((CROP_AIR.none + CROP_AIR.good) / 2)).toBeCloseTo(0.5, 5);
    expect(cropPace(60)).toBe(CROP_AIR.burnt);
    for (let air = -10; air < 50; air += 0.5) expect(Math.abs(cropPace(air + 0.5) - cropPace(air))).toBeLessThan(0.1);
  });

  it('bring clearly more in mild and warm lands than in the cold north, from the same soil', () => {
    const s = flat();
    const c = city(s, 40, 40, 0);
    const [mild, cold, hot] = [14, 2, 26].map((mean, n) => tend(s, field(s, c, 80 + n * 30, 100, mean), 1));
    expect(mild).toBeGreaterThan(cold * 1.6);
    expect(hot).toBeGreaterThan(cold * 1.6);
    expect(Math.abs(hot / mild - 1)).toBeLessThan(0.25);
    // A field in the north still brings something.
    expect(cold).toBeGreaterThan(0.4);
  });

  it('bring about what the people expect of them', () => {
    const s = flat();
    const c = city(s, 40, 40, 0);
    const years = 4;
    const [mild, ...others] = [HARVEST.mild, -2, 4, 20, 29].map((mean, n) => ({ mean, won: tend(s, field(s, c, 30 + n * 30, 100, mean), years) }));
    expect(bountyOf(HARVEST.mild)).toBe(1);
    for (const { mean, won } of others) expect(won / mild.won, `${mean} °C`).toBeGreaterThan(bountyOf(mean) - 0.1);
    for (const { mean, won } of others) expect(won / mild.won, `${mean} °C`).toBeLessThan(bountyOf(mean) + 0.1);
    expect([-20, -10].map(bountyOf)).toEqual([0, 0]);
    for (let mean = -8; mean < 18; mean++) expect(bountyOf(mean + 1)).toBeGreaterThanOrEqual(bountyOf(mean));
  });

  it('rest in the frost, and what is ripe rots in it, but only there', () => {
    const s = flat();
    const { world } = s;
    const c = city(s, 40, 40, 0);
    const cold = field(s, c, 80, 100, 2);
    const mild = field(s, c, 120, 100, HARVEST.mild);
    for (const { land } of [cold, mild]) for (let k = 0; k < land.length; k += 2) world.crop[land[k]] = CROP.ripe;
    const before = new Map([...cold.land, ...mild.land].map((i) => [i, world.crop[i]]));
    let frost = 0;
    let rotten = 0;
    season(s, TICKS_PER_YEAR, () => {
      const frozen = s.seasons.airAt(world, cold.land[0]) <= CROP_AIR.none;
      if (frozen) frost++;
      for (const [i, was] of before) {
        const now = world.crop[i];
        if (now === was) continue;
        if (now < was) {
          expect(frozen && was >= CROP.ripe && world.temperature[i] === 2).toBe(true);
          rotten++;
        } else if (world.temperature[i] === 2) expect(frozen).toBe(false);
        before.set(i, now);
      }
    });
    expect(frost).toBeGreaterThan(TICKS_PER_YEAR * 0.35);
    expect(rotten).toBeGreaterThan(0);
    for (let k = 0; k < mild.land.length; k += 2) expect(world.crop[mild.land[k]]).toBe(CROP.ripe);
  });
});

describe('farmers', () => {
  /** Seasons in which a town with two farms sows and reaps, and whether ever in the frost. */
  function watch(mean: number, years: number): { sown: Set<string>; reaped: Set<string>; tiles: number; frozen: number } {
    const s = flat();
    const { world } = s;
    world.temperature.fill(mean);
    const c = town(s, 24);
    Object.assign(s.treks, { consider: () => undefined });
    const land = [96, 104].flatMap((y) => {
      const farm = build(s, c, BUILDING.farm, 112, y);
      layField(s, c, farm);
      return farm.land;
    });
    const before = land.map((i) => world.crop[i]);
    const seen = { sown: new Set<string>(), reaped: new Set<string>(), tiles: 0, frozen: 0 };
    for (let k = 0; k < years * TICKS_PER_YEAR; k++) {
      s.step();
      // The stores never fill up: there is always a need for more.
      if (s.tick % 40 === 0) c.stock[GOOD.grain] = 60;
      for (let n = 0; n < land.length; n++) {
        const now = world.crop[land[n]];
        const was = before[n];
        if (now === was) continue;
        before[n] = now;
        const frozen = cropPace(s.seasons.airAt(world, land[n])) === 0;
        if (was < CROP.sown && now === CROP.sown) {
          seen.sown.add(seasonAt(s.tick));
          if (frozen) seen.frozen++;
        } else if (was >= CROP.ripe && now === CROP.tilled && !frozen) {
          seen.reaped.add(seasonAt(s.tick));
          seen.tiles++;
        }
      }
    }
    return seen;
  }

  it('do not sow into frozen ground, work all year where there is none, and win more there', () => {
    const [cold, hot] = [watch(1, 6), watch(24, 6)];
    expect([cold.frozen, hot.frozen]).toEqual([0, 0]);
    expect(cold.sown.size).toBeGreaterThan(0);
    expect(cold.sown.has('winter')).toBe(false);
    expect([hot.sown.has('winter'), hot.reaped.has('winter')]).toEqual([true, true]);
    expect(hot.tiles).toBeGreaterThan(cold.tiles * 1.3);
  }, 30000);

  it('clear no fields where nothing ripens', () => {
    const farms = [-9, HARVEST.mild].map((mean) => {
      const s = flat();
      s.world.temperature.fill(mean);
      const c = town(s, 12);
      run(s, TICKS_PER_SEASON);
      return c.buildings.filter((b) => b.type === BUILDING.farm).length;
    });
    expect(farms[0]).toBe(0);
    expect(farms[1]).toBeGreaterThan(0);
  });
});

describe('grass', () => {
  it('sleeps in the cold, grows in the warmth, and withers in the heat of dry lands', () => {
    const s = live('meadow', { kind: 'grassland' });
    const { world } = s;
    const patch = (x: number, mean: number, moisture: number, share: number): number[] => {
      warm(s, x, 60, mean, 6);
      return Array.from({ length: 25 }, (_, n) => {
        const i = (58 + Math.floor(n / 5)) * world.w + x - 2 + (n % 5);
        world.moisture[i] = moisture;
        world.grass[i] = world.grassLimit(i) * share;
        return i;
      });
    };
    const mean = (tiles: number[]): number => tiles.reduce((sum, i) => sum + world.grass[i] / world.grassLimit(i), 0) / tiles.length;
    // Only the sun and the grass go on: no animals graze.
    const grow = (ticks: number): void => {
      for (let k = 0; k < ticks; k++) {
        s.tick++;
        s.seasons.tick(s);
        s.grass.tick(s);
      }
    };
    s.tick = TICKS_PER_SEASON * 3;
    const [cold, mild] = [patch(40, 0, 0.6, 0.2), patch(80, 16, 0.6, 0.2)];
    grow(TICKS_PER_SEASON);
    expect(mean(cold)).toBeCloseTo(0.2, 2);
    const winter = mean(mild);
    expect(winter).toBeGreaterThan(0.21);
    grow(TICKS_PER_SEASON * 2);
    expect(mean(cold)).toBeGreaterThan(0.25);
    expect(mean(mild)).toBeGreaterThan(mean(cold) + 0.1);
    s.tick = TICKS_PER_SEASON;
    const [dry, wet] = [patch(120, 31, 0.15, 1), patch(160, 31, 0.95, 1)];
    grow(TICKS_PER_SEASON);
    expect(mean(dry)).toBeLessThan(0.85);
    expect(mean(wet)).toBeGreaterThan(0.95);
  });
});

describe('wild food', () => {
  it('is there for the picking in mild air only: no berries in the chill, no roots under deep snow', () => {
    const s = flat();
    const { world } = s;
    const bush = (x: number, mean: number): number => {
      warm(s, x, 60, mean, 4);
      const i = 60 * world.w + x;
      setTree(world, i, TREE.berry, STAGE.mature);
      return i;
    };
    const bushes = [2, HARVEST.mild].map((mean, n) => bush(60 + n * 30, mean));
    const chilly = bush(120, VEGETATION.berryAir - YEAR.swing - 1);
    let early = 0;
    const since = new Map<number, number>();
    for (let k = 0; k < TICKS_PER_YEAR; k++) {
      s.tick++;
      s.seasons.tick(s);
      s.vegetation.tick(s);
      for (const i of [...bushes, chilly]) {
        if (world.berries[i] !== FRUIT.ripe || since.has(i)) continue;
        since.set(i, s.tick);
        if (s.seasons.airAt(world, i) <= VEGETATION.berryAir) early++;
      }
    }
    expect(early).toBe(0);
    expect(bushes.every((i) => since.has(i))).toBe(true);
    expect(since.has(chilly)).toBe(false);

    const meadow = 100 * world.w + 60;
    world.temperature[meadow] = 0;
    world.grass[meadow] = 200;
    s.tick = peak(swingAt);
    s.seasons.tick(s);
    expect(wildFood(s, meadow)).toBeGreaterThan(0.15);
    s.tick = peak(snowlineAt);
    s.seasons.tick(s);
    expect(s.seasons.snowAt(world, meadow)).toBeGreaterThan(YEAR.deep);
    expect(wildFood(s, meadow)).toBe(0);
  });

  it('and good summers are what settlers look for', () => {
    const s = flat();
    const worth = [-6, 2, HARVEST.mild].map((mean) => {
      warm(s, 60, 60, mean);
      return worthOf(s.world, 0, 60, 60);
    });
    expect(worth[1]).toBeGreaterThan(worth[0]);
    expect(worth[2]).toBeGreaterThan(worth[1]);
  });
});

describe('the Inspector', () => {
  const rowsOf = (s: Sim, i: number): Map<string, { value: string; why?: string }> => new Map(describeTile(s, i).sections.flatMap((x) => x.rows).map((r) => [r.label, r]));

  it('tells the air, the snow and the crop of the moment', () => {
    const s = flat();
    const { world } = s;
    const c = city(s, 40, 40, 0);
    const farm = field(s, c, 100, 100, 2);
    const [i] = farm.land;
    const at = (tick: number): Map<string, { value: string; why?: string }> => {
      s.tick = tick;
      s.seasons.tick(s);
      return rowsOf(s, i);
    };
    const summer = at(peak(swingAt));
    expect(summer.get('Air now')).toMatchObject({ value: '12 °C', why: 'Summer: 10 °C above the mean of the year.' });
    expect(summer.has('Snow')).toBe(false);
    world.crop[i] = 125;
    expect(at(peak(swingAt)).get('Crop')).toMatchObject({ value: '50 %', why: 'Good weather for growing.' });
    const winter = at(peak(snowlineAt));
    expect(winter.get('Air now')).toMatchObject({ value: '−8 °C', why: 'Winter: 10 °C below the mean of the year.' });
    expect(winter.get('Snow')).toMatchObject({ value: '100 %', why: 'Everything rests under it until the air warms up.' });
    expect(winter.get('Crop')?.why).toBe('Too cold: it rests until spring.');
    const spring = TICKS_PER_SEASON * 0.8;
    expect(at(spring).get('Crop')?.why).toMatch(/^The cool air holds it back: \d+ % of full growth\.$/);
    world.temperature[i] = 28;
    expect(at(peak(swingAt)).get('Crop')?.why).toMatch(/^The heat holds it back: \d+ % of full growth\.$/);
    world.temperature[i] = 11;
    expect(at(peak(snowlineAt)).get('Snow')?.why).toMatch(/^The first patches lie/);
    world.crop[i] = CROP.ripe;
    expect(at(0).get('Crop')).toMatchObject({ value: 'Ripe', why: 'It waits for the scythe and rots in the frost.' });
    world.crop[i] = CROP.tilled;
    world.temperature[i] = 2;
    expect(at(0).get('Crop')).toMatchObject({ value: 'Bare furrows', why: 'Nobody sows into frozen ground.' });
    expect(at(peak(swingAt)).get('Crop')?.why).toBeUndefined();
    world.crop[i] = CROP.none;
    expect(at(0).has('Crop')).toBe(false);
  });

  it('tells what the climate makes of the harvests of a city', () => {
    const s = flat();
    s.world.temperature.fill(2);
    const c = town(s, 12);
    build(s, c, BUILDING.farm, 112, 96);
    run(s, TICKS_PER_SEASON);
    const row = describeCity(s, c).sections.flatMap((x) => x.rows).find((r) => r.label === 'Harvests');
    expect(row?.value).toBe(`${Math.round(bountyOf(2) * 100)} %`);
    expect(row?.why).toContain('2 °C');
  });
});
