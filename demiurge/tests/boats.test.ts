import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { City } from '../src/civ/City';
import { prospect } from '../src/civ/Supply';
import { BOAT, BOAT_DEFS, BOAT_HARM, BUILDING, CITY, FISHING, GOOD, SAILING, SEA, secondsToTicks, STEP, THINK_EVERY, TICKS_PER_SECOND, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeBoat, dockRows } from '../src/inspect/boat';
import { mate } from '../src/sea/Crews';
import { AFLOAT, ORDER, type Fleet } from '../src/sea/Fleet';
import type { Harbor } from '../src/sea/Harbors';
import { roughAt } from '../src/sea/Harm';
import { sendTo, turnTo } from '../src/sea/Orders';
import { pierPlot, shoreAt } from '../src/sea/Piers';
import { WAY_ON, sail } from '../src/sea/Sailing';
import { windOn } from '../src/sea/Swell';
import { layKeel } from '../src/sea/Shipyard';
import { floats } from '../src/sea/SeaChart';
import { STATE } from '../src/sim/Creatures';
import type { Building } from '../src/world/Building';
import { fishDensity } from '../src/world/Biomes';
import { aged, build, city, flat, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** A bay in the meadow: water from x 60 to 200 and y 30 to 90, and a cape that nearly cuts it in two. */
const BAY = { x0: 60, x1: 200, y0: 30, y1: 90 };
const CAPE = { x0: 126, x1: 134, y0: 46 };

function bay(): Sim {
  const s = flat();
  const { world } = s;
  for (let y = BAY.y0; y < BAY.y1; y++) {
    for (let x = BAY.x0; x < BAY.x1; x++) {
      if (x >= CAPE.x0 && x < CAPE.x1 && y >= CAPE.y0) continue;
      s.land.shape(y * world.w + x, SEA - 0.15);
    }
  }
  s.land.finish(s);
  s.boats.ways.begin(world);
  world.fish.fill(0);
  return s;
}

/** A round bank where the sea is shallow: only there are fish. `depth` 0.15 = the bank is gone, and the fish with it. */
function shoal(s: Sim, x: number, y: number, r: number, depth = 0.015): void {
  const { world } = s;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const i = (y + dy) * world.w + x + dx;
      if (dx * dx + dy * dy > r * r || !world.isDeep(i)) continue;
      world.height[i] = world.level[i] - depth;
      world.fish[i] = fishDensity(world, i);
    }
  }
}

/** All fish of the bay. There are as many as the shoals can feed, so only a catch can change that. */
function fishOf({ world }: Sim): number {
  let sum = 0;
  for (let y = BAY.y0; y < BAY.y1; y++) for (let x = BAY.x0; x < BAY.x1; x++) sum += world.fish[y * world.w + x];
  return sum;
}

const DOCK = { x: 94, y: 88 };

interface Port {
  readonly s: Sim;
  readonly c: City;
  readonly dock: Building;
  readonly harbor: Harbor;
}

/** A town on the south shore of the bay with a finished dock. */
function port(people = 20): Port {
  const s = bay();
  const c = city(s, 95.5, 97.5, people);
  build(s, c, BUILDING.hearth, 94, 97);
  build(s, c, BUILDING.store, 88, 95);
  const dock = build(s, c, BUILDING.dock, DOCK.x, DOCK.y);
  const harbor = s.boats.harbors.of(s, dock.id);
  if (!harbor) throw new Error('no harbor');
  return { s, c, dock, harbor };
}

/** A finished fishing boat at its quay. */
function moor({ s, c, dock, harbor }: Port, kind: number = BOAT.fisher): number {
  c.stock[GOOD.wood] = 200;
  aged(c, Math.max(c.era, BOAT_DEFS[kind].era));
  const b = layKeel(s, c, dock, kind);
  const { fleet, harbors } = s.boats;
  const { x, y, dir } = harbors.berth(harbor, kind, fleet.berth[b]);
  fleet.x[b] = fleet.prevX[b] = x;
  fleet.y[b] = fleet.prevY[b] = y;
  fleet.dir[b] = dir;
  fleet.work[b] = 1;
  turnTo(s, b, AFLOAT.moored, ORDER.none);
  return b;
}

