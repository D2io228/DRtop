import { describe, expect, it } from 'vitest';
import { levelsOf } from '../src/audio/Ambience';
import { chanceOf, type Hour } from '../src/audio/Calls';
import { Ear } from '../src/audio/Ear';
import { skyFactor } from '../src/audio/Music';
import { emptyScene, mingle, type Scene, survey } from '../src/audio/Scene';
import { AMBIENCE, BIOME, CALLS, type CallId, SKY_MUSIC } from '../src/engine/config';
import { calm, flat, live, town } from './worlds';

const NOON: Hour = { night: 0, dusk: 0, dawn: 0 };
const NIGHT: Hour = { night: 1, dusk: 0, dawn: 0 };
const DAWN: Hour = { night: 0.4, dusk: 0, dawn: 1 };
const HOURS = [DAWN, NOON, NIGHT];

function ear(x: number, y: number, zoom = 20): Ear {
  return Object.assign(new Ear(), { x, y, zoom, halfW: 640 / zoom, halfH: 400 / zoom });
}
const seen = (more: Partial<Scene>): Scene => Object.assign(emptyScene(), { close: 1, gale: 0.25, forest: 0.5, meadow: 0.9, marsh: 0.3, stream: 0.2 }, more);
const levels = (scene: Scene, season: number, hour: Hour) => {
  const out = Object.fromEntries(Object.keys(AMBIENCE.beds).map((id) => [id, 0])) as Record<keyof typeof AMBIENCE.beds, number>;
  levelsOf(scene, season, hour, out);
  return out;
};
const often = (id: CallId, scene: Scene, season: number, hour: Hour): number => CALLS[id].rate[season] * chanceOf(id, scene, hour);

describe('What a place sounds like', () => {
  it('has crickets on warm nights, cicadas at noon in summer, and neither in rain, storm or winter', () => {
    const warm = seen({ heat: 0.9 });
    expect(levels(warm, 1, NIGHT).crickets).toBeGreaterThan(0.6);
    expect(levels(warm, 1, NOON).crickets).toBe(0);
    expect(levels(warm, 1, NOON).cicadas).toBeGreaterThan(0.5);
    expect(levels(warm, 1, NIGHT).cicadas).toBe(0);
    expect(levels(warm, 0, NOON).cicadas).toBe(0);
    for (const hour of HOURS) {
      expect(levels(seen({ heat: 0.9, rain: 0.6 }), 1, hour)).toMatchObject({ crickets: 0, cicadas: 0 });
      expect(levels(warm, 3, hour)).toMatchObject({ crickets: 0, cicadas: 0 });
    }
  });

  it('wakes with a chorus of birds and the rooster of the town, and leaves the night to owls and frogs', () => {
    const home = seen({ people: 12, town: town(flat(), 9) });
    expect(often('bird', home, 0, DAWN)).toBeGreaterThan(1.4 * often('bird', home, 0, NOON));
    expect(often('bird', home, 0, NOON)).toBeGreaterThan(0.3);
    expect(often('bird', home, 0, NIGHT)).toBe(0);
    expect(often('rooster', home, 1, DAWN)).toBeGreaterThan(0.3);
    expect(often('rooster', home, 1, NOON) + often('rooster', home, 1, NIGHT) + often('rooster', seen({}), 1, DAWN)).toBe(0);
    for (const id of ['owl', 'frog'] as const) {
      expect(often(id, home, 0, NIGHT)).toBeGreaterThan(0.1);
      expect(often(id, home, 0, NOON)).toBe(0);
    }
    expect(often('frog', home, 3, NIGHT)).toBe(0);
  });

  it('tells the seasons apart by day: singing, dry leaves and birds of passage, crows', () => {
    const wood = seen({});
    expect(often('bird', wood, 0, NOON)).toBeGreaterThan(4 * often('bird', wood, 2, NOON));
    expect(levels(wood, 2, NOON).leaves).toBeGreaterThan(1.5 * levels(wood, 1, NOON).leaves);
    expect(often('goose', wood, 2, NOON)).toBeGreaterThan(0.05);
    expect(often('goose', wood, 1, NOON)).toBe(0);
    expect(often('crow', seen({ snow: 1 }), 3, NOON)).toBeGreaterThan(10 * often('crow', wood, 0, NOON));
    expect(levels(wood, 3, NOON).howl).toBeGreaterThan(0);
    expect(levels(wood, 1, NOON).howl).toBe(0);
  });

  it('grows louder with rain and wind, and nobody sings in it', () => {
    const drizzle = levels(seen({ rain: 0.2 }), 1, NOON);
    const pour = levels(seen({ rain: 0.95, gale: 0.9 }), 1, NOON);
    expect(drizzle.rain).toBeGreaterThan(0.2);
    expect(drizzle.downpour).toBe(0);
    expect(pour.downpour).toBeGreaterThan(0.8);
    for (const id of ['wind', 'howl', 'leaves', 'rain'] as const) expect(pour[id]).toBeGreaterThan(drizzle[id]);
    for (const id of ['bird', 'owl', 'goose', 'crow'] as const) for (const hour of HOURS) expect(often(id, seen({ rain: 0.95, gale: 0.9 }), 2, hour)).toBeLessThan(0.02);
  });
});

