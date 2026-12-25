import { isPerson } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { hostile, minds } from '../civ/Foes';
import { NONE, STATE } from '../sim/Creatures';
import { DEAD } from '../sim/SpatialHash';

/**
 * The enemy whom slot `i` goes for: the one already chosen, or the nearest, not everybody the same one.
 * Looks from another place than their own if one is given: from a tower.
 */
export function seek(s: Sim, i: number, far: number, px = s.animals.pool.x[i], py = s.animals.pool.y[i]): number {
  const { pool, hash } = s.animals;
  const old = pool.state[i] === STATE.fight ? pool.resolve(pool.target[i]) : NONE;
  let best = NONE;
  let least = far;
  if (old >= 0 && pool.state[old] < STATE.indoors && hostile(s, i, old)) {
    const d = Math.hypot(pool.x[old] - px, pool.y[old] - py);
    if (d < far) [best, least] = [old, d * 0.7];
  }
  const cx0 = hash.low(px, far);
  const cx1 = hash.highX(px, far);
  const cy1 = hash.highY(py, far);
  for (let cy = hash.low(py, far); cy <= cy1; cy++) {
    const row = cy * hash.cols;
    const end = hash.start[row + cx1 + 1];
    for (let k = hash.start[row + cx0]; k < end; k++) {
      const kind = hash.kind[k];
      if (kind >= DEAD || !isPerson(kind)) continue;
      const dx = hash.x[k] - px;
      const dy = hash.y[k] - py;
      if (dx * dx + dy * dy > far * far) continue;
      const j = hash.items[k];
      const d = Math.sqrt(dx * dx + dy * dy) * (0.8 + 0.4 * hash01(i, j, 7));
      if (d >= least || !hostile(s, i, j) || !minds(s, i, j)) continue;
      least = d;
      best = j;
    }
  }
  return best;
}