/** Puts the first two grown people of the town into a boat. */
function man(s: Sim, c: City, b: number, order: number = ORDER.fish): number[] {
  const hands: number[] = [];
  for (const i of c.members) {
    if (hands.length === 2 || s.animals.pool.boat[i] !== 0) continue;
    if (s.boats.enter(s, b, i, order)) hands.push(i);
  }
  return hands;
}

const until = (s: Sim, seconds: number, done: () => boolean): boolean => {
  for (let k = 0; k < secondsToTicks(seconds); k++) {
    if (done()) return true;
    s.step();
  }
  return done();
};

describe('ways over the sea', () => {
  it('lead around a cape and never over land', () => {
    const s = bay();
    const { fleet, ways } = s.boats;
    const b = fleet.allocate();
    fleet.kind[b] = BOAT.trader;
    fleet.x[b] = 100;
    fleet.y[b] = 80;
    sendTo(s, b, 160, 80, ORDER.fish);
    let north = Infinity;
    let state: number = WAY_ON.sailing;
    let ticks = 0;
    while (state === WAY_ON.sailing && ticks++ < 4000) {
      ways.tick(s.world, ticks);
      if (fleet.waits[b] !== 0) sendTo(s, b, 160, 80, ORDER.fish);
      fleet.prevX[b] = fleet.x[b];
      state = sail(s, b);
      expect(floats(s.world, s.world.at(fleet.x[b], fleet.y[b]))).toBe(true);
      north = Math.min(north, fleet.y[b]);
    }
    expect(state).toBe(WAY_ON.there);
    expect(north).toBeLessThan(CAPE.y0);
    expect(Math.hypot(fleet.x[b] - 160, fleet.y[b] - 80)).toBeLessThan(1.5);
    // Not much longer than the way has to be.
    expect((ticks / TICKS_PER_SECOND) * BOAT_DEFS[BOAT.trader].speed).toBeLessThan(170);
  });

  it('are longer against the wind than with it', () => {
    const gale = { x: 1, y: 0 };
    expect(windOn(BOAT.trader, 0, gale)).toBeGreaterThan(windOn(BOAT.trader, Math.PI / 2, gale));
    expect(windOn(BOAT.trader, Math.PI / 2, gale)).toBeGreaterThan(windOn(BOAT.trader, Math.PI, gale));
    // Oars do not care.
    expect(windOn(BOAT.warship, Math.PI, gale)).toBeGreaterThan(windOn(BOAT.trader, Math.PI, gale));
  });

  it('do not join waters that land lies between', () => {
    const s = bay();
    const { world } = s;
    for (let x = CAPE.x0; x < CAPE.x1; x++) for (let y = BAY.y0; y < CAPE.y0; y++) s.land.shape(y * world.w + x, SEA + 0.1);
    s.land.finish(s);
    const { ways } = s.boats;
    ways.begin(world);
    const [west, east] = [ways.nearest(100, 80, 6), ways.nearest(160, 80, 6)];
    expect(ways.bodyOf(west)).not.toBe(ways.bodyOf(east));
    const course = ways.toward(west);
    expect(course && ways.length(course, 160, 80)).toBe(course && Infinity);
  });
});

