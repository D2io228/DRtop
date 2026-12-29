import { SHIP_DEFS, CURRENTS, SAILING, secondsToTicks, TICKS_PER_SECOND, MIST } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { AFLOAT, type Fleet } from './Fleet';
import { openWater, type Harbor } from './Harbors';
import { floats } from './SeaChart';
import { helpOf, paceOf } from './Swell';

const DT = 1 / TICKS_PER_SECOND;
const STUCK = secondsToTicks(SAILING.stuck);
const TURN = Math.PI * 2;
/** Ticks between two looks at the neighbors. */
const LOOKS = 4;
/** Nearer than this to a mark a helmsman holds his course, whatever the waves do. */
const OPEN = 5;
/** What has come of a tick of sailing. */
export const WAY_ON = { sailing: 0, there: 1, lost: 2 } as const;

/** The shorter way from one direction to another, -π..π. */
export function turnBetween(from: number, to: number): number {
  const d = (to - from) % TURN;
  return d > Math.PI ? d - TURN : d < -Math.PI ? d + TURN : d;
}

/**
 * Plans the way of a boat to its goal: marks to steer by, around every cape. `harbor` = the one it
 * lies in, or is bound for. Returns false while the way is still being worked out; ask again.
 */
export function plan(s: Sim, b: number, harbor: Harbor | null): boolean {
  const { fleet, ways } = s.boats;
  const { goalX, goalY, way, marks, mark, x, y } = fleet;
  const from = b * SAILING.marks * 2;
  let n = 0;
  const add = (mx: number, my: number): void => {
    way[from + n * 2] = mx;
    way[from + n * 2 + 1] = my;
    n++;
  };
  let [sx, sy] = [x[b], y[b]];
  let [ex, ey] = [goalX[b], goalY[b]];
  let start = ways.cellAt(sx, sy);
  let end = ways.cellAt(ex, ey);
  mark[b] = marks[b] = 0;
  fleet.chart[b] = ways.version;
  fleet.moved[b] = s.tick;
  fleet.near[b] = Infinity;
  // Between the berths and the gate there are no cells, only what the eye can see.
  // The pier itself lies on no map of the sea: whoever comes along the shore goes around its end.
  const pier = harbor !== null && Math.hypot(ex - harbor.x, ey - harbor.y) < 12 && !openWater(s.world, sx, sy, ex, ey);
  const inside = harbor !== null && Math.hypot(sx - harbor.x, sy - harbor.y) < 12 && (pier || ways.roomAt(start) === 0 || !ways.clear(sx, sy, harbor.x, harbor.y) || start === harbor.gate);
  if (harbor && inside && openWater(s.world, sx, sy, harbor.x, harbor.y)) {
    if (Math.hypot(sx - harbor.x, sy - harbor.y) > 1) add(harbor.x, harbor.y);
    [sx, sy] = [harbor.x, harbor.y];
    start = harbor.gate;
  } else if (ways.roomAt(start) === 0) {
    start = ways.nearest(sx, sy, 10);
    if (start < 0) return lost(fleet, b);
    [sx, sy] = [ways.xOf(start), ways.yOf(start)];
    add(sx, sy);
  }
  const homeward = harbor !== null && Math.hypot(ex - harbor.x, ey - harbor.y) < 12 && openWater(s.world, harbor.x, harbor.y, ex, ey) && ways.roomAt(end) < 2;
  if (harbor && homeward) {
    [ex, ey] = [harbor.x, harbor.y];
    end = harbor.gate;
  } else if (ways.roomAt(end) === 0) {
    end = ways.nearest(ex, ey, 10, 1, ways.bodyOf(start));
    if (end < 0) return lost(fleet, b);
    [ex, ey] = [ways.xOf(end), ways.yOf(end)];
  }
  if (ways.bodyOf(start) !== ways.bodyOf(end)) return lost(fleet, b);
  if (start !== end && !ways.clear(sx, sy, ex, ey)) {
    const most = SAILING.marks - n - 2;
    // The way out of a harbor is the way into it, backwards.
    const back = harbor !== null && start === harbor.gate;
    const course = ways.toward(back ? start : end);
    if (!course) {
      fleet.waits[b] = 1;
      return false;
    }
    const got = back ? ways.trace(course, ex, ey, way, from + n * 2, most, true) : ways.trace(course, sx, sy, way, from + n * 2, most);
    if (got === 0) return lost(fleet, b);
    n += got;
  } else if (homeward) add(ex, ey);
  add(goalX[b], goalY[b]);
  marks[b] = n;
  fleet.waits[b] = 0;
  return true;
}

/** There is no way: the one in command finds out when it does not move. */
function lost(fleet: Fleet, b: number): boolean {
  fleet.waits[b] = 0;
  fleet.tries[b] = SAILING.tries;
  return true;
}

