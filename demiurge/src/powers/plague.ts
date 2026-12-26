import { DEAD_WALK, isPerson, REVELATION, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { infect } from '../plague/Contagion';
import { buriedAt, raise } from '../plague/Risen';
import { STATE } from '../sim/Creatures';
import { walkable } from '../sim/Ground';
import type { Brush } from './Brush';
import type { PowerDef } from './types';

/** Whoever would breathe it in: the healthy one closest to a place. Returns the slot, or -1. */
export function patientAt(s: Sim, x: number, y: number): number {
  const { hash, pool } = s.animals;
  const { reach } = REVELATION;
  let best = -1;
  let near: number = reach;
  const right = hash.highX(x, reach);
  const bottom = hash.highY(y, reach);
  for (let row = hash.low(y, reach); row <= bottom; row++) {
    for (let k = hash.start[row * hash.cols + hash.low(x, reach)]; k < hash.start[row * hash.cols + right + 1]; k++) {
      const { [k]: i } = hash.items;
      const far = Math.hypot(pool.x[i] - x, pool.y[i] - y);
      if (!isPerson(pool.species[i]) || far >= near || pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.ill[i] !== 0) continue;
      near = far;
      best = i;
    }
  }
  return best;
}

const spread = ({ size }: Brush): number => DEAD_WALK.power.radius + size * DEAD_WALK.power.perSize;

/** Opens graves in a circle. Returns how many of the dead have come out. */
export function openGraves(s: Sim, x: number, y: number, radius: number, wanted: number): number {
  const { world, rng } = s;
  const spots: Array<[number, number]> = [];
  for (let n = 0; n < wanted * 4 && spots.length < wanted; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const far = Math.sqrt(rng.float()) * radius;
    const [px, py] = [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
    if (dry(s, world.at(px, py))) spots.push([px, py]);
  }
  if (spots.length === 0) return 0;
  const home = s.cities.list.reduce<{ city: Sim['cities']['list'][number] | null; far: number }>((best, city) => {
    const far = Math.hypot(city.x - x, city.y - y);
    return far < best.far ? { city, far } : best;
  }, { city: null, far: 60 }).city;
  // Graves opened one after the other belong together.
  const last = s.plagues.all.at(-1);
  const same = last && last.kind === 1 && last.over < 0 && s.tick - last.since < TICKS_PER_YEAR / 4 && Math.hypot(last.x - x, last.y - y) < 60;
  const plague = same ? last : s.plagues.begin(s, 'undeath', x, y, home, 'grave', -1);
  const race = buriedAt(s, x, y);
  let n = 0;
  for (const [px, py] of spots) if (raise(s, plague, -1, px, py, race) >= 0) n++;
  return n;
}

const dry = (s: Sim, i: number): boolean => walkable(s.world, i) && s.world.solid[i] === 0;

/** What a god does who is tired of the living. */
export const PLAGUES_OF_GOD: readonly PowerDef[] = [
  {
    id: 'plague', category: 'disasters', icon: 'plague', nameKey: 'power.plague', descKey: 'power.plague.desc',
    input: 'click', cursor: 'paint',
    canApply: ({ s }, x, y) => patientAt(s, x, y) >= 0,
    preview({ s, x, y, out }) {
      const i = patientAt(s, x, y);
      out.shape = 'pick';
      out.tint = 'swampLeaf';
      if (i < 0) return;
      out.x = s.animals.pool.x[i];
      out.y = s.animals.pool.y[i] - 0.4;
    },
    apply({ s, say }, { x, y }) {
      const i = patientAt(s, x, y);
      if (i < 0) return;
      const { pool } = s.animals;
      const c = s.cities.get(pool.city[i]);
      // Breathed on several people one after the other: it is the same sickness.
      const last = s.plagues.all.at(-1);
      const same = last && last.kind === 0 && last.why === 'god' && last.over < 0 && s.tick - last.since < TICKS_PER_YEAR / 4 && infect(s, i, last, 0);
      const plague = same ? last : s.plagues.begin(s, 'fever', pool.x[i], pool.y[i], c, 'god', i);
      s.effects.burst('miasma', pool.x[i], pool.y[i], 3, 0.8);
      s.effects.sound('plague', pool.x[i], pool.y[i]);
      say(t('label.plague', { name: s.folk.of(s, i).name, plague: plague.name }), pool.x[i], pool.y[i] - 1.6, 'swampLeaf');
    },
  },
  {
    id: 'undead', category: 'disasters', icon: 'undead', nameKey: 'power.undead', descKey: 'power.undead.desc',
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    canApply: ({ s }, x, y) => dry(s, s.world.at(x, y)),
    preview({ brush, out }) {
      out.shape = 'target';
      out.radius = spread(brush);
      out.tint = 'skinDead';
    },
    apply({ s, brush, say }, { x, y }) {
      const { least, each } = DEAD_WALK.power;
      const n = openGraves(s, x, y, spread(brush), Math.round(least + each * brush.size));
      if (n === 0) return;
      s.effects.shake(0.3, x, y);
      s.effects.sound('groan', x, y, 1, 0.8);
      say(t('label.undead', { n }), x, y - 1.6, 'skinSick');
    },
  },
];
