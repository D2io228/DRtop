import { describe, expect, it } from 'vitest';
import { ATLAS, SOCIETY_MODES, SPLITS, TICKS_PER_YEAR } from '../src/engine/config';
import { CELLS, draw, unroll } from '../src/chronicle/Atlas';
import { atlasOf, landPast, partOf } from '../src/inspect/atlas';
import { economyRows, folkRows, orderRows } from '../src/inspect/realmLife';
import { townMapRows } from '../src/inspect/townMaps';
import { paintPlate } from '../src/render/AtlasMap';
import { densityOf, houseOver, larderOf, tongueOf, wealthOf } from '../src/society/Measures';
import { wrong, wrongsIn } from '../src/society/Order';
import { courts, realmOf, run } from './worlds';

const two = () => {
  const { s, from: a, to: b } = courts(0, 1);
  run(s, 40);
  return { s, a, b };
};

describe('atlas', () => {
  it('keeps every cell of the map, and who held it', () => {
    const { s } = two();
    const plate = draw(s);
    const cells = unroll(plate);
    expect(cells.length).toBe(CELLS);
    expect(plate.runs.reduce((sum, n, k) => sum + (k % 2 === 1 ? n : 0), 0)).toBe(CELLS);
    for (const c of s.cities.list) {
      const at = Math.floor((c.y * ATLAS.side) / s.world.h) * ATLAS.side + Math.floor((c.x * ATLAS.side) / s.world.w);
      expect(cells[at]).toBe(c.id);
      expect(plate.towns.get(c.id)).toMatchObject({ realm: c.realm, race: c.race, people: c.members.length });
    }
  });

  it('forgets the oldest plates first, but never the very first one', () => {
    const { s } = two();
    const { atlas } = s.chronicle;
    const first = atlas.plates[0].tick;
    for (let k = 0; k < ATLAS.most * ATLAS.every * 1.5; k++) atlas.look(s);
    expect(atlas.plates.length).toBeLessThanOrEqual(ATLAS.most);
    expect(atlas.plates.length).toBeGreaterThan(ATLAS.most / 2);
    expect(atlas.plates[0].tick).toBe(first);
    expect(atlas.at(-1)).toBe(0);
    expect(atlas.at(s.tick)).toBe(atlas.plates.length - 1);
  });

  it('shows a page by every split, with all the land shared out', () => {
    const { s, a, b } = two();
    s.chronicle.atlas.plates.push(draw(s));
    for (const split of SPLITS) {
      const view = atlasOf(s, split, null, false);
      expect(view.today).toBe(true);
      expect(view.rows.length).toBeGreaterThan(0);
      const picture = paintPlate(view.picture);
      expect(picture.length).toBe(CELLS);
      expect(new Set(picture).size).toBeGreaterThan(2);
    }
    const [towns] = [draw(s).towns];
    const [one, other] = [towns.get(a.id), towns.get(b.id)];
    expect(one && partOf('realms', one)).toBe(a.realm);
    expect(other && partOf('peoples', other)).toBe(b.race + 1);
    expect(atlasOf(s, 'realms', 0, false).at).toBe(0);
  });

  it('knows how the land of a kingdom has changed', () => {
    const { s, a } = two();
    expect(landPast(s, a.realm)).toBeNull();
    const { atlas } = s.chronicle;
    const now = draw(s);
    atlas.plates.push({ ...now, tick: now.tick }, { ...now, tick: now.tick + 1, runs: Uint16Array.from([0, CELLS]) });
    const past = landPast(s, a.realm);
    expect(past?.most).toBeGreaterThan(0);
    expect(past?.year).toBe(1);
  });
});

describe('maps of society', () => {
  it('measure every town in its own way', () => {
    const { s, a } = two();
    a.wealth = a.members.length * 40;
    a.coffer = 0;
    expect(wealthOf(a)).toBeGreaterThanOrEqual(40);
    a.tiles = 200;
    expect(densityOf(a)).toBeCloseTo(a.members.length / 2);
    a.famine = true;
    expect(larderOf(a)).toBe(0);
    const k = realmOf(s, a);
    expect(houseOver(s, a)).toBe(k.ruler ? (s.folk.get(k.ruler.person)?.house ?? 0) : 0);
    const mother = s.cultures.get(a.culture);
    expect(mother && tongueOf(s, mother)).toEqual({ root: mother, steps: 0 });
  });

  it('name towns or families below every map', () => {
    const { s } = two();
    for (const mode of SOCIETY_MODES) {
      const rows = townMapRows(s, mode);
      if (mode !== 'houses') expect(rows.length, mode).toBeGreaterThan(0);
      for (const { label, value, city } of rows) {
        expect(label).not.toBe('');
        expect(value).not.toMatch(/NaN|undefined|\{/);
        expect(s.cities.get(city)).not.toBeNull();
      }
    }
  });
});

describe('the card of a kingdom', () => {
  it('counts what people do to each other, and forgets it within years', () => {
    const { s, a } = two();
    const [frauds, killings] = [wrongsIn(s, a, 'fraud'), wrongsIn(s, a, 'killing')];
    for (let n = 0; n < 6; n++) wrong(s, a, 'fraud');
    wrong(s, a, 'killing');
    expect(wrongsIn(s, a, 'fraud')).toBeCloseTo(frauds + 6);
    expect(wrongsIn(s, a, 'killing')).toBeCloseTo(killings + 1);
    a.wrongs.tick -= TICKS_PER_YEAR * 4;
    expect(wrongsIn(s, a, 'fraud')).toBeLessThan(0.2);
  });

  it('tells who lives there, what they live on, and where a rising is near', () => {
    const { s, a } = two();
    a.loyalty = 10;
    const k = realmOf(s, a);
    const rows = [...folkRows(s, k), ...economyRows(s, k), ...orderRows(s, k)];
    for (const { label, value, why } of rows) expect(`${label} ${value} ${why ?? ''}`).not.toMatch(/NaN|undefined|\{/);
    expect(rows.find(({ label }) => label === 'Danger of revolt')?.links?.[0].name).toBe(a.name);
    expect(rows.some(({ label }) => label === 'Trade balance')).toBe(true);
  });
});
