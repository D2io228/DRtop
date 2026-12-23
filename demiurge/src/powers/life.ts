import { isPerson, SPAWN, SPECIES, STAGE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { passable } from '../sim/Ground';
import { FLAG } from '../sim/Creatures';
import { DEFS, MATURITY, SOCIAL, SWIMS, VOICE } from '../sim/Kinds';
import { ANY_BRUSH, anyTile, area, eachTile } from './common';
import type { PowerCategory, PowerCtx, PowerDef, StrokeSample } from './types';

/** Tiles covered for the first time by one sample that suit the species. */
const free: number[] = [];

const suits = (s: Sim, species: number) => (i: number): boolean =>
  passable(s.world, i, SWIMS[species] === 1) && s.world.treeStage[i] !== STAGE.old;

/** Creatures appear at an even rate along the stroke; those of one stroke belong together. */
function populate(ctx: PowerCtx, sample: StrokeSample, species: number): void {
  const { s, stroke } = ctx;
  const { animals, rng, effects, world } = s;
  const fits = suits(s, species);
  free.length = 0;
  eachTile(ctx, (i) => {
    if (stroke.isFresh(i) && fits(i) && stroke.fresh(i)) free.push(i);
  });
  stroke.owed += free.length * SPAWN.perTile[species];
  if (sample.first) stroke.owed = Math.max(1, stroke.owed);
  while (stroke.owed >= 1 && free.length > 0) {
    if (animals.pool.living >= SPAWN.cap) {
      if (!stroke.refused) ctx.say(t('label.full'), sample.x, sample.y, 'danger');
      stroke.refused = true;
      stroke.owed = 0;
      return;
    }
    stroke.owed--;
    const k = rng.int(0, free.length - 1);
    const tile = free[k];
    free[k] = free[free.length - 1];
    free.length--;
    if (stroke.groupLeft <= 0 && SOCIAL[species] > 0) {
      stroke.group = animals.groups.create();
      stroke.groupLeft = rng.int(DEFS[species].group[0], DEFS[species].group[1]);
    }
    const x = (tile % world.w) + rng.range(0.25, 0.75);
    const y = ((tile / world.w) | 0) + rng.range(0.25, 0.75);
    const i = animals.spawn(s, species, x, y, stroke.group);
    if (i < 0) continue;
    stroke.groupLeft--;
    stroke.made++;
    animals.pool.age[i] = rng.range(MATURITY[species], MATURITY[species] + animals.pool.life[i] * 0.25);
    if (isPerson(species)) couple(s, species, i);
    effects.born(i, x, y);
    effects.burst(SWIMS[species] === 1 ? 'splash' : 'dust', x, y, 0.8);
    effects.burst('sparkle', x, y, 0.8, 0.5);
    if (!stroke.pace(sample.dt + 0.02, 0.12)) continue;
    effects.sound('spawn', x, y, 0.7, rng.range(0.9, 1.15));
    if (rng.chance(0.4) || stroke.made === 1) effects.sound(VOICE[species], x, y, 0.8, rng.range(0.92, 1.1));
  }
}

/** Two people set down one after the other are a woman and a man: a people can begin with them. */
function couple({ animals: { pool }, ecology }: Sim, kind: number, i: number): void {
  const odd = (ecology.settled[kind] = (ecology.settled[kind] + 1) & 1);
  pool.flags[i] = odd === 1 ? pool.flags[i] | FLAG.female : pool.flags[i] & ~FLAG.female;
}

/** The power that puts creatures of one kind into the world. */
export function creaturePower(species: number, category: PowerCategory): PowerDef {
  const { key, ramp } = DEFS[species];
  return {
    id: key,
    category,
    icon: key,
    nameKey: isPerson(species) ? `species.${key}.many` : `species.${key}`,
    descKey: `power.${key}.desc`,
    input: 'paint',
    brush: ANY_BRUSH,
    cursor: 'paint',
    canApply: (ctx) => anyTile(ctx, suits(ctx.s, species)),
    preview(ctx) {
      area(ctx, SWIMS[species] === 1 ? 'shallow' : ramp, suits(ctx.s, species));
      ctx.out.ghost = { kind: 'creature', species };
    },
    apply: (ctx, sample) => populate(ctx, sample, species),
    end({ stroke, brush, say }) {
      if (stroke.made === 0) return;
      const name = t(`species.${key}${stroke.made === 1 ? '' : '.many'}`);
      say(t('label.spawned', { n: stroke.made, species: name }), brush.x, brush.y - brush.size / 2);
    },
  };
}

export const LIFE: readonly PowerDef[] = SPECIES.map((_, species) => creaturePower(species, 'life'));
