import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BIOMES, BUILDING, CHUNK, LEAF_TURNS, NP_MID, SEASON_LOOK, STAGE, TICKS_PER_YEAR, TREE, TREES, YEAR } from '../src/engine/config';
import { hash2, Rng } from '../src/engine/Rng';
import type { Sim } from '../src/engine/Sim';
import { drawBuilding } from '../src/render/art/buildings/plans';
import { BLANKET, snowOver } from '../src/render/art/snowfall';
import { POSE, type TreeImage } from '../src/render/art/Easel';
import { CROWN, crownFor, CROWNS, RIPE, sheds, TREE_SLOTS, TREE_VARIANTS, TreeArt } from '../src/render/art/trees';
import {
  BIOME_INK, CODE_MASK, colorCode, EDGE_SHADE, FOAM_CODE, FROST, frostCode, ink, leafTimes, LIES, lookAt, PAINT, poolCode, riverCode, setLook, shadeCode, stepCode,
  WATER_LAST, waterCode,
} from '../src/render/Codes';
import { Foliage, mainOf, middleOf, middleShareOf, overOf, shareOf, shedsAt, underOf } from '../src/render/Foliage';
import { Grove } from '../src/render/Grove';
import { buildRamp, ramp, SNOW } from '../src/render/Palette';
import { Particles, TYPE } from '../src/render/Particles';
import type { SpriteAtlas } from '../src/render/SpriteAtlas';
import { SeasonLook, Tint } from '../src/render/Tint';
import { variantAt } from '../src/render/TreeSpot';
import { snowlineAt } from '../src/sim/Seasons';
import type { World } from '../src/world/World';
import { live } from './worlds';

const { steps: STEPS } = SEASON_LOOK;
const light = (p: number): number => (p & 255) + ((p >>> 8) & 255) + ((p >>> 16) & 255);
const opaque = (pixels: Uint32Array): number => pixels.reduce((n, p) => n + (p >>> 24 === 255 ? 1 : 0), 0);
const ALL_WATER = [
  ...Array.from({ length: WATER_LAST + 1 }, (_, k) => waterCode(k)), FOAM_CODE,
  ...[0, 1, 2, 3].map(riverCode), ...[0, 1, 2].map(poolCode),
];

let sim: Sim;
let world: World;
beforeAll(() => {
  sim = live('coast');
  ({ world } = sim);
});
afterAll(() => setLook(Math.floor(STEPS * 0.375)));

/** A look as the terrain would have it at a moment. */
function lookOf(tick: number): SeasonLook {
  const look = new SeasonLook();
  look.begin(tick, snowlineAt(tick));
  return look;
}

describe('color codes', () => {
  it('have an ink for every biome that fits into a byte', () => {
    expect(BIOME_INK).toHaveLength(BIOMES.length);
    for (const index of BIOME_INK) expect(index).toBeLessThan(255);
    expect(ink('petal:blossom')).toBeLessThan(255);
    expect(() => ink('nothing' as never)).toThrow();
  });

  it('are opaque in every look of the year', () => {
    for (let step = 0; step < STEPS; step++) expect(lookAt(step).every((p) => p >>> 24 === 255)).toBe(true);
    for (let k = 0; k < EDGE_SHADE * 3; k++) expect(FROST[k] >>> 24).toBe(255);
  });

  it('have the same colors at the same time of every year', () => {
    const a = lookOf(130);
    const now = PAINT.slice();
    const b = lookOf(130 + TICKS_PER_YEAR * 7);
    expect(PAINT).toEqual(now);
    expect(b.line).toBeCloseTo(a.line, 5);
    lookOf(400);
    expect(PAINT).not.toEqual(now);
  });

  it('darken in a shadow, more in its middle than at its edge', () => {
    for (let b = 1; b < BIOMES.length; b++) {
      const code = LIES.top | stepCode(BIOME_INK[b], 3);
      const edge = shadeCode(code, false);
      const deep = shadeCode(code, true);
      expect(light(PAINT[edge & CODE_MASK])).toBeLessThan(light(PAINT[code & CODE_MASK]));
      expect(light(PAINT[deep & CODE_MASK])).toBeLessThan(light(PAINT[edge & CODE_MASK]));
      expect(deep >>> 14).toBe(code >>> 14);
    }
  });

  it('can have a color of their own under snow, also in a shadow', () => {
    const code = frostCode(0xff204060, 0xffeeddcc);
    expect(frostCode(0xff204060, 0xffeeddcc)).toBe(code);
    expect(frostCode(0xff204060, 0xffeeddcd)).not.toBe(code);
    const dark = shadeCode(LIES.top | code, true);
    setLook(3);
    expect([PAINT[code], FROST[code]]).toEqual([0xff204060, 0xffeeddcc]);
    expect(light(PAINT[dark & CODE_MASK])).toBeLessThan(light(PAINT[code]));
    expect(light(FROST[dark & CODE_MASK])).toBeLessThan(light(FROST[code]));
  });

  it('never run out, and never change their number', () => {
    const first = colorCode(0xff123457);
    for (let k = 0; k < 20000; k++) {
      const code = colorCode((0xff000000 | (hash2(k, 3, 5) & 0xffffff)) >>> 0);
      expect(code).toBeLessThanOrEqual(CODE_MASK);
    }
    expect(colorCode(0xff123457)).toBe(first);
    expect(PAINT[first]).toBe(0xff123457);
  });
});

