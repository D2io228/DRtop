import { DRAGON, FATES, FIRST_RACE, WAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { Kingdom } from '../civ/Kingdoms';
import { personName } from '../civ/Naming';
import { lairNear } from '../dragon/Lair';
import { nameOf } from '../inspect/crown';
import { fightersOf } from '../realm/Causes';
import { patronOf, summon } from '../realm/Heroes';
import type { PowerCtx, PowerDef, PreviewCtx } from './types';

const { madness } = FATES;
const reach = (size: number): number => madness.base + madness.perSize * size;

/** The kingdom on whose land a place lies, once it counts as one. */
function realmAt(s: Sim, x: number, y: number): Kingdom | null {
  const tile = s.world.at(x, y);
  const k = tile < 0 ? null : s.kingdoms.get(s.cities.get(s.world.owner[tile])?.realm ?? 0);
  return k?.proclaimed ? k : null;
}

/** The first of the two kingdoms that Force War needs, if one has been chosen. */
const attacker = ({ s, pick }: PowerCtx): Kingdom | null => s.kingdoms.get(pick);

/** Could `k` march against `o`, if only somebody made it? */
const canFight = (s: Sim, k: Kingdom, o: Kingdom): boolean => s.wars.between(k.id, o.id) === null && (s.envoys.way(s, k, o) < Infinity || s.lanes.between(s, k, o) !== null);

/** Marks all cities of the kingdom under the cursor. */
function mark({ s, x, y, out }: PreviewCtx): void {
  out.shape = 'realm';
  out.realm = realmAt(s, x, y)?.id ?? 0;
}

/** Says something over the capital of a kingdom. */
function proclaim({ s, say }: PowerCtx, k: Kingdom, text: string, color: Parameters<PowerCtx['say']>[3]): void {
  const seat = s.cities.get(k.capital);
  if (seat) say(text, seat.x, seat.y - 2.4, color);
}

/** Powers over thrones, armies and whole kingdoms. */
export const KINGDOMS: readonly PowerDef[] = [
  {
    id: 'madness', category: 'kingdoms', icon: 'madness', nameKey: 'power.madness', descKey: 'power.madness.desc',
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    canApply: ({ s, brush }, x, y) => s.fates.reaches(s, x, y, reach(brush.size)),
    preview({ brush, out }) {
      out.shape = 'target';
      out.radius = reach(brush.size);
      out.tint = 'gems';
    },
    apply({ s, brush, say }, { x, y }) {
      const { people, thrones } = s.fates.madden(s, x, y, reach(brush.size));
      s.effects.darken(220, x, y);
      s.effects.burst('gloom', x, y, 2, 0.6);
      s.effects.sound('madness', x, y);
      say(people === 1 ? t('label.madness.one') : t('label.madness', { n: people }), x, y - 1.2, 'gems');
      for (const k of thrones) if (k.ruler) say(t('label.madness.ruler', { ruler: nameOf(s, k, k.ruler) }), x, y - 3, 'danger');
    },
  },
  {
    id: 'discord', category: 'kingdoms', icon: 'discord', nameKey: 'power.discord', descKey: 'power.discord.desc',
    input: 'click', cursor: 'paint',
    canApply: ({ s }, x, y) => realmAt(s, x, y) !== null,
    preview(ctx) {
      mark(ctx);
      ctx.out.tint = 'gems';
    },
    apply(ctx, { x, y }) {
      const k = realmAt(ctx.s, x, y);
      if (!k) return;
      ctx.s.fates.sow(ctx.s, k);
      ctx.s.effects.darken(260, x, y);
      ctx.s.effects.sound('discord', x, y);
      proclaim(ctx, k, t('label.discord', { name: k.name }), 'gems');
    },
  },
  {
    id: 'forcePeace', category: 'kingdoms', icon: 'peace', nameKey: 'power.peace', descKey: 'power.peace.desc',
    input: 'click', cursor: 'paint',
    canApply({ s }, x, y) {
      const k = realmAt(s, x, y);
      return k !== null && s.wars.of(k.id).length > 0;
    },
    preview(ctx) {
      mark(ctx);
      ctx.out.tint = 'wool';
    },
    apply(ctx, { x, y }) {
      const { s } = ctx;
      const k = realmAt(s, x, y);
      const seat = k && s.cities.get(k.capital);
      if (!k || !seat) return;
      const armies = s.armies.list.filter(({ kingdom }) => s.diplomacy.relation(k.id, kingdom) !== 0 || kingdom === k.id);
      if (s.wars.still(s, k) === 0) return;
      for (const army of armies) s.effects.burst('petals', army.x, army.y, 3, 0.8);
      s.effects.beam(seat.x, seat.y, -1);
      s.effects.sound('calm', x, y);
      proclaim(ctx, k, t('label.peace'), 'wool');
    },
  },
  {
    id: 'forceWar', category: 'kingdoms', icon: 'war', nameKey: 'power.war', descKey: 'power.war.desc',
    input: 'click', cursor: 'paint',
    canApply(ctx, x, y) {
      const { s } = ctx;
      const k = realmAt(s, x, y);
      const first = attacker(ctx);
      if (!k) return false;
      return first === null ? fightersOf(k) >= WAR.fighters : first === k || canFight(s, first, k);
    },
    preview(ctx) {
      mark(ctx);
      ctx.out.tint = 'danger';
      ctx.out.from = attacker(ctx)?.id ?? 0;
    },
    apply(ctx, { x, y }) {
      const { s } = ctx;
      const k = realmAt(s, x, y);
      const first = attacker(ctx);
      if (!k) return;
      if (first === null) {
        ctx.pick = k.id;
        s.effects.sound('horn', x, y, 0.8);
        return proclaim(ctx, k, t('label.war.pick', { name: k.name }), 'ember');
      }
      ctx.pick = 0;
      // A second click on the same kingdom takes it back.
      if (first === k) {
        s.effects.sound('blip', x, y, 0.6);
        return proclaim(ctx, k, t('label.war.never'), 'foam');
      }
      s.fates.incite(s, first, k);
      const seat = s.cities.get(k.capital);
      if (seat) s.effects.burst('embers', seat.x, seat.y, 2, 1);
      s.effects.flash(0.35, x, y);
    },
  },
  {
    id: 'inspire', category: 'kingdoms', icon: 'inspire', nameKey: 'power.inspire', descKey: 'power.inspire.desc',
    input: 'click', cursor: 'paint',
    canApply: ({ s }, x, y) => realmAt(s, x, y) !== null,
    preview(ctx) {
      mark(ctx);
      ctx.out.tint = 'gold';
    },
    apply(ctx, { x, y }) {
      const { s } = ctx;
      const k = realmAt(s, x, y);
      if (!k) return;
      s.fates.inspire(s, k);
      for (const c of k.cities) s.effects.beam(c.x, c.y, -1);
      s.effects.sound('inspire', x, y);
      proclaim(ctx, k, t('label.inspire', { name: k.name }), 'gold');
    },
  },
  {
    id: 'hero', category: 'kingdoms', icon: 'hero', nameKey: 'power.hero', descKey: 'power.hero.desc',
    input: 'click', cursor: 'paint',
    canApply: ({ s }, x, y) => patronOf(s, x, y) !== null,
    preview({ s, x, y, out }) {
      const home = patronOf(s, x, y);
      out.shape = 'pick';
      out.tint = 'gold';
      if (home) out.ghost = { kind: 'creature', species: FIRST_RACE + home.race };
    },
    apply({ s, say }, { x, y }) {
      const home = patronOf(s, x, y);
      const i = home ? summon(s, home, x, y) : -1;
      if (i < 0) return;
      const { pool } = s.animals;
      s.effects.beam(pool.x[i], pool.y[i], -1);
      s.effects.burst('insight', pool.x[i], pool.y[i], 3, 1);
      s.effects.shake(0.2, x, y);
      s.effects.born(i, pool.x[i], pool.y[i]);
      s.effects.sound('heroic', x, y);
      say(t('label.hero', { name: personName(s, i) }), pool.x[i], pool.y[i] - 2, 'gold');
    },
  },
  {
    id: 'dragon', category: 'kingdoms', icon: 'dragon', nameKey: 'power.dragon', descKey: 'power.dragon.desc',
    input: 'click', cursor: 'paint',
    canApply: ({ s }, x, y) => s.world.at(x, y) >= 0 && !s.dragons.full && lairNear(s, x, y) !== null,
    preview({ s, x, y, out }) {
      const lair = s.dragons.full ? null : lairNear(s, x, y);
      out.shape = 'target';
      out.radius = DRAGON.lair.radius;
      out.tint = 'ember';
      if (lair) [out.toX, out.toY] = [lair.x, lair.y];
    },
    apply({ s, say }, { x, y }) {
      const lair = lairNear(s, x, y);
      if (!lair) return;
      const { name } = s.dragons.call(s, x, y, lair);
      s.effects.darken(420, x, y);
      say(t('label.dragon', { name }), x, y - 2, 'danger');
    },
  },
];