/** One tick of sailing along the marks. */
export function sail(s: Sim, b: number): number {
  const { fleet } = s.boats;
  const { x, y, dir, speed, way, marks, mark, waits, moved, near, model } = fleet;
  if (waits[b] !== 0 || marks[b] === 0) {
    speed[b] *= 0.94;
    return fleet.tries[b] >= SAILING.tries ? WAY_ON.lost : WAY_ON.sailing;
  }
  const def = SHIP_DEFS[model[b]];
  const at = (b * SAILING.marks + mark[b]) * 2;
  const last = mark[b] === marks[b] - 1;
  const dx = way[at] - x[b];
  const dy = way[at + 1] - y[b];
  const far = Math.hypot(dx, dy);
  if (far < (last ? SAILING.there : SAILING.close)) {
    if (last) return WAY_ON.there;
    mark[b]++;
    near[b] = Infinity;
    return WAY_ON.sailing;
  }
  // Coming nearer is progress; circling is not.
  if (far < near[b] - 0.3) {
    near[b] = far;
    moved[b] = s.tick;
  } else if (s.tick - moved[b] > STUCK) return WAY_ON.lost;
  const want = Math.atan2(dy, dx) + (far > OPEN ? fleet.helm[b] : 0);
  const turn = turnBetween(dir[b], want);
  const most = def.turn * DT * (far < 2 ? 2.2 : 1);
  dir[b] = turnBetween(0, dir[b] + Math.max(-most, Math.min(most, turn)));
  const off = Math.cos(turn);
  let wanted = def.speed * paceOf(fleet, b) * (off > 0 ? 0.3 + 0.7 * off : 0.16);
  if (s.planet.mist.any) wanted *= 1 - (1 - MIST.boats) * s.planet.mist.at(x[b], y[b]);
  if (last && far < SAILING.brake) wanted *= 0.3 + 0.7 * (far / SAILING.brake);
  // A tight turn close to a mark is rowed.
  if (off < 0.5 && far < 1.6) wanted *= 0.4;
  wanted = Math.max(wanted * 0.35, wanted + helpOf(fleet, b) * 0.6);
  wanted *= s.ice.drag(s.world, s.world.at(x[b], y[b]));
  speed[b] += Math.max(-def.pull * 2 * DT, Math.min(def.pull * DT, wanted - speed[b]));
  const step = speed[b] * DT;
  const held = s.planet.whirlpools.at(x[b], y[b]) ? DT * CURRENTS.carries : 0;
  move(s, b, Math.cos(dir[b]) * step + fleet.streamX[b] * held, Math.sin(dir[b]) * step + fleet.streamY[b] * held, dx / far, dy / far, step);
  // At their own quay they know their way past each other.
  if (((s.tick + b) & (LOOKS - 1)) === 0 && !(last && far < SAILING.brake)) keepApart(s, b);
  return WAY_ON.sailing;
}

/** Forward if there is water, otherwise toward the mark, otherwise not at all. */
function move(s: Sim, b: number, mx: number, my: number, tx: number, ty: number, step: number): void {
  const { fleet } = s.boats;
  const { x, y, speed } = fleet;
  const { world } = s;
  if (floats(world, world.at(x[b] + mx, y[b] + my))) {
    x[b] += mx;
    y[b] += my;
    return;
  }
  const slow = Math.max(step * 0.6, 0.5 * DT);
  // Straight there, or at least along the rocks.
  if (floats(world, world.at(x[b] + tx * slow, y[b] + ty * slow))) {
    x[b] += tx * slow;
    y[b] += ty * slow;
  } else if (floats(world, world.at(x[b] + tx * slow, y[b])) && Math.abs(tx) > 0.05) x[b] += tx * slow;
  else if (floats(world, world.at(x[b], y[b] + ty * slow))) y[b] += ty * slow;
  speed[b] *= 0.8;
}

/** Boats give way to each other, and to those at anchor. */
function keepApart(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const { x, y, alive, state, count, model } = fleet;
  const mine = SHIP_DEFS[model[b]].long;
  let px = 0;
  let py = 0;
  for (let k = 0; k < count; k++) {
    if (k === b || alive[k] === 0 || state[k] === AFLOAT.slip) continue;
    const dx = x[b] - x[k];
    const dy = y[b] - y[k];
    if (dx > 6 || dx < -6 || dy > 6 || dy < -6) continue;
    const need = (mine + SHIP_DEFS[model[k]].long) / 2 + SAILING.apart;
    const d = Math.hypot(dx, dy);
    if (d >= need) continue;
    // In the narrow harbor they pass close by those who lie still.
    const force = (1 - d / need) * (state[k] === AFLOAT.sail ? 1 : 0.35);
    // Two in the same place part to different sides.
    px += (d > 0.05 ? dx / d : b < k ? 1 : -1) * force;
    py += (d > 0.05 ? dy / d : 0.3) * force;
  }
  if (px === 0 && py === 0) return;
  const push = SAILING.push * DT * LOOKS;
  const nx = x[b] + px * push;
  const ny = y[b] + py * push;
  if (!floats(s.world, s.world.at(nx, ny))) return;
  x[b] = nx;
  y[b] = ny;
}

/** Lies at a quay or at anchor: eases into its place and points the right way. */
export function rest(fleet: Fleet, b: number, x: number, y: number, dir: number): void {
  fleet.speed[b] *= 0.8;
  if (fleet.speed[b] < 0.01) fleet.speed[b] = 0;
  fleet.x[b] += (x - fleet.x[b]) * 0.12;
  fleet.y[b] += (y - fleet.y[b]) * 0.12;
  const turn = turnBetween(fleet.dir[b], dir);
  fleet.dir[b] += Math.max(-0.09, Math.min(0.09, turn * 0.12));
}