describe('snow on the ground', () => {
  const side = CHUNK * NP_MID;
  const paint = (codes: Uint16Array, line: number): Uint32Array => {
    const out = new Uint32Array(side * side);
    new Tint(NP_MID).paint(world, codes, out, 3, 3, line);
    return out;
  };
  const field = (code: number): Uint16Array => new Uint16Array(side * side).fill(code);

  it('lies nowhere above the snowline and everywhere far below it', () => {
    const grass = stepCode(ink('grassland'), 2);
    expect(paint(field(grass), -100).every((p) => p === PAINT[grass])).toBe(true);
    // Wheels and feet keep roads and fields half free; there are none here.
    expect(paint(field(grass), 100).every((p) => p === FROST[grass])).toBe(true);
    expect(light(FROST[grass])).toBeGreaterThan(light(PAINT[grass]));
  });

  it('never whitens water, but rivers and pools freeze', () => {
    for (const code of ALL_WATER) {
      const summer = paint(field(code), -100)[0];
      const winter = paint(field(code), 100)[0];
      expect(summer).toBe(PAINT[code & CODE_MASK]);
      if (code >>> 14 === LIES.ice >> 14) {
        expect(winter).toBe(FROST[code & CODE_MASK]);
        expect(winter).not.toBe(summer);
        expect(SNOW.pixels).not.toContain(winter);
      } else expect(winter).toBe(summer);
    }
  });
});

