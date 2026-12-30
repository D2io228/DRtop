import { AURA, AURAS, FIRST_RACE, LESSON, RACES } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { giftFor, learn } from '../civ/Knowledge';
import { creaturePower } from './life';
import type { PowerDef } from './types';

/** The four peoples, and what a god can do for them and to them. */
export const PEOPLES: readonly PowerDef[] = [
  ...RACES.map((_, k) => creaturePower(FIRST_RACE + k, 'peoples')),
  ...AURAS.map((_, kind) => auraPower(kind)),
  {
    id: 'gift', category: 'peoples', icon: 'gift', nameKey: 'power.gift', descKey: 'power.gift.desc',
    input: 'click', cursor: 'paint',
    canApply: ({ s }, x, y) => pupilAt(s, x, y) !== null,
    preview({ s, x, y, out }) {
      const seat = pupilAt(s, x, y);
      out.shape = 'pick';
      out.tint = 'ember';
      if (!seat) return;
      out.x = seat.x;
      out.y = seat.y;
    },
    apply({ s, say }, { x, y }) {
      const seat = pupilAt(s, x, y);
      const realm = seat && s.kingdoms.get(seat.realm);
      if (!realm) return;
      const n = giftFor(realm);
      // The light first: what follows from it may be a new age.
      s.effects.beam(seat.x, seat.y, -1);
      s.effects.burst('insight', seat.x, seat.y, 2.5, 1);
      s.effects.sound('gift', seat.x, seat.y);
      learn(s, realm, LESSON.gift, n);
      s.science.reveal(s, realm);
      say(t('label.gift', { name: realm.name, n }), seat.x, seat.y + 2.4, 'gold');
    },
  },
];

/** The city on whose land a place lies, if its kingdom still has something to learn. */
function pupilAt(s: Sim, x: number, y: number): City | null {
  const tile = s.world.at(x, y);
  const city = tile < 0 ? null : s.cities.get(s.world.owner[tile]);
  const realm = city && s.kingdoms.get(city.realm);
  return realm && giftFor(realm) > 0 ? city : null;
}

/** A power that lays a circle on the land. */
function auraPower(kind: number): PowerDef {
  const { key, ramp } = AURAS[kind];
  const radius = (size: number): number => AURA.base + AURA.perSize * size;
  return {
    id: key, category: 'peoples', icon: key, nameKey: `power.${key}`, descKey: `power.${key}.desc`,
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    canApply: ({ s }, x, y) => s.world.at(x, y) >= 0,
    preview({ brush, out }) {
      out.shape = 'target';
      out.radius = radius(brush.size);
      out.tint = ramp;
    },
    apply({ s, brush, say }, { x, y }) {
      const lifted = s.auras.cast(s, kind, x, y, radius(brush.size));
      if (key === 'curse') s.effects.darken(260, x, y);
      else s.effects.beam(x, y, kind);
      s.effects.burst(key === 'curse' ? 'gloom' : key === 'bless' ? 'insight' : 'petals', x, y, 3, 0.6);
      s.effects.sound(key, x, y);
      say(t(`label.${key}`), x, y - 1.2, ramp);
      if (lifted > 0 && key !== 'fertility') say(t(key === 'bless' ? 'label.lifted.curse' : 'label.lifted.bless'), x, y - 2.6);
    },
  };
}