describe('docks', () => {
  it('are built by a town on the shore, and not by one inland', () => {
    const s = bay();
    shoal(s, 95, 80, 14);
    const { w } = s.world;
    const shore = city(s, 95.5, 97.5, 18);
    const inland = city(s, 95.5, 170.5, 18, 1);
    expect(shoreAt(s, shore, 90 * w + 95)).toBe(2);
    expect(shoreAt(s, inland, 170 * w + 95)).toBe(0);
    // No tree grows on this meadow.
    const timber = (): void => {
      for (const c of [shore, inland]) c.stock[GOOD.wood] = 60;
    };
    const docks = (c: City): Building[] => c.buildings.filter((b) => b.type === BUILDING.dock);
    until(s, 30 * 9, () => {
      timber();
      return docks(shore).length > 0;
    });
    expect(docks(shore).length).toBeGreaterThan(0);
    expect(docks(inland)).toHaveLength(0);
    // It stands in the water, with its foot on dry land.
    const [dock] = docks(shore);
    expect(s.world.water[dock.y * w + dock.x]).not.toBe(0);
    expect(s.world.water[dock.door]).toBe(0);
  });

  it('look for another place when houses have taken the shore', () => {
    const s = bay();
    shoal(s, 95, 80, 14);
    const c = city(s, 95.5, 97.5, 24);
    // Their land is theirs from the first census on.
    run(s, CITY.census * 2);
    prospect(s, c);
    expect(Math.abs((c.shore % s.world.w) - 95)).toBeLessThan(2);
    expect(pierPlot(s, c.shore)).not.toBeNull();
    build(s, c, BUILDING.house, 94, 90);
    prospect(s, c);
    expect(Math.abs((c.shore % s.world.w) - 95)).toBeGreaterThan(1);
    expect(pierPlot(s, c.shore)).not.toBeNull();
    // Where nothing fits any more nobody waits for a dock.
    for (let x = 82; x <= 108; x += 2) if (s.buildings.fits(s.world, BUILDING.house, x, 90)) build(s, c, BUILDING.house, x, 90);
    prospect(s, c);
    expect(c.shore < 0 || pierPlot(s, c.shore) !== null).toBe(true);
  });

  it('get boats of wood, one after the other, which people build there', () => {
    const p = port();
    const { s, c, dock } = p;
    shoal(s, 95, 76, 8);
    c.stock[GOOD.wood] = 100;
    const { fleet } = s.boats;
    expect(until(s, 60, () => fleet.living > 0)).toBe(true);
    expect(c.stock[GOOD.wood]).toBeLessThanOrEqual(100 - BOAT_DEFS[BOAT.fisher].wood + 6);
    expect(fleet.state[0]).toBe(AFLOAT.slip);
    expect(fleet.dock[0]).toBe(dock.id);
    const [from] = [fleet.work[0]];
    expect(until(s, 200, () => fleet.state[0] > AFLOAT.launch)).toBe(true);
    expect(from).toBeLessThan(1);
    expect(s.boats.sailors.has(0)).toBe(true);
  });
});

describe('fishing boats', () => {
  let p: Port;
  let b = -1;
  beforeEach(() => {
    p = port();
    b = moor(p);
  });

  it('go out, come back, and fill the stores', () => {
    const { s, c, dock } = p;
    const { fleet, harbors } = s.boats;
    shoal(s, 95, 70, 8);
    c.stock.fill(0);
    c.stock[GOOD.grain] = 4;
    const hands = man(s, c, b);
    expect(hands).toHaveLength(2);
    expect(until(s, 30, () => fleet.state[b] === AFLOAT.sail)).toBe(true);
    // Those on board are nowhere to be seen on land.
    for (const i of hands) expect([s.animals.pool.state[i], s.animals.pool.boat[i]]).toEqual([STATE.indoors, fleet.handle(b)]);
    expect(until(s, 60, () => fleet.state[b] === AFLOAT.work)).toBe(true);
    // The boat drifts with its net, so the whole bay is counted.
    const before = fishOf(s);
    run(s, secondsToTicks(FISHING.haul) + 2);
    expect(fleet.load[b]).toBeGreaterThan(1);
    expect(fishOf(s)).toBeLessThan(before);
    expect(s.animals.pool.x[hands[0]]).toBeCloseTo(fleet.x[b], 0);
    expect(until(s, 150, () => fleet.state[b] === AFLOAT.moored)).toBe(true);
    expect(fleet.crew[b]).toBe(0);
    // They stand on the pier at once.
    for (const i of hands) {
      expect(s.animals.pool.boat[i]).toBe(0);
      expect(s.world.isDeep(s.world.at(s.animals.pool.x[i], s.animals.pool.y[i]))).toBe(false);
    }
    const { now, trips } = harbors.log(dock.id, s.tick);
    expect(trips).toBe(1);
    expect(now).toBeGreaterThan(10);
    // The rest is carried up in baskets.
    until(s, 30, () => hands.every((i) => s.animals.pool.step[i] !== STEP.haul));
    expect(c.stock[GOOD.fish]).toBeGreaterThan(5);
  });

  it('sail farther out when the near shoal is empty', () => {
    const { s, c } = p;
    const { fleet } = s.boats;
    shoal(s, 95, 72, 7);
    shoal(s, 95, 42, 8);
    c.stock.fill(0);
    man(s, c, b);
    until(s, 90, () => fleet.state[b] === AFLOAT.work);
    expect(fleet.goalY[b]).toBeGreaterThan(60);
    // Somebody else has emptied it: this crew goes on, or the next one does.
    until(s, 200, () => fleet.state[b] === AFLOAT.moored);
    shoal(s, 95, 72, 7, 0.15);
    fleet.until[b] = s.tick;
    man(s, c, b);
    expect(until(s, 300, () => fleet.state[b] === AFLOAT.work)).toBe(true);
    expect(fleet.goalY[b]).toBeLessThan(55);
  });

  it('stay at home when there is no fish at all', () => {
    const { s, c } = p;
    const { fleet } = s.boats;
    const hands = man(s, c, b);
    run(s, secondsToTicks(20));
    expect(fleet.state[b]).toBe(AFLOAT.moored);
    for (const i of hands) expect(s.animals.pool.boat[i]).toBe(0);
  });

  it('tell what they are doing', () => {
    const { s, c, dock } = p;
    shoal(s, 95, 70, 8);
    c.stock.fill(0);
    man(s, c, b);
    until(s, 30, () => s.boats.fleet.state[b] === AFLOAT.sail);
    const model = describeBoat(s, b, false);
    expect(model.title.length).toBeGreaterThan(3);
    expect(model.sections.length).toBeGreaterThan(0);
    expect(JSON.stringify(model)).not.toContain('undefined');
    expect(dockRows(s, dock, c).length).toBeGreaterThan(0);
  });
});

