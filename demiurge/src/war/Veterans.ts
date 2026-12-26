import { RENOWN } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { honor, honorBody } from '../folk/Deeds';
import { warm } from '../folk/Ties';
import { STATE } from '../sim/Creatures';
import type { Army } from './Army';

/** Everybody who marches with an army and still stands. */
function line(s: Sim, army: Army): number[] {
  const { pool } = s.animals;
  const list: number[] = [];
  for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id && pool.alive[i] === 1 && pool.state[i] !== STATE.dead) list.push(i);
  return list;
}

/** A battle is over for an army. Its general gets the honor or the blame, and those who stood side by side remember each other. */
export function release(s: Sim, army: Army, won: boolean, place: string): void {
  const { pool } = s.animals;
  const general = pool.resolve(army.general);
  if (general >= 0 && pool.state[general] !== STATE.dead) honorBody(s, general, won ? 'battle' : 'defeat', place);
  const band = line(s, army);
  for (const [n, i] of band.entries()) {
    const p = s.folk.of(s, i);
    honor(s, p, 'fought');
    for (let k = 1; k <= RENOWN.line && n + k < band.length; k++) warm(s, p, s.folk.of(s, band[n + k]), RENOWN.comrades[won ? 0 : 1], 'army');
  }
}
