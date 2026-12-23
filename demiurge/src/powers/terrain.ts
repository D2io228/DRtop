import { BIOME, BRUSH, LAND_POWERS as P, SEA, STAGE, TREE, WATER } from '../engine/config';
import { Noise } from '../engine/Noise';
import { hash01, Rng } from '../engine/Rng';
import { EARTH } from '../sim/Landslide';
import { nearWater } from '../sim/Terraform';
import { clearTree, isTreeAlive, setTree } from '../sim/Trees';
import { climateFertility } from '../world/Biomes';
import { ANY_BRUSH, anyTile, area, ease, eachTile, kick, STRONG_BRUSH } from './common';
import type { PowerCtx, PowerDef, StrokeSample } from './types';

/** Shapes of painted hills and mountains; the same place always gets the same peaks. */
const RELIEF = new Noise(new Rng(0x0de21));
const blurred = new Float32Array(BRUSH.max * BRUSH.max);

const define = (id: PowerDef['icon'] & string, rest: Omit<PowerDef, 'id' | 'category' | 'icon' | 'nameKey' | 'descKey' | 'input' | 'cursor'>): PowerDef => ({
  id,
  category: 'terrain',
  icon: id,
  nameKey: `power.${id}` as PowerDef['nameKey'],
  descKey: `power.${id}.desc` as PowerDef['descKey'],
  input: 'paint',
  cursor: 'paint',
  ...rest,
});

/** Lowers or lifts the bed to `target` and fills it with water. */
function submerge(ctx: PowerCtx, target: (i: number, weight: number) => number, onlyDeeper: boolean): void {
  const { land, world } = ctx.s;
  eachTile(ctx, (i, weight) => {
    const bed = target(i, weight);
    const wet = world.isDeep(i);
    if (wet && (onlyDeeper ? world.height[i] <= bed : Math.abs(world.height[i] - bed) < 0.004)) return;
    land.shape(i, onlyDeeper ? Math.min(world.height[i], bed) : bed, EARTH.natural);
    land.pour(i);
    land.paint(i, 0);
  });
}

/** Makes land where there is water, `lift` above its surface. */
function emerge(ctx: PowerCtx, lift: number): void {
  const { land, world } = ctx.s;
  eachTile(ctx, (i, weight) => {
    if (!world.isDeep(i) && world.height[i] >= SEA) return;
    const surface = world.isDeep(i) ? Math.max(SEA, world.level[i]) : SEA;
    land.shape(i, surface + lift * (0.5 + 0.7 * weight), EARTH.natural);
  });
  land.refresh(ctx.s);
}

/** Raises the ground toward a landscape. */
function grow(ctx: PowerCtx, { dt }: StrokeSample, rate: number, earth: number, target: (x: number, y: number) => number): void {
  const { land, world } = ctx.s;
  eachTile(ctx, (i, weight) => {
    const here = world.height[i];
    const goal = SEA + (1 - SEA) * target(i % world.w, (i / world.w) | 0);
    if (goal <= here) return;
    land.shape(i, here + (goal - here) * ease(rate * weight, dt), earth);
    land.paint(i, 0);
  });
}

function lift(ctx: PowerCtx, { dt }: StrokeSample, direction: 1 | -1): void {
  const { land, world } = ctx.s;
  const step = direction * P.raise * ctx.brush.strength * dt;
  eachTile(ctx, (i, weight) => {
    land.shape(i, world.height[i] + step * weight);
    land.paint(i, 0);
  });
}

const dryLand = (ctx: PowerCtx) => (i: number): boolean => !ctx.s.world.isDeep(i);

