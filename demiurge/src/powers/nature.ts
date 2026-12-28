import { CLOUD, NATURE_POWERS as P, TREE } from '../engine/config';
import { isPlot, plantable } from '../sim/Planting';
import { BOULDER } from './boulder';
import { ANY_BRUSH, anyTile, area, eachTile, kick } from './common';
import type { PowerDef } from './types';

const rainRadius = (size: number): number => CLOUD.base + size * CLOUD.perSize;

export const NATURE: readonly PowerDef[] = [
  {
    id: 'plantForest', category: 'nature', icon: 'plantForest', nameKey: 'power.plantForest', descKey: 'power.plantForest.desc',
    input: 'paint', brush: ANY_BRUSH, cursor: 'paint', sound: 'leaves',
    canApply: (ctx) => anyTile(ctx, (i) => plantable(ctx.s.world, i) !== TREE.none),
    preview(ctx) {
      const { world } = ctx.s;
      area(ctx, 'oakLeaf', (i) => plantable(world, i) !== TREE.none);
      ctx.out.ghost = { kind: 'saplings' };
    },
    apply(ctx, sample) {
      const { s, stroke, brush } = ctx;
      let sound = false;
      eachTile(ctx, (i) => {
        // A single tile always gets its tree.
        if (!stroke.fresh(i) || (brush.size > 1 && !isPlot(s.world, i))) return;
        if (plantable(s.world, i) === TREE.none) return;
        s.planting.plant(s, i);
        s.effects.burst('leaves', (i % s.world.w) + 0.5, ((i / s.world.w) | 0) + 0.5, 0.6, 0.4);
        sound = true;
      });
      if (sound && stroke.pace(sample.dt, 0.09)) s.effects.sound('spawn', sample.x, sample.y, 0.5, 0.8);
    },
  },
  {
    id: 'bloom', category: 'nature', icon: 'bloom', nameKey: 'power.bloom', descKey: 'power.bloom.desc',
    input: 'paint', brush: ANY_BRUSH, cursor: 'paint', steady: true, sound: 'leaves',
    canApply: (ctx) => anyTile(ctx, (i) => !ctx.s.world.isDeep(i)),
    preview: (ctx) => area(ctx, 'blossom', (i) => !ctx.s.world.isDeep(i)),
    apply(ctx, sample) {
      const { s, stroke } = ctx;
      const { world } = s;
      eachTile(ctx, (i, weight) => {
        if (world.isDeep(i)) return;
        const power = sample.dt * (0.4 + 0.6 * weight);
        world.fertility[i] = Math.min(1, world.fertility[i] + P.bloomFertility * power);
        world.grass[i] = Math.max(world.grass[i], Math.min(world.grassLimit(i), world.grass[i] + P.bloomGrass * power));
        // New life covers old wounds.
        world.ash[i] = Math.max(0, world.ash[i] - 300 * power);
        world.scorch[i] = Math.max(0, world.scorch[i] - 300 * power);
        world.touch(i);
      });
      kick(ctx, sample, 'sparkle', 0.8);
      if (stroke.pace(sample.dt, 0.35)) s.effects.sound('chime', sample.x, sample.y, 0.6, s.rng.pick([1, 1.125, 1.25, 1.5]));
    },
  },
  {
    id: 'rainCloud', category: 'nature', icon: 'rainCloud', nameKey: 'power.rainCloud', descKey: 'power.rainCloud.desc',
    input: 'hold', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint', steady: true,
    preview({ out, brush }) {
      out.shape = 'target';
      out.radius = rainRadius(brush.size);
      out.tint = 'shallow';
    },
    apply({ s, brush }, { x, y }) {
      s.rain.hold(x, y, rainRadius(brush.size));
    },
    end: ({ s }) => s.rain.release(),
  },
  BOULDER,
];
