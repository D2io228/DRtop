import { AFLOAT, type Fleet } from './Fleet';
import { BOAT, BOAT_DEFS, BUILDING, FIRST_RACE, LORE, NAVY, SAILING, secondsToTicks, TICKS_PER_YEAR } from '../engine/config';
import { radiusOf, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { meet } from '../civ/Knowledge';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { paceAt, passable } from '../sim/Ground';
import { STAND } from '../world/Building';
import type { World } from '../world/World';

/** A place where an army can go ashore and form up. */
export interface Beach {
  /** Dry ground. */
  readonly x: number;
  readonly y: number;
  /** The cell of open water before it, and the sea that is. */
  readonly cell: number;
  readonly body: number;
  /** Tiles on foot from here to the city. */
  readonly walk: number;
}

/** The way of a fleet: from a dock to the beach of a city on another land. */
export interface Lane {
  readonly dock: number;
  /** The cities at both ends, by number. */
  readonly port: number;
  readonly goal: number;
  readonly beach: Beach;
  /** Tiles to sail. */
  readonly far: number;
}

interface Shore {
  /** Tick from which somebody has to look again. */
  readonly until: number;
  /** The best beach on each sea. */
  readonly beaches: readonly Beach[];
}

/** What the captains of one dock know. */
interface Chart {
  readonly until: number;
  /** Numbers of cities given when it was drawn: with every new city there is more to know. */
  readonly size: number;
  readonly lanes: Map<number, Lane>;
}

const LASTS = secondsToTicks(NAVY.lanes.lasts);
const AGES = TICKS_PER_YEAR * 2;
/** Looks at one dock before its turn is over, whatever is still being worked out. */
const PATIENCE = 30;

/** Is there water between two cities, and no way around it? */
export const overseas = ({ world }: Sim, a: { readonly x: number; readonly y: number }, b: { readonly x: number; readonly y: number }): boolean => {
  const [from, to] = [world.landmass[world.at(a.x, a.y)], world.landmass[world.at(b.x, b.y)]];
  return from > 0 && to > 0 && from !== to;
};

/** How long a lane counts when wars are weighed and targets are chosen: a tile at sea is less than one on foot. */
export const lengthOfLane = ({ far, beach }: Lane): number => far * NAVY.tile + beach.walk;

/**
 * What the captains of the world know: from which dock which foreign city can be reached, how far that
 * is, and where one could land there. Only this system looks for ways, a little per run; everybody
 * else, the windows of the player included, reads what has been found.
 */
export class Lanes implements System {
  readonly id = 'lanes';
  readonly every = NAVY.lanes.every;
  /** By dock, then by city. */
  private readonly known = new Map<number, Chart>();
  private readonly shores = new Map<number, Shore>();
  /** Docks whose turn it is, the last one first. */
  private readonly queue: number[] = [];
  private version = -1;
  private next = 0;
  private looks = 0;

  init(): void {
    this.known.clear();
    this.shores.clear();
    this.queue.length = 0;
    this.version = -1;
    this.next = this.looks = 0;
  }

  /** The shortest way from a dock of this kingdom to a city; null = nobody can sail there. */
  best(s: Sim, k: Kingdom, goal: number): Lane | null {
    if (this.known.size === 0) return null;
    let best: Lane | null = null;
    for (const c of k.cities) {
      if (!seaworthy(c)) continue;
      for (const dock of c.buildings) {
        const lane = dock.type === BUILDING.dock && dock.stand === STAND.whole ? this.known.get(dock.id)?.lanes.get(goal) : undefined;
        if (lane && s.world.buildings[lane.dock] === dock && (!best || lengthOfLane(lane) < lengthOfLane(best))) best = lane;
      }
    }
    return best;
  }

  /** The shortest way from one kingdom over the sea into another. */
  between(s: Sim, k: Kingdom, o: Kingdom): Lane | null {
    if (this.known.size === 0) return null;
    let best: Lane | null = null;
    for (const c of o.cities) {
      const lane = this.best(s, k, c.id);
      if (lane && (!best || lengthOfLane(lane) < lengthOfLane(best))) best = lane;
    }
    return best;
  }

  tick(s: Sim): void {
    const { ways, harbors, fleet } = s.boats;
    if (this.version !== ways.version) {
      this.version = ways.version;
      this.shores.clear();
      this.known.clear();
      this.queue.length = 0;
      this.next = s.tick;
    }
    if (this.queue.length === 0) {
      // Without a single boat on the water nobody knows what lies beyond it.
      if (s.tick < this.next || !putToSea(fleet)) return;
      this.next = s.tick + LASTS;
      this.call(s);
      this.gossip(s);
    }
    const id = this.queue.at(-1);
    if (id === undefined) return;
    const harbor = harbors.of(s, id);
    const port = harbor ? s.cities.get(s.world.buildings[id]?.city ?? 0) : null;
    if (!harbor || !port) {
      this.known.delete(id);
      this.turn();
      return;
    }
    const course = ways.toward(harbor.gate);
    if (!course || !this.survey(s, port)) {
      if (++this.looks > PATIENCE) this.turn();
      return;
    }
    const lanes = new Map<number, Lane>();
    const body = ways.bodyOf(harbor.gate);
    for (const goal of s.cities.list) {
      const beach = this.shores.get(goal.id)?.beaches.find((one) => one.body === body);
      if (!beach || !overseas(s, port, goal)) continue;
      const far = ways.length(course, ways.xOf(beach.cell), ways.yOf(beach.cell));
      if (far > NAVY.lanes.reach) continue;
      lanes.set(goal.id, { dock: id, port: port.id, goal: goal.id, beach, far });
    }
    this.known.set(id, { until: s.tick + AGES, size: s.cities.size, lanes });
    this.turn();
  }

  private turn(): void {
    this.queue.pop();
    this.looks = 0;
  }

  /** Docks that are new, or have not heard of a new city yet. */
  private call(s: Sim): void {
    for (const c of s.cities.list) {
      for (const b of c.buildings) {
        const chart = this.known.get(b.id);
        if (b.type === BUILDING.dock && b.stand === STAND.whole && (!chart || s.tick >= chart.until || chart.size !== s.cities.size)) this.queue.push(b.id);
      }
    }
  }

  /** Crews tell of smoke on a foreign shore: kingdoms on both sides of a sea do not stay strangers. */
  private gossip(s: Sim): void {
    for (const { lanes } of this.known.values()) {
      for (const { port, goal, far } of lanes.values()) {
        if (far > NAVY.lanes.hearsay || s.boats.countOf(port) === 0) continue;
        const [k, o] = [s.kingdoms.get(s.cities.get(port)?.realm ?? 0), s.kingdoms.get(s.cities.get(goal)?.realm ?? 0)];
        if (k?.proclaimed && o?.proclaimed) meet(k, o);
      }
    }
  }

  /** Are the shores of all cities across the water from here known? Looks at one more per run. */
  private survey(s: Sim, port: City): boolean {
    for (const c of s.cities.list) {
      const shore = this.shores.get(c.id);
      if ((shore && s.tick < shore.until) || !overseas(s, port, c)) continue;
      this.shores.set(c.id, { until: s.tick + AGES, beaches: beachesOf(s, c) });
      return false;
    }
    return true;
  }
}

/** Does this city know how to build the ships an army needs, and is it free to do so? */
export const seaworthy = (c: City): boolean => c.ages[LORE.seafaring] >= BOAT_DEFS[BOAT.transport].era && c.held === 0;

/** The best landing place for each sea that comes near a city: level, open, near, but not right under its walls. */
export function beachesOf(s: Sim, c: City): Beach[] {
  const { world } = s;
  const { ways } = s.boats;
  const { reach, least, likes, costs, walk: most, free } = NAVY.beach;
  const land = world.landmass[world.at(c.x, c.y)];
  const rim = radiusOf(c);
  const found = new Map<number, { beach: Beach; cost: number }>();
  for (let dy = -reach; dy <= reach; dy += SAILING.cell) {
    for (let dx = -reach; dx <= reach; dx += SAILING.cell) {
      const cell = ways.cellAt(c.x + dx, c.y + dy);
      const body = ways.bodyOf(cell);
      if (ways.roomAt(cell) !== 1 || ways.sizeOf(body) < SAILING.least) continue;
      const tile = shoreBy(world, ways.xOf(cell), ways.yOf(cell), land);
      if (tile < 0) continue;
      const [x, y] = [(tile % world.w) + 0.5, ((tile / world.w) | 0) + 0.5];
      const away = Math.hypot(x - c.x, y - c.y);
      if (away > reach || away < rim + least) continue;
      const open = opennessAt(world, tile, land);
      // What costs most is asked last.
      let cost = away + Math.max(0, rim + likes - away) * costs.near + (1 - open) * costs.narrow + (1 - paceAt(world, tile, FIRST_RACE)) * costs.steep;
      const known = found.get(body);
      if (open < free || (known && cost >= known.cost)) continue;
      const walk = s.routes.walk(s, x, y, c);
      cost += Math.max(0, walk - away);
      if (walk > most || (known && cost >= known.cost)) continue;
      found.set(body, { beach: { x, y, cell, body, walk }, cost });
    }
  }
  return [...found.values()].map(({ beach }) => beach);
}

/** The nearest dry, free tile of a land to a point on the water beside it, or -1. */
export function shoreBy(world: World, x: number, y: number, land: number): number {
  const { wade } = NAVY.beach;
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  let best = -1;
  let least = Infinity;
  for (let ty = cy - wade; ty <= cy + wade; ty++) {
    for (let tx = cx - wade; tx <= cx + wade; tx++) {
      const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
      if (d >= least || !world.inside(tx, ty)) continue;
      const i = ty * world.w + tx;
      if (world.landmass[i] !== land || world.building[i] !== 0 || !passable(world, i, false)) continue;
      least = d;
      best = i;
    }
  }
  return best;
}

/** Share of the ground around a tile on which people could stand in ranks. The sea in front does not count against it. */
function opennessAt(world: World, tile: number, land: number): number {
  const [cx, cy] = [tile % world.w, (tile / world.w) | 0];
  let [dry, free] = [0, 0];
  for (let y = cy - 3; y <= cy + 3; y++) {
    for (let x = cx - 3; x <= cx + 3; x++) {
      const i = y * world.w + x;
      if (!world.inside(x, y) || world.landmass[i] !== land) continue;
      dry++;
      if (world.building[i] === 0 && world.treeStage[i] === 0 && passable(world, i, false)) free++;
    }
  }
  // A spit of land has no room for an army.
  return dry < 14 ? 0 : free / dry;
}

/** Is there a boat that is more than timber on a slip? */
function putToSea({ alive, state, count }: Fleet): boolean {
  for (let b = 0; b < count; b++) if (alive[b] === 1 && state[b] >= AFLOAT.moored) return true;
  return false;
}