describe('The view as the ear finds it', () => {
  it('finds a warm meadow in summer and snow in winter', () => {
    const s = flat();
    const { world } = s;
    const [x, y] = [world.w / 2, world.h / 2];
    const at = (tick: number): Scene => {
      const scene = emptyScene();
      s.tick = tick;
      s.seasons.tick(s);
      survey(s, ear(x, y), scene);
      return scene;
    };
    const summer = at(225);
    const winter = at(525);
    expect(summer.meadow).toBeGreaterThan(0.6);
    expect(summer.snow).toBe(0);
    expect(winter.meadow).toBeLessThan(summer.meadow);
    expect(winter.heat).toBe(0);
  });

  it('hears a gale in a blizzard, and snow that falls without rain', () => {
    const s = calm(live('ears', { kind: 'grassland' }));
    const [x, y] = [s.world.w / 2, s.world.h / 2];
    const scene = emptyScene();
    survey(s, ear(x, y), scene);
    const before = scene.gale;
    expect(scene.flakes + scene.gloom).toBe(0);
    s.blizzards.call(s, x, y, 22);
    for (let k = 0; k < 60; k++) s.step();
    survey(s, ear(x, y), scene);
    expect(scene.gale).toBeGreaterThan(before + 0.3);
    expect(scene.flakes).toBeGreaterThan(0.4);
    expect(scene.gloom).toBeGreaterThan(0.4);
    expect(scene.rain).toBeLessThan(0.1);
  });

  it('knows a river from the sea, and a town from the wild', () => {
    const s = live('velmora');
    const { world } = s;
    const scene = emptyScene();
    const river = world.riverDistance.findIndex((d, i) => d === 0 && world.biome[i] === BIOME.forest);
    survey(s, ear(river % world.w, Math.floor(river / world.w)), scene);
    expect(scene.stream).toBeGreaterThan(0.1);
    expect(scene.marsh).toBeGreaterThan(0.05);
    mingle(s, ear(river % world.w, Math.floor(river / world.w)), scene);
    expect(scene.town).toBeNull();
  });
});

describe('The sky in the music', () => {
  const plain = { night: 0, dawn: 0, gloom: 0, frost: 0 };
  it('changes nothing at noon, darkens by night and under clouds, and brightens at dawn', () => {
    for (const kind of [SKY_MUSIC.notes, SKY_MUSIC.warmth, SKY_MUSIC.pads]) expect(skyFactor(kind, plain)).toBe(1);
    expect(skyFactor(SKY_MUSIC.notes, { ...plain, night: 1 })).toBeLessThan(0.7);
    expect(skyFactor(SKY_MUSIC.warmth, { ...plain, gloom: 1 })).toBeLessThan(0.7);
    expect(skyFactor(SKY_MUSIC.notes, { ...plain, dawn: 1 })).toBeGreaterThan(1.4);
    expect(skyFactor(SKY_MUSIC.warmth, { night: 1, dawn: 0, gloom: 1, frost: 1 })).toBeGreaterThan(0.3);
  });
});
