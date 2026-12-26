import { BOAT_DEFS, CREATURE_LOOK, STAGE } from '../engine/config';
import { STATE } from '../sim/Creatures';
import { clearTree } from '../sim/Trees';
import { ANY_BRUSH, area, eachTile } from './common';
import { creatureAt } from './Hand';
import type { PowerDef } from './types';

/** Clouds of one sample; more would only hide each other. */
const PUFFS = 8;

export const TOOLS: readonly PowerDef[] = [
  {
    id: 'inspect', category: 'tools', icon: 'inspect', nameKey: 'power.inspect', descKey: 'power.inspect.desc',
    input: 'click', cursor: 'inspect',
    canApply: ({ s }, x, y) => s.world.at(x, y) >= 0,
    preview({ s, x, y, zoom, out }) {
      const boat = s.boats.at(x, y, 0);
      if (boat >= 0) {
        const { fleet } = s.boats;
        out.shape = 'pick';
        out.tint = 'foam';
        out.x = fleet.x[boat];
        out.y = fleet.y[boat] - 0.6;
        out.radius = BOAT_DEFS[fleet.kind[boat]].long + 0.3;
        return;
      }
      const slot = creatureAt(s, x, y, zoom);
      // From far above there is no outline to see: brackets around the animal instead.
      if (slot >= 0 && zoom >= CREATURE_LOOK.haloZoom) {
        out.halo = slot;
        return;
      }
      out.shape = 'pick';
      out.tint = 'foam';
      out.radius = 1;
      out.x = slot >= 0 ? s.animals.pool.x[slot] : Math.floor(x) + 0.5;
      out.y = slot >= 0 ? s.animals.pool.y[slot] - 0.4 : Math.floor(y) + 0.5;
    },
    apply: ({ inspect }, { x, y }) => inspect(x, y),
  },
  {
    id: 'hand', category: 'tools', icon: 'hand', nameKey: 'power.hand', descKey: 'power.hand.desc',
    input: 'grab', cursor: 'open', steady: true,
    preview({ s, x, y, zoom, hand, out }) {
      const held = hand.held(s);
      out.halo = held >= 0 ? -1 : creatureAt(s, x, y, zoom);
      out.held = held;
    },
    apply({ s, zoom, hand }, { x, y, dt, first }) {
      if (first) {
        const i = creatureAt(s, x, y, zoom);
        if (i >= 0 && s.animals.pool.state[i] !== STATE.dead) hand.grab(s, i, x, y);
      } else hand.move(s, x, y, dt);
    },
    end: ({ s, hand }) => hand.release(s),
  },
  {
    id: 'eraser', category: 'tools', icon: 'eraser', nameKey: 'power.eraser', descKey: 'power.eraser.desc',
    input: 'paint', brush: ANY_BRUSH, cursor: 'paint',
    preview: (ctx) => area(ctx, 'danger'),
    apply(ctx, sample) {
      const { s, brush, stroke } = ctx;
      const { world, effects, animals } = s;
      const { pool } = animals;
      const half = brush.size / 2 + 0.25;
      let puffs = PUFFS;
      for (let i = 0; i < pool.count; i++) {
        if (pool.alive[i] === 0) continue;
        const dx = Math.abs(pool.x[i] - brush.x);
        const dy = Math.abs(pool.y[i] - 0.2 - brush.y);
        if (dx > half || dy > half || (brush.shape === 'circle' && dx * dx + dy * dy > half * half)) continue;
        if (puffs-- > 0) effects.burst('poof', pool.x[i], pool.y[i], 1, 0.4);
        if (pool.state[i] === STATE.dead) pool.release(i);
        else animals.kill(s, i, 'erased');
      }
      const inside = (x: number, y: number): boolean => Math.abs(x - brush.x) < half + 1 && Math.abs(y - brush.y) < half + 1;
      puffs -= s.dragons.erase(s, inside) + s.battles.clear(s, inside) + s.boats.erase(s, inside);
      eachTile(ctx, (i) => {
        if (world.building[i] !== 0) s.buildings.erase(s, world.building[i]);
        if (world.treeStage[i] === STAGE.none) return;
        clearTree(world, i);
        if (puffs-- > 0) effects.burst('poof', (i % world.w) + 0.5, ((i / world.w) | 0) + 0.5, 1, 0.8);
      });
      if (puffs < PUFFS && stroke.pace(sample.dt, 0.08)) effects.sound('poof', sample.x, sample.y, 0.8);
    },
  },
];
