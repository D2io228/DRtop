import { NAVY, SAILING } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Landing } from '../war/Voyage';
import { shoreBy, type Lane } from './Lanes';
import { floats } from './SeaChart';

/** Tiles between two looks on the way from the open water to the sand. */
const STEP = 0.25;

/** Places along a beach where so many boats can run up side by side; the best one first. There is always one for each. */
export function landingsAt(s: Sim, { beach }: Lane, boats: number): Landing[] {
  const { world } = s;
  const { ways } = s.boats;
  const { wide, apart } = NAVY.beach;
  const land = world.landmass[world.at(beach.x, beach.y)];
  const [cx, cy] = [ways.xOf(beach.cell), ways.yOf(beach.cell)];
  const spots: Array<{ spot: Landing; away: number }> = [];
  for (let dy = -wide; dy <= wide; dy += SAILING.cell) {
    for (let dx = -wide; dx <= wide; dx += SAILING.cell) {
      const cell = ways.cellAt(cx + dx, cy + dy);
      const away = Math.hypot(dx, dy);
      if (away > wide || ways.roomAt(cell) !== 1 || ways.bodyOf(cell) !== beach.body) continue;
      const tile = shoreBy(world, ways.xOf(cell), ways.yOf(cell), land);
      if (tile >= 0) spots.push({ spot: runUp(s, ways.xOf(cell), ways.yOf(cell), (tile % world.w) + 0.5, ((tile / world.w) | 0) + 0.5), away });
    }
  }
  spots.sort((a, b) => a.away - b.away);
  const chosen: Landing[] = [];
  // First with room between them, then wherever there is a place.
  for (const gap of [apart, apart / 2, 0]) {
    for (const { spot } of spots) {
      if (chosen.length >= boats) return chosen;
      if (!chosen.includes(spot) && chosen.every((o) => Math.hypot(o.x - spot.x, o.y - spot.y) >= gap)) chosen.push(spot);
    }
  }
  while (chosen.length < boats) chosen.push(chosen[0] ?? { x: cx, y: cy, dryX: beach.x, dryY: beach.y });
  return chosen;
}

/** As close to the dry ground as the water carries a boat. */
function runUp({ world }: Sim, x: number, y: number, dryX: number, dryY: number): Landing {
  const far = Math.hypot(dryX - x, dryY - y);
  let at = 0;
  for (let d = STEP; d < far; d += STEP) {
    if (!floats(world, world.at(x + ((dryX - x) * d) / far, y + ((dryY - y) * d) / far))) break;
    at = d;
  }
  // The hull needs a hand of water under it.
  const share = far === 0 ? 0 : Math.max(0, at - 0.4) / far;
  return { x: x + (dryX - x) * share, y: y + (dryY - y) * share, dryX, dryY };
}
