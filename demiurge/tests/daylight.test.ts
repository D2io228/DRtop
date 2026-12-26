import { describe, expect, it } from 'vitest';
import { BUILDING, BUILDINGS, DAY, isRampart, LAMP_HOURS, LOOKS_OF_BUILDINGS, RACES, TICKS_PER_YEAR } from '../src/engine/config';
import { PHASE, STAND, type Building } from '../src/world/Building';
import { LIGHT_KINDS } from '../src/render/art/buildings/lights';
import { drawBuilding } from '../src/render/art/buildings/plans';
import { DayClock, sunAt, WATCH } from '../src/render/DayClock';
import { fadeGrade, gradeAt, isPlain, plainGrade } from '../src/render/daylight';
import { codeOf } from '../src/render/Lamps';
import { LEVELS, levelAt } from '../src/render/lampRules';
import { LightBuffer } from '../src/render/LightBuffer';
import { ramp } from '../src/render/Palette';
import type { Siege } from '../src/war/Siege';
import { build, city, flat } from './worlds';

const FRAME = 1000 / 60;
/** Tick at which day and night are as long as in the middle of the year's swing. */
const EVEN = Math.round((DAY.midsummer + 0.25) * TICKS_PER_YEAR);

function clock(tick = EVEN): DayClock {
  const day = new DayClock();
  day.begin(tick);
  return day;
}

/** Shares of a day, measured by walking through it. */
function shares(day: DayClock): number[] {
  const seen = [0, 0, 0, 0];
  const n = 20000;
  for (let k = 0; k < n; k++) {
    day.set(k / n);
    seen[Math.min(3, Math.floor(day.watch))] += 1 / n;
  }
  return seen;
}

describe('The clock of the day', () => {
  it('begins in the morning, in daylight', () => {
    const day = clock();
    expect(day.hour).toBe(DAY.begins);
    expect(day.night).toBe(0);
    expect(day.watch).toBeGreaterThan(WATCH.day);
    expect(day.hour).toBeLessThan(0.5);
  });

  it('runs on played time alone: a whole day in its own length, however many ticks pass', () => {
    for (const ticks of [0, 1, 25]) {
      const day = clock();
      let [turns, last, tick] = [0, day.hour, EVEN];
      for (let ms = 0; ms < DAY.seconds * 1000 * 3; ms += FRAME) {
        day.advance(FRAME, (tick += ticks));
        if (day.hour < last) turns++;
        // Never faster than the day allows.
        else expect(day.hour - last).toBeLessThanOrEqual(FRAME / 1000 / DAY.seconds + 1e-9);
        last = day.hour;
        expect(day.hour).toBeGreaterThanOrEqual(0);
        expect(day.hour).toBeLessThan(1);
      }
      expect(turns).toBe(3);
      expect(day.hour).toBeCloseTo(DAY.begins, 2);
    }
  });

  it('stands still while no time is played, and does not jump after a break', () => {
    const day = clock();
    const { hour, watch } = day;
    for (let k = 0; k < 100; k++) day.advance(0, EVEN + k * 50);
    expect([day.hour, day.watch]).toEqual([hour, watch]);
    day.advance(60000, EVEN);
    expect(day.hour - hour).toBeLessThan(0.02);
  });

  it('gives every part of the day its share', () => {
    const [dusk, night, dawn, light] = shares(clock());
    expect(dusk).toBeCloseTo(DAY.dusk, 2);
    expect(night).toBeCloseTo(DAY.night, 2);
    expect(dawn).toBeCloseTo(DAY.dawn, 2);
    expect(light).toBeCloseTo(0.6, 2);
  });

  it('knows short winter days and long summer days, and never lets them flicker', () => {
    const summer = shares(clock(Math.round(DAY.midsummer * TICKS_PER_YEAR)));
    const winter = shares(clock(Math.round((DAY.midsummer + 0.5) * TICKS_PER_YEAR)));
    expect(winter[1] - summer[1]).toBeCloseTo(DAY.tilt * 2, 2);
    expect(summer[3]).toBeGreaterThan(winter[3]);
    // At the highest speed a year passes in little more than a second.
    const day = clock();
    let tick = EVEN;
    for (let k = 0; k < 600; k++) {
      const { sun } = day;
      day.advance(FRAME, (tick += 9));
      expect(Math.abs(day.sun - sun)).toBeLessThanOrEqual((DAY.follow * FRAME) / 1000 + 1e-9);
    }
    expect(sunAt(DAY.midsummer * TICKS_PER_YEAR)).toBeCloseTo(1);
  });

  it('can be held at an hour and let go again', () => {
    const day = clock();
    day.set(0);
    expect(day.night).toBe(1);
    day.advance(5000, EVEN);
    expect(day.hour).toBe(0);
    day.begin(EVEN);
    expect(day.hour).toBe(0);
    day.run();
    day.advance(FRAME, EVEN);
    expect(day.hour).toBeGreaterThan(0);
  });

  it('says how dark it is without a jump: dusk and dawn lead into the night and out of it', () => {
    const day = clock();
    let last = -1;
    for (let k = 0; k <= 4000; k++) {
      day.set(k / 4000);
      if (last >= 0) expect(Math.abs(day.night - last)).toBeLessThan(0.01);
      last = day.night;
      if (day.night === 1) expect(day.dusk + day.dawn).toBeLessThan(0.01);
    }
  });
});