describe('looks of plants', () => {
  /** What stands above the ground, without shadow and fallen leaves. */
  const standing = ({ w, ay, pixels }: TreeImage): string => Array.from(pixels.subarray(0, w * (ay - 1)), (p) => (p >>> 24 === 255 ? '#' : '.')).join('');
  const art = (species: number, slot: number, v: number, look: number, k = 1): TreeImage => new TreeArt(species, slot, v, k, look).pose(POSE.rest);

  it('draw every plant in every look, always on the same foot', () => {
    for (let species = 1; species < TREES.length; species++) {
      for (let slot: number = STAGE.sapling; slot < TREE_SLOTS; slot++) {
        if (slot === RIPE && species !== TREE.berry) continue;
        for (let v = 0; v < TREE_VARIANTS; v++) {
          const summer = art(species, slot, v, CROWN.summer);
          for (let look = 0; look < CROWNS; look++) {
            const image = art(species, slot, v, look);
            expect(opaque(image.pixels)).toBeGreaterThan(4);
            expect([image.w, image.h, image.ax, image.ay]).toEqual([summer.w, summer.h, summer.ax, summer.ay]);
          }
        }
      }
    }
  });

  it('change a tree that sheds its leaves, but never the shape of its crown', () => {
    const shedding = TREES.map((_, species) => species).filter((species) => species > 0 && sheds(species));
    expect(shedding).toEqual([TREE.oak, TREE.birch]);
    for (const species of shedding) {
      for (let v = 0; v < TREE_VARIANTS; v++) {
        const all = Array.from({ length: CROWNS }, (_, look) => art(species, STAGE.mature, v, look));
        expect(new Set(all.map(({ pixels }) => pixels.join())).size).toBe(CROWNS);
        for (const look of [CROWN.spring, CROWN.turning, CROWN.autumn]) expect(standing(all[look])).toBe(standing(all[CROWN.summer]));
        // Through a bare crown one can see the sky.
        expect(opaque(all[CROWN.bare].pixels)).toBeLessThan(opaque(all[CROWN.summer].pixels) * 0.85);
      }
    }
  });

  it('take their colors from the same table as the middle tier', () => {
    const count = (image: TreeImage, colors: ArrayLike<number>): number => image.pixels.reduce((n, p) => n + (Array.from(colors).includes(p) ? 1 : 0), 0);
    for (let v = 0; v < TREE_VARIANTS; v++) {
      const [spring, autumn] = LEAF_TURNS.oakLeaf[v].map((hex) => buildRamp(hex).pixels);
      expect(count(art(TREE.oak, STAGE.mature, v, CROWN.spring), spring)).toBeGreaterThan(40);
      expect(count(art(TREE.oak, STAGE.mature, v, CROWN.autumn), autumn)).toBeGreaterThan(40);
      const mixed = art(TREE.oak, STAGE.mature, v, CROWN.turning);
      expect(count(mixed, autumn)).toBeGreaterThan(10);
      expect(count(mixed, ramp('oakLeaf').pixels)).toBeGreaterThan(10);
      // In the middle of its spring and of its autumn a crown of the coarser tier has these colors, too.
      const { open, green, red, bare } = leafTimes(v);
      const code = stepCode(ink(`oakLeaf:${v as 0 | 1 | 2 | 3}`), 2);
      for (const [from, to, colors] of [[open, green, spring], [red, bare, autumn]] as const) {
        expect(Array.from({ length: STEPS }, (_, k) => k).some((k) => (k / STEPS) * 4 > from && (k / STEPS) * 4 < to && lookAt(k)[code] === colors[2])).toBe(true);
      }
    }
  });

  it('are white under snow, the more the thicker it lies', () => {
    const white = (image: TreeImage): number => image.pixels.reduce((n, p) => n + (SNOW.pixels.includes(p) ? 1 : 0), 0);
    for (let species = 1; species < TREES.length; species++) {
      for (const stage of [STAGE.mature, STAGE.old, STAGE.snag, STAGE.log, STAGE.charred]) {
        const [clear, dusted, snowy] = [CROWN.summer, CROWN.dusted, CROWN.snowy].map((look) => white(art(species, stage, 0, look)));
        expect(dusted).toBeGreaterThan(clear);
        expect(snowy).toBeGreaterThanOrEqual(dusted);
      }
      if (sheds(species)) continue;
      // Leaves that stay show their dark undersides.
      const own = new Set(ramp(TREES[species].leaf).pixels.subarray(0, 2));
      expect(art(species, STAGE.mature, 0, CROWN.snowy).pixels.some((p) => own.has(p))).toBe(true);
    }
  });

  it('fall back to summer where a plant has no such look', () => {
    expect(crownFor(TREE.pine, STAGE.mature, CROWN.autumn)).toBe(CROWN.summer);
    expect(crownFor(TREE.oak, STAGE.log, CROWN.spring)).toBe(CROWN.summer);
    expect(crownFor(TREE.oak, STAGE.old, CROWN.autumn)).toBe(CROWN.autumn);
    expect(crownFor(TREE.pine, STAGE.log, CROWN.snowy)).toBe(CROWN.snowy);
  });
});