export const TERRAIN: readonly PowerDef[] = [
  define('deepOcean', {
    brush: ANY_BRUSH,
    sound: 'water',
    preview: (ctx) => area(ctx, 'ocean'),
    apply(ctx, sample) {
      submerge(ctx, (_, weight) => SEA - P.deep.rim - (P.deep.depth - P.deep.rim) * weight, true);
      kick(ctx, sample, 'splash');
    },
  }),
  define('shallowWater', {
    brush: ANY_BRUSH,
    sound: 'water',
    preview: (ctx) => area(ctx, 'shallow'),
    apply(ctx, sample) {
      const { w } = ctx.s.world;
      const { rim, depth, noise } = P.shallow;
      submerge(ctx, (i, weight) => SEA - rim - (depth - rim) * weight - noise * hash01(i % w, (i / w) | 0, 811), false);
      kick(ctx, sample, 'splash', 0.7);
    },
  }),
  define('sand', {
    brush: ANY_BRUSH,
    sound: 'sand',
    preview: (ctx) => area(ctx, 'beach'),
    apply(ctx, sample) {
      const { land, world } = ctx.s;
      emerge(ctx, P.beach);
      eachTile(ctx, (i) => {
        const wet = nearWater(world, i, 3);
        land.paint(i, wet ? BIOME.beach : BIOME.desert);
        world.grass[i] = 0;
        world.ash[i] = world.scorch[i] = 0;
        const tree = world.treeSpecies[i];
        if (tree !== TREE.palm && tree !== TREE.cactus) clearTree(world, i);
      });
      kick(ctx, sample, 'sand');
    },
  }),
  define('grass', {
    brush: ANY_BRUSH,
    sound: 'leaves',
    preview: (ctx) => area(ctx, 'grassland'),
    apply(ctx, sample) {
      const { land, world } = ctx.s;
      emerge(ctx, P.ground);
      eachTile(ctx, (i) => {
        land.paint(i, BIOME.grassland);
        world.fertility[i] = Math.max(world.fertility[i], P.grassFertility);
        world.grass[i] = 255;
        world.ash[i] = world.scorch[i] = 0;
        world.touch(i);
      });
      kick(ctx, sample, 'sparkle', 0.5);
    },
  }),
  define('soil', {
    brush: ANY_BRUSH,
    sound: 'earth',
    preview: (ctx) => area(ctx, 'soil'),
    apply(ctx, sample) {
      const { land, world } = ctx.s;
      emerge(ctx, P.ground);
      eachTile(ctx, (i) => {
        if (!ctx.stroke.fresh(i)) return;
        clearTree(world, i);
        land.paint(i, BIOME.soil);
        world.fertility[i] = Math.min(1, Math.max(world.fertility[i], climateFertility(world, i)) + P.soilFertility);
        world.grass[i] = 0;
        world.ash[i] = world.scorch[i] = 0;
        world.touch(i);
      });
      kick(ctx, sample, 'clods');
    },
  }),
  define('hills', {
    brush: ANY_BRUSH,
    sound: 'earth',
    steady: true,
    preview: (ctx) => area(ctx, 'hills'),
    apply(ctx, sample) {
      const { rate, base, relief, frequency: f } = P.hills;
      grow(ctx, sample, rate, EARTH.hills, (x, y) => base + relief * RELIEF.fbm(x * f, y * f, 3));
      kick(ctx, sample, 'dust', 0.8);
    },
  }),
  define('mountain', {
    brush: ANY_BRUSH,
    sound: 'rock',
    steady: true,
    preview: (ctx) => area(ctx, 'rock'),
    apply(ctx, sample) {
      const { rate, base, relief, frequency: f } = P.mountain;
      grow(ctx, sample, rate, EARTH.rock, (x, y) => base + relief * (RELIEF.ridged(x * f, y * f, 4) - 0.3));
      kick(ctx, sample, 'debris', 0.4);
    },
  }),
  define('snow', {
    brush: ANY_BRUSH,
    sound: 'snow',
    canApply: (ctx) => anyTile(ctx, dryLand(ctx)),
    preview: (ctx) => area(ctx, 'snow', dryLand(ctx)),
    apply(ctx, sample) {
      const { land, world } = ctx.s;
      eachTile(ctx, (i) => {
        if (world.isDeep(i)) return;
        land.paint(i, BIOME.snow);
        world.grass[i] = Math.min(world.grass[i], 10);
        world.ash[i] = world.scorch[i] = 0;
        if (isTreeAlive(world, i)) setTree(world, i, TREE.snowyPine, world.treeStage[i], world.treeAge[i]);
        else if (world.treeStage[i] !== STAGE.none) clearTree(world, i);
      });
      kick(ctx, sample, 'snow');
    },
  }),
  define('river', {
    canApply({ s: { world } }, x, y) {
      const i = world.at(x, y);
      return i >= 0 && world.water[i] === WATER.none && world.height[i] >= SEA;
    },
    preview({ out }) {
      out.shape = 'pick';
      out.tint = 'shallow';
    },
    apply(ctx, { x, y }) {
      const { s, stroke } = ctx;
      if (Math.hypot(x - stroke.springX, y - stroke.springY) < P.springGap) return;
      const i = s.world.at(x, y);
      if (i < 0 || s.world.water[i] !== WATER.none || s.world.height[i] < SEA) return;
      stroke.springX = x;
      stroke.springY = y;
      clearTree(s.world, i);
      s.land.spring(i);
      s.effects.burst('splash', x, y);
      s.effects.sound('splash', x, y, 0.8, 1.3);
    },
  }),
  define('raise', {
    brush: STRONG_BRUSH,
    sound: 'earth',
    steady: true,
    preview: (ctx) => area(ctx, 'gold'),
    apply(ctx, sample) {
      lift(ctx, sample, 1);
      kick(ctx, sample, 'dust', 0.6);
    },
  }),
  define('lower', {
    brush: STRONG_BRUSH,
    sound: 'earth',
    steady: true,
    preview: (ctx) => area(ctx, 'soil'),
    apply(ctx, sample) {
      lift(ctx, sample, -1);
      kick(ctx, sample, 'clods', 0.6);
    },
  }),
  define('flatten', {
    brush: STRONG_BRUSH,
    sound: 'earth',
    steady: true,
    preview: (ctx) => area(ctx, 'info'),
    apply(ctx, sample) {
      const { s, stroke, brush } = ctx;
      const { land, world } = s;
      eachTile(ctx, (i, weight) => {
        const here = world.height[i];
        const next = here + (stroke.height - here) * ease(P.flatten * brush.strength * (0.3 + weight), sample.dt);
        if (Math.abs(stroke.height - here) > 0.0005) land.shape(i, next);
      });
      kick(ctx, sample, 'dust', 0.5);
    },
  }),
  define('smooth', {
    brush: STRONG_BRUSH,
    sound: 'earth',
    steady: true,
    preview: (ctx) => area(ctx, 'info'),
    apply(ctx, sample) {
      smooth(ctx, sample.dt);
      kick(ctx, sample, 'dust', 0.4);
    },
  }),
];

/** Gaussian blur of the heights inside the brush; read first, written afterwards. */
function smooth(ctx: PowerCtx, dt: number): void {
  const { land, world } = ctx.s;
  const { height, w, h } = world;
  const { tiles, weight, count, strength } = ctx.brush;
  for (let k = 0; k < count; k++) {
    const x = tiles[k] % w;
    const y = (tiles[k] / w) | 0;
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = Math.min(w - 1, Math.max(0, x + dx));
        const ny = Math.min(h - 1, Math.max(0, y + dy));
        sum += height[ny * w + nx] * (2 - Math.abs(dx)) * (2 - Math.abs(dy));
      }
    }
    blurred[k] = sum / 16;
  }
  for (let k = 0; k < count; k++) {
    const i = tiles[k];
    const step = (blurred[k] - height[i]) * ease(P.smooth * 4 * strength * weight[k], dt);
    if (Math.abs(step) > 1e-5) land.shape(i, height[i] + step);
  }
}