describe('The light of the day', () => {
  const at = (watch: number, sun = 0): ReturnType<typeof plainGrade> => gradeAt(watch, sun, plainGrade());
  /** Brightness of a meadow in this light, against noon. */
  const meadow = (watch: number, sun = 0): number => {
    const { r, g, b, liftR, liftG, liftB } = at(watch, sun);
    const n = Number.parseInt(ramp('grassland').hex[2].slice(1), 16);
    const [gr, gg, gb] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    const weigh = (x: number, y: number, z: number): number => x * 0.2126 + y * 0.7152 + z * 0.0722;
    return weigh(gr * r + liftR, gg * g + liftG, gb * b + liftB) / weigh(gr, gg, gb);
  };

  it('changes nothing at noon in spring and autumn, and little in any season', () => {
    expect(isPlain(at(3.5))).toBe(true);
    for (const sun of [-1, 1]) expect(meadow(3.5, sun)).toBeGreaterThan(0.97);
  });

  it('never jumps, not even from day to dusk', () => {
    let last = at(0);
    for (let k = 1; k <= 4000; k++) {
      const next = at((k / 1000) % 4);
      for (const key of Object.keys(last) as Array<keyof typeof last>) expect(Math.abs(next[key] - last[key])).toBeLessThan(0.006);
      last = next;
    }
  });

  it('is darkest at night, and never too dark to read the land', () => {
    let [least, when] = [2, 0];
    for (let k = 0; k < 400; k++) {
      const light = meadow(k / 100);
      if (light < least) [least, when] = [light, k / 100];
    }
    expect(when).toBeGreaterThanOrEqual(WATCH.night);
    expect(when).toBeLessThanOrEqual(WATCH.dawn);
    for (const sun of [-1, 0, 1]) for (let k = 0; k < 400; k++) expect(meadow(k / 100, sun)).toBeGreaterThan(0.45);
    expect(least).toBeLessThan(0.6);
  });

  it('turns amber at dusk, deep blue at night and pink at dawn', () => {
    const [dusk, night, dawn] = [at(0.35), at(1.5), at(2.6)];
    expect(dusk.r).toBeGreaterThan(dusk.g);
    expect(dusk.g).toBeGreaterThan(dusk.b);
    expect(night.b).toBeGreaterThan(night.g * 1.4);
    expect(night.g).toBeGreaterThan(night.r);
    expect(dawn.r).toBeGreaterThan(dawn.b);
    expect(dawn.b).toBeGreaterThan(dawn.g);
  });

  it('gives way to a thematic map', () => {
    const night = at(1.5);
    fadeGrade(night, 1);
    expect(isPlain(night)).toBe(true);
  });
});

