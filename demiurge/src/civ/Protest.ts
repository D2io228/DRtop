import { JOB, STEP, UNREST } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { face, stay } from '../sim/Travel';
import type { City } from './City';
import { WAY, walkTo } from './Walk';

/** Off to the plaza, tools in hand, to tell the crown what one thinks of it. */
export function protest(s: Sim, i: number, city: City): void {
  const { pool } = s.animals;
  const [from, to] = UNREST.crowd.ring;
  const angle = hash01(i, city.id, 4127) * Math.PI * 2;
  const far = from + hash01(i, city.id, 4129) * (to - from);
  pool.state[i] = STATE.wander;
  pool.step[i] = STEP.none;
  if (walkTo(s, i, city.x + Math.cos(angle) * far, city.y + Math.sin(angle) * far * 0.8, 0.9, 1.25) === WAY.going) return;
  stay(s, i);
  face(s, i, city.x);
  pool.state[i] = STATE.work;
  pool.task[i] = pool.job[i] === JOB.none ? JOB.farmer : pool.job[i];
  pool.step[i] = STEP.labor;
  if (s.rng.float() < 0.2) s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1);
}