describe('Foliage', () => {
  const at = (tick: number): Foliage => {
    const foliage = new Foliage();
    foliage.begin(lookOf(tick));
    return foliage;
  };
  /** Looks of an oak on mild land, over many tiles. */
  const seen = (tick: number, temperature: number, species: number = TREE.oak): number[] => {
    const foliage = at(tick);
    const i = 40 * world.w + 40;
    const was = world.temperature[i];
    world.temperature[i] = temperature;
    const out: number[] = [];
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) out.push(foliage.tree(world, i, x, y, species, STAGE.mature));
    world.temperature[i] = was;
    return out;
  };
  const share = (looks: number[], look: number): number => looks.filter((s) => mainOf(s) === look).length / looks.length;
  const quarter = TICKS_PER_YEAR / 4;

  it('takes a wood through the year, tree by tree', () => {
    expect(share(seen(quarter * 0.75, 14), CROWN.spring)).toBeGreaterThan(0.7);
    expect(share(seen(quarter * 1.7, 14), CROWN.summer)).toBe(1);
    expect(share(seen(quarter * 2.65, 14), CROWN.autumn)).toBeGreaterThan(0.6);
    expect(share(seen(quarter * 3.4, 14), CROWN.bare)).toBe(1);
    expect(new Set(seen(quarter * 2.3, 14).map(mainOf)).size).toBeGreaterThan(2);
  });

  it('keeps leaves where it is always warm, and needles everywhere', () => {
    expect(share(seen(quarter * 3.4, 26), CROWN.summer)).toBe(1);
    expect(share(seen(quarter * 3.4, 14, TREE.pine), CROWN.summer)).toBe(1);
    const i = 40 * world.w + 40;
    expect(shedsAt(world, i, 1, 1, TREE.berry)).toBe(false);
  });

  it('lets snow lie where the ground is white, but not in a fire', () => {
    const cold = YEAR.snow.middle - YEAR.snow.reach - 20;
    for (const species of [TREE.oak, TREE.pine]) expect(share(seen(quarter * 3.6, cold, species), CROWN.snowy)).toBe(1);
    const i = 40 * world.w + 40;
    world.fire[i] = 1;
    expect(share(seen(quarter * 3.6, cold, TREE.pine), CROWN.summer)).toBe(1);
    world.fire[i] = 0;
  });

  it('never jumps: between two looks one always fades above the other', () => {
    const foliage = at(0);
    const i = 40 * world.w + 40;
    const was = world.temperature[i];
    const look = { year: 0, line: 0 };
    const jumps: number[][] = [];
    /** How much each look is seen, from the ground up. */
    const strengths = (seen: number): number[] => {
      const all = new Array<number>(CROWNS).fill(0);
      all[underOf(seen)] = 1;
      for (const [id, share] of [[middleOf(seen), middleShareOf(seen)], [overOf(seen), shareOf(seen)]]) {
        if (share === 0) continue;
        for (let k = 0; k < CROWNS; k++) all[k] *= 1 - share;
        all[id] += share;
      }
      return all;
    };
    // From where snow never falls to where it lies long before the leaves have fallen.
    for (let warmth = 0; warmth < 16; warmth += 0.5) {
      world.temperature[i] = warmth;
      let last: number[] | null = null;
      for (let k = 0; k <= 4000; k++) {
        const tick = (k / 4000) * TICKS_PER_YEAR;
        look.year = (tick / TICKS_PER_YEAR) % 1;
        look.line = snowlineAt(tick);
        foliage.begin(look as SeasonLook);
        const s = foliage.tree(world, i, 5, 9, TREE.oak, STAGE.mature);
        const now = strengths(s);
        // A step of one 4000th of a year moves it by little.
        if (last) for (let id = 0; id < CROWNS; id++) if (Math.abs(now[id] - last[id]) > 0.12) jumps.push([warmth, k, id]);
        last = now;
      }
    }
    expect(jumps).toEqual([]);
    world.temperature[i] = was;
  });

  it('follows a season without a jump, also over the turn of the year', () => {
    const foliage = at(TICKS_PER_YEAR - 4);
    const next = lookOf(TICKS_PER_YEAR + 4);
    for (let k = 0; k < 300; k++) foliage.update(next, 16, true);
    const there = at(4);
    for (let x = 0; x < 200; x++) expect(foliage.tree(world, x + 5000, x, 3, TREE.oak, STAGE.old)).toBe(there.tree(world, x + 5000, x, 3, TREE.oak, STAGE.old));
  });
});