describe('at sea', () => {
  /** A boat with a crew in the middle of the bay, 20 tiles from the shore. */
  const out = (): Port & { b: number; hands: number[] } => {
    const p = port();
    const b = moor(p);
    const { s, c } = p;
    shoal(s, 95, 62, 6);
    c.stock.fill(0);
    man(s, c, b);
    until(s, 90, () => s.boats.fleet.state[b] === AFLOAT.work);
    expect(s.boats.fleet.state[b]).toBe(AFLOAT.work);
    const hands = [mate(s, b, 0), mate(s, b, 1)].filter((i) => i >= 0);
    expect(hands.length).toBeGreaterThan(0);
    return { ...p, b, hands };
  };
  const fleetOf = (s: Sim): Fleet => s.boats.fleet;

  it('a meteor sinks a boat; its crew drowns or swims, and nobody is lost to the books', () => {
    const { s, c, b, hands } = out();
    const fleet = fleetOf(s);
    const { pool } = s.animals;
    const handles = hands.map((i) => pool.handle(i));
    s.boats.blast(s, fleet.x[b], fleet.y[b], 2, 5);
    expect(fleet.state[b]).toBe(AFLOAT.sink);
    for (const i of hands) expect(pool.boat[i]).toBe(0);
    run(s, THINK_EVERY + 1);
    for (const i of hands) expect(pool.state[i]).toBe(STATE.swim);
    run(s, secondsToTicks(SAILING.sinks) - THINK_EVERY + 2);
    expect(fleet.alive[b]).toBe(0);
    // It is settled once all have drowned, or somebody has reached the shore.
    expect(until(s, SAILING.toll + 60, () => s.boats.tolls.length === 0)).toBe(true);
    const alive = handles.filter((h) => pool.resolve(h) >= 0 && pool.state[pool.resolve(h)] !== STATE.dead);
    for (const h of alive) {
      const i = pool.resolve(h);
      expect(pool.boat[i]).toBe(0);
      expect(pool.city[i]).toBe(c.id);
    }
    const told = s.events.history.filter((e) => e.type === 'boat.lost');
    expect(told.length).toBe(alive.length === 0 ? 1 : 0);
  });

  it('a storm sends the fishers home, keeps them there, and tears at those who are still out', () => {
    const { s, c, b } = out();
    const fleet = fleetOf(s);
    s.weather.call(s, 'storm', fleet.x[b], fleet.y[b], { dense: 1.6 });
    // They turn back at the sight of the clouds; the waves take a while to rise.
    expect(until(s, 60, () => fleet.order[b] === ORDER.home)).toBe(true);
    expect(roughAt(s, fleet.x[b], fleet.y[b])).toBeLessThan(BOAT_HARM.rough);
    expect(until(s, 30, () => roughAt(s, fleet.x[b], fleet.y[b]) > BOAT_HARM.rough)).toBe(true);
    expect(until(s, 5, () => fleet.health[b] < 1)).toBe(true);
    // Whether anybody may set out depends on the sky over the harbor.
    vi.spyOn(s.weather, 'thunderAt').mockReturnValue(0.9);
    expect(until(s, 200, () => fleet.state[b] === AFLOAT.moored || fleet.alive[b] === 0)).toBe(true);
    if (fleet.alive[b] === 0) return;
    man(s, c, b);
    run(s, secondsToTicks(20));
    expect(fleet.state[b]).toBeLessThan(AFLOAT.sail);
    expect(describeBoat(s, b, false).sections[0].rows.some(({ why }) => /storm/.test(String(why)))).toBe(true);
  });

  it('a tornado breaks a boat', () => {
    const { s, b } = out();
    const fleet = fleetOf(s);
    s.boats.whirl(s, fleet.x[b] + 30, fleet.y[b], 3, 2);
    expect(fleet.health[b]).toBe(1);
    s.boats.whirl(s, fleet.x[b] + 1, fleet.y[b], 3, 2);
    expect(fleet.state[b]).toBe(AFLOAT.sink);
  });

  it('a boat over which land rises gets out of the way, or breaks; its crew walks home', () => {
    const { s, b, hands } = out();
    const fleet = fleetOf(s);
    const { world } = s;
    const [cx, cy] = [Math.floor(fleet.x[b]), Math.floor(fleet.y[b])];
    const handles = hands.map((i) => s.animals.pool.handle(i));
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) s.land.shape((cy + dy) * world.w + cx + dx, SEA + 0.1);
    s.land.finish(s);
    run(s, 40);
    expect(fleet.alive[b]).toBe(0);
    for (const h of handles) {
      const i = s.animals.pool.resolve(h);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(s.animals.pool.boat[i]).toBe(0);
      expect(world.isDeep(world.at(s.animals.pool.x[i], s.animals.pool.y[i]))).toBe(false);
    }
  });

  it('a crew whose dock has fallen lands on a beach', () => {
    const { s, dock, b, hands } = out();
    s.buildings.erase(s, dock.id);
    expect(until(s, 120, () => hands.every((i) => s.animals.pool.boat[i] === 0))).toBe(true);
    for (const i of hands) {
      expect(s.animals.pool.alive[i]).toBe(1);
      expect(s.world.isDeep(s.world.at(s.animals.pool.x[i], s.animals.pool.y[i]))).toBe(false);
    }
    expect(fleetOf(s).crew[b]).toBe(0);
  });

  it('the eraser takes a boat and everybody on it', () => {
    const { s, b, hands } = out();
    const fleet = fleetOf(s);
    const handles = hands.map((i) => s.animals.pool.handle(i));
    const [x, y] = [fleet.x[b], fleet.y[b]];
    expect(s.boats.erase(s, (px, py) => Math.hypot(px - x, py - y) < 2)).toBe(1);
    expect(fleet.alive[b]).toBe(0);
    run(s, 2);
    for (const h of handles) expect(s.animals.pool.resolve(h) < 0 || s.animals.pool.state[s.animals.pool.resolve(h)] === STATE.dead).toBe(true);
  });

  it('handles never point at another boat', () => {
    const { s, b } = out();
    const fleet = fleetOf(s);
    const old = fleet.handle(b);
    expect(fleet.resolve(old)).toBe(b);
    fleet.release(b);
    expect(fleet.resolve(old)).toBe(-1);
    const next = fleet.allocate();
    expect(next).toBe(b);
    expect(fleet.resolve(old)).toBe(-1);
    expect(mate(s, next, 0)).toBe(-1);
  });
});

describe('the same seed', () => {
  it('gives the same boats', () => {
    const story = (): string => {
      const { s, c } = port();
      shoal(s, 95, 72, 9);
      shoal(s, 150, 60, 9);
      c.stock[GOOD.wood] = 150;
      run(s, yearsToTicks(3));
      const { fleet, built, lost } = s.boats;
      const at = Array.from({ length: fleet.count }, (_, b) => [fleet.alive[b], fleet.state[b], fleet.x[b].toFixed(3), fleet.y[b].toFixed(3), fleet.load[b].toFixed(3), fleet.trips[b]]);
      expect(built).toBeGreaterThan(0);
      return JSON.stringify([built, lost, at]);
    };
    const first = story();
    expect(first).toBe(story());
  });
});