describe('Lamps', () => {
  const spots = Array.from({ length: 1200 }, (_, k) => [k % 40, (k / 40) | 0, k % 5] as const);

  it('go on one after the other at dusk, and never off before the night', () => {
    for (const kind of LIGHT_KINDS) {
      const last = spots.map(() => 0);
      let before = 0;
      const steps = new Set<number>();
      for (let w = 0; w <= 1; w += 0.005) {
        let burning = 0;
        spots.forEach(([x, y, n], k) => {
          const level = levelAt(kind, w, x, y, n);
          expect(level).toBeGreaterThanOrEqual(last[k]);
          expect(level).toBeLessThanOrEqual(LEVELS);
          last[k] = level;
          if (level > 0) burning++;
        });
        expect(burning).toBeGreaterThanOrEqual(before);
        before = burning;
        steps.add(burning);
      }
      expect(before).toBe(spots.length);
      // Not all at once.
      expect(steps.size).toBeGreaterThan(15);
    }
  });

  it('go out in the night, but some windows stay lit until dawn', () => {
    const count = (w: number): number => spots.filter(([x, y, n]) => levelAt('pane', w, x, y, n) > 0).length / spots.length;
    expect(count(1.999)).toBeLessThan(count(1.3));
    expect(count(1.999)).toBeCloseTo(LAMP_HOURS.pane.stay, 1);
    for (const kind of LIGHT_KINDS) for (const [x, y, n] of spots) expect(levelAt(kind, WATCH.day, x, y, n)).toBe(0);
  });

  it('lie inside the picture of their building, on pixels that are there, for every type, race and look', () => {
    const lit = new Set<string>();
    let most = 0;
    for (let type = 0; type < BUILDINGS.length; type++) {
      for (let race = 0; race < RACES.length; race++) {
        for (let look = 0; look < LOOKS_OF_BUILDINGS; look++) {
          for (let variant = 0; variant < (isRampart(type) ? 16 : 4); variant++) {
            for (const phase of Object.values(PHASE)) {
              const { w, h, ax, ay, pixels, lights } = drawBuilding(type, race, look, variant, ramp('linen'), phase);
              most = Math.max(most, lights.length);
              if (phase < PHASE.whole || phase === PHASE.ruin) expect(lights).toHaveLength(0);
              for (const { kind, dots, x, y, w: wide, h: high } of lights) {
                lit.add(`${BUILDINGS[type].key} ${race}`);
                expect(LIGHT_KINDS).toContain(kind);
                expect(dots.length).toBeGreaterThan(0);
                for (let k = 0; k < dots.length; k += 2) {
                  const [px, py] = [dots[k] + ax, ay - 1 - dots[k + 1]];
                  if (px < 0 || py < 0 || px >= w || py >= h || pixels[py * w + px] === 0) throw new Error(`${BUILDINGS[type].key} ${race} ${look} ${variant} ${phase}: ${kind} at ${px}, ${py} of ${w} × ${h}`);
                  expect(dots[k] >= x && dots[k] < x + wide && dots[k + 1] >= y && dots[k + 1] < y + high).toBe(true);
                }
              }
            }
          }
        }
      }
    }
    // Two bits per lamp and building.
    expect(most).toBeLessThanOrEqual(16);
    for (const key of ['house', 'hall', 'smithy', 'temple', 'market', 'barracks', 'tower', 'gate', 'wall', 'hearth']) for (let race = 0; race < RACES.length; race++) expect(lit).toContain(`${key} ${race}`);
  });

  it('are dark where nobody lives, in ruins, and on most walls in times of peace', () => {
    const s = flat();
    const c = city(s, 64, 64, 6);
    const house = build(s, c, BUILDING.house, 60, 60);
    const picture = (b: Building): Parameters<typeof codeOf>[2] => {
      const plain = drawBuilding(b.type, b.race, b.look, 0, ramp('linen'), b.stand === STAND.ruin ? PHASE.ruin : PHASE.whole);
      return { id: 0, smoke: null, flag: null, plain, snow: new Int32Array(3), lights: plain.lights };
    };
    expect(codeOf(s, house, picture(house), 1.01, 0)).toBe(0);
    expect(codeOf(s, house, picture(house), 1.01, 2)).toBeGreaterThan(0);
    expect(codeOf(s, house, picture(house), 3.5, 2)).toBe(0);
    // Every wall has a place for a torch, and in war all of them burn.
    const walls = Array.from({ length: 40 }, (_, k) => {
      const wall = build(s, c, BUILDING.wall, 40 + (k % 10), 40 + Math.floor(k / 10));
      wall.stand = STAND.whole;
      return wall;
    });
    const burning = (): number => walls.filter((b) => codeOf(s, b, picture(b), 1.5, 0) > 0).length;
    const peace = burning();
    expect(peace).toBeGreaterThan(0);
    expect(peace).toBeLessThan(walls.length / 2);
    s.sieges.list.push({ city: c.id } as Siege);
    expect(burning()).toBe(walls.length);
    s.sieges.list.length = 0;
    house.stand = STAND.ruin;
    expect(codeOf(s, house, picture(house), 1.01, 2)).toBe(0);
    house.stand = STAND.whole;
    house.city = 0;
    expect(codeOf(s, house, picture(house), 1.01, 2)).toBe(0);
  });
});

describe('Light on the ground', () => {
  it('adds up, fades to nothing and is written in few steps', () => {
    const buffer = new LightBuffer(32);
    expect(buffer.isEmpty).toBe(true);
    buffer.pool(16, 16, 10, 10, 10, [1, 0.7, 0.3], 0.8);
    const out = new Uint32Array(32 * 32);
    buffer.write(out, 7, true);
    const alphas = new Set(Array.from(out, (p) => p >>> 24));
    expect(alphas.size).toBeLessThanOrEqual(8);
    expect(out[16 * 32 + 16] >>> 24).toBeGreaterThan(150);
    expect(out[0]).toBe(0);
    buffer.clear();
    expect(buffer.isEmpty).toBe(true);
    buffer.write(out, 7, true);
    expect(out.every((p) => p === 0)).toBe(true);
  });
});