describe('Grove', () => {
  /** Counts what is baked; there is no canvas here. */
  const fake = (): { atlas: SpriteAtlas; count: () => number } => {
    let n = 0;
    return { atlas: { add: () => n++, pack: () => undefined } as unknown as SpriteAtlas, count: () => n };
  };

  it('has summer at once and bakes the rest bit by bit', () => {
    const { atlas, count } = fake();
    const grove = new Grove(atlas);
    grove.summer();
    const early = count();
    const oak = grove.tree(TREE.oak, STAGE.mature, 1, POSE.rest);
    expect(oak).toBeGreaterThanOrEqual(0);
    // Without time in this frame, summer stands in.
    expect(grove.tree(TREE.oak, STAGE.mature, 1, POSE.rest, CROWN.snowy)).toBe(oak);
    let frames = 1;
    while (!grove.warm()) frames++;
    expect(frames).toBeGreaterThan(20);
    expect(count()).toBeGreaterThan(early * 2);
    const ids = new Set(Array.from({ length: CROWNS }, (_, look) => grove.tree(TREE.oak, STAGE.mature, 1, POSE.rest, look)));
    expect(ids.size).toBe(CROWNS);
    expect(grove.tree(TREE.pine, STAGE.mature, 0, POSE.rest, CROWN.autumn)).toBe(grove.tree(TREE.pine, STAGE.mature, 0, POSE.rest));
  });

  it('bakes at once what is on screen', () => {
    const grove = new Grove(fake().atlas);
    grove.summer();
    grove.warm();
    expect(grove.tree(TREE.birch, STAGE.old, 2, POSE.east, CROWN.autumn)).not.toBe(grove.tree(TREE.birch, STAGE.old, 2, POSE.east));
  });
});

describe('falling leaves', () => {
  it('drift down and stay where they land', () => {
    const particles = new Particles(new Rng(7));
    const calm = { x: 1, y: 0, strength: 0 };
    for (const type of [TYPE.litter, TYPE.blossom]) {
      particles.clear();
      particles.spawn(type, 5, 5, 1.2, 0, 0, 0, 0);
      const step = (): void => particles.update(1 / 60, calm);
      step();
      let frames = 1;
      while (particles.z[0] > 0 && frames < 600) {
        step();
        frames++;
      }
      // Slower than a stone, but down before it has faded.
      expect(frames).toBeGreaterThan(60);
      expect(particles.count).toBe(1);
      const x = particles.x[0];
      for (let k = 0; k < 10; k++) step();
      expect(particles.x[0]).toBe(x);
    }
  });
});

describe('snow on roofs', () => {
  it('covers more the thicker it is, only what faces the sky, and every trace of a dusting', () => {
    for (const type of [BUILDING.house, BUILDING.hall, BUILDING.tower]) {
      for (let race = 0; race < 4; race++) {
        const image = drawBuilding(type, race, 1, 0, ramp('linen'));
        const dust = snowOver(image, BLANKET.dust).pixels;
        const thick = snowOver(image, BLANKET.thick).pixels;
        expect(opaque(dust)).toBeGreaterThan(0);
        expect(opaque(thick)).toBeGreaterThan(opaque(dust));
        for (let i = 0; i < dust.length; i++) {
          if (image.tops[i] === 0) expect(thick[i]).toBe(0);
          if (dust[i] !== 0) expect(thick[i]).not.toBe(0);
        }
      }
    }
  });

  it('comes to one house after the other', () => {
    const foliage = new Foliage();
    const b = { x: 40, y: 40, w: 2, h: 2, id: 0 };
    const i = 41 * world.w + 41;
    const was = world.temperature[i];
    world.temperature[i] = 5;
    foliage.begin({ year: 0.8, line: 5 + YEAR.snow.soft * 0.35 } as SeasonLook);
    const seen = new Set<number>();
    for (let id = 1; id < 60; id++) seen.add(mainOf(foliage.roof(world, { ...b, id } as never)));
    expect(seen).toEqual(new Set([BLANKET.none, BLANKET.dust]));
    world.temperature[i] = was;
    expect(variantAt(3, 4)).toBeLessThan(TREE_VARIANTS);
  });
});
