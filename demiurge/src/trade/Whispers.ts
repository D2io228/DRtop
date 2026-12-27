import { TRADE_BRINGS } from '../engine/config';
import type { City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { weighSermon } from '../faith/Persuasion';
import { because } from '../realm/Because';
import { sumOf } from '../realm/Opinions';
import { STATE } from '../sim/Creatures';

/** One believer speaks of what they believe, between two bargains. Returns whether the other one believes it from now on. */
function persuades(s: Sim, i: number, j: number, home: City): boolean {
  const { pool } = s.animals;
  if (i === j || pool.alive[j] === 0 || pool.state[j] === STATE.dead) return false;
  const [speaker, p] = [s.folk.of(s, i), s.folk.of(s, j)];
  const faith = s.faiths.get(speaker.faith);
  if (!faith || p.faith === faith.id || s.faiths.isProphet(p)) return false;
  const reasons = weighSermon(s, faith, i, j, home);
  if (s.rng.float() * 100 >= sumOf(reasons) * TRADE_BRINGS.whisper) return false;
  s.faiths.convert(s, p, faith, 'trader', speaker.id, '', because(reasons));
  s.faiths.version++;
  s.effects.burst('insight', pool.x[j], pool.y[j], 0.5, 1.2);
  return true;
}

/** Whoever comes with goods also brings the prayers of home, and takes those of the hosts back. Returns the people won over. */
export function whisper(s: Sim, i: number, c: City, o: City): number {
  let won = 0;
  const { members } = o;
  if (members.length === 0) return 0;
  for (let n = 0; n < TRADE_BRINGS.listeners; n++) if (persuades(s, i, members[s.rng.int(0, members.length - 1)], o)) won++;
  if (persuades(s, members[s.rng.int(0, members.length - 1)], i, c)) won++;
  return won;
}
