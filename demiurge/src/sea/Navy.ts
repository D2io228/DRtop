import { ARMY, BOAT, BOAT_DEFS, BOAT_HARM, BUILDING, GOOD, HARBOR, HOSTS, JOB, LORE, NAVY, secondsToTicks, SHIP_DEFS, SIEGE, yearsToTicks } from '../engine/config';
import { take, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Army } from '../war/Army';
import type { Plan } from '../war/Strategy';
import { LEG, type Voyage } from '../war/Voyage';
import { STAND, type Building } from '../world/Building';
import { shoreGuns } from './Batteries';
import { release } from './Ferry';
import { AFLOAT } from './Fleet';
import { blockade, captain, idle } from './Guard';
import { volley } from './Gunnery';
import type { Lane } from './Lanes';
import { SeaFights } from './SeaFights';
import { layKeel, modelFor } from './Shipyard';
import { threatened } from './Waters';

/** The transports a ruler waits for before an army is called up. */
export interface Want {
  readonly war: number;
  readonly dock: number;
  readonly port: number;
  /** The city it is all about. */
  readonly goal: number;
  boats: number;
  readonly since: number;
  asked: number;
}

/** Runs between two orders to the shipyards, between two thoughts of a captain, and between two alarms in the harbors. */
const ORDERS_EVERY = 12;
const THINKS = 2;
const ALARMS = 4;
const FORGETS = yearsToTicks(NAVY.forgets);
const PATIENCE = yearsToTicks(NAVY.patience);
const RESTS = secondsToTicks(NAVY.ships.rests);

/** Fleets of kingdoms at war: what is built for them, who sails with them, and how they fight. */
export class Navy implements System {
  readonly id = 'navy';
  readonly every = 5;
  readonly fights = new SeaFights();
  /** By kingdom. */
  readonly wants = new Map<number, Want>();
  /** Wood a city is short of for the ship it wants to begin. */
  private readonly timber = new Map<number, number>();
  /** Docks whose slip is kept free for a ship of war. */
  private readonly yards = new Set<number>();
  private round = 0;

  init(): void {
    this.fights.clear();
    this.wants.clear();
    this.timber.clear();
    this.yards.clear();
    this.round = 0;
  }

  /** Wood the shipyard of a city waits for. */
  woodFor(city: number): number {
    return this.timber.get(city) ?? 0;
  }

  /** Fishing boats have to wait while a ship for the war is wanted from this slip. */
  claims(dock: number): boolean {
    return this.yards.has(dock);
  }

  /** Hands a city needs at its slips for the war, besides those who fish. */
  wrights(c: City): number {
    if (this.yards.size === 0) return 0;
    let n = 0;
    for (const b of c.buildings) if (this.yards.has(b.id)) n += NAVY.wrights;
    return n;
  }

  /** Slots of the transports of a dock that could take people on board now. */
  transports({ boats: { fleet } }: Sim, dock: number): number[] {
    const free: number[] = [];
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 1 && fleet.kind[b] === BOAT.transport && fleet.dock[b] === dock && fleet.state[b] === AFLOAT.moored && fleet.army[b] === 0 && fleet.crew[b] === 0 && fleet.burning[b] === 0 && fleet.health[b] >= BOAT_HARM.worn) free.push(b);
    }
    return free;
  }

  /** Could an army cross the sea now? If the boats are missing, the shipyard hears of it. */
  ready(s: Sim, k: Kingdom, { war, base, goal, lane }: Plan): boolean {
    if (!war || !lane) return false;
    const foes = defendersOf(s, goal);
    const men = Math.min(ARMY.most, callable(s, k, base));
    // Against such odds nobody gets into a boat.
    if (men < Math.max(ARMY.least, foes * NAVY.least)) return false;
    const boats = Math.max(1, Math.min(NAVY.most, Math.ceil(Math.min(men, Math.max(ARMY.least * 2, foes * NAVY.odds)) / NAVY.load)));
    const old = this.wants.get(k.id);
    const want: Want = old && old.dock === lane.dock && s.tick - old.asked < FORGETS ? { ...old, boats, goal: goal.id, asked: s.tick } : { war: war.id, dock: lane.dock, port: lane.port, goal: goal.id, boats, since: s.tick, asked: s.tick };
    this.wants.set(k.id, want);
    const n = this.transports(s, lane.dock).length;
    return n >= boats || (n > 0 && s.tick - want.since > PATIENCE && Math.min(men, n * NAVY.load) >= foes * NAVY.least);
  }

  /** These boats belong to an army until it is back. */
  embark(s: Sim, army: Army, lane: Lane, boats: readonly number[]): Voyage {
    const { fleet } = s.boats;
    for (const b of boats) fleet.army[b] = army.id;
    this.wants.delete(army.kingdom);
    return { lane, boats: boats.map((b) => fleet.handle(b)), landings: [], leg: LEG.port, since: s.tick, touched: s.tick, sailed: 0 };
  }

  tick(s: Sim): void {
    const { fleet } = s.boats;
    this.fights.tick(s);
    this.round++;
    if (s.wars.list.length === 0) {
      if (this.wants.size > 0) this.wants.clear();
      if (this.timber.size > 0) this.timber.clear();
      if (this.yards.size > 0) this.yards.clear();
    } else if (this.round % ORDERS_EVERY === 0) this.order(s);
    if (fleet.living === 0) return;
    const war = s.wars.list.length > 0;
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 0 || fleet.kind[b] < BOAT.warship) continue;
      const state = fleet.state[b];
      if (fleet.kind[b] === BOAT.warship && (this.round + b) % THINKS === 0) {
        if (state === AFLOAT.sail || state === AFLOAT.work) captain(s, b);
        else if (state === AFLOAT.moored || state === AFLOAT.boarding) idle(s, b, war, RESTS);
      }
      if (fleet.kind[b] === BOAT.transport && (this.round + b) % ALARMS === 0 && (state === AFLOAT.moored || state === AFLOAT.boarding)) release(s, b);
      if (war && (state === AFLOAT.sail || state === AFLOAT.work)) {
        volley(s, b, this.every);
        if (fleet.kind[b] === BOAT.warship && (this.round + b) % ALARMS === 0) blockade(s, b);
      }
    }
    if (war) shoreGuns(s, this.every);
  }

  /** What the shipyards have to do. Transports for an army come first. */
  private order(s: Sim): void {
    this.timber.clear();
    this.yards.clear();
    for (const [id, want] of this.wants) {
      if (s.tick - want.asked > FORGETS || !s.wars.get(want.war) || !s.kingdoms.get(id)) {
        this.wants.delete(id);
        continue;
      }
      const c = s.cities.get(want.port);
      const dock = s.world.buildings[want.dock];
      if (c && dock && c.realm === id && this.boatsAt(s, dock, BOAT.transport) < want.boats) this.lay(s, c, dock, BOAT.transport);
    }
    // What is on the slip already has to be finished.
    const { fleet } = s.boats;
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.state[b] === AFLOAT.slip && fleet.kind[b] >= BOAT.warship) this.yards.add(fleet.dock[b]);
    for (const { parties } of s.wars.list) {
      for (const { kingdom } of parties) for (const c of s.kingdoms.get(kingdom)?.cities ?? []) if (!this.timber.has(c.id)) this.arm(s, c);
    }
  }

  /** A warship, if the town is large enough for one more, and an enemy could come over the water. */
  private arm(s: Sim, c: City): void {
    const { ships } = NAVY;
    const wanted = Math.min(ships.most, ships.each + Math.floor(c.members.length / ships.people));
    if (c.ages[LORE.seafaring] < BOAT_DEFS[BOAT.warship].era || c.held !== 0 || c.famine || c.adults * ships.crew < BOAT_DEFS[BOAT.warship].crew[0] || s.boats.countOf(c.id, BOAT.warship, true) >= wanted) return;
    for (const dock of c.buildings) {
      const harbor = dock.type === BUILDING.dock && dock.stand === STAND.whole ? s.boats.harbors.of(s, dock.id) : null;
      if (!harbor || !threatened(s, c.realm, s.boats.ways.bodyOf(harbor.gate))) continue;
      if (ironOf(c) >= ships.iron && this.lay(s, c, dock, BOAT.warship) >= 0) forge(c);
      return;
    }
  }

  private boatsAt({ boats: { fleet } }: Sim, dock: Building, kind: number): number {
    let n = 0;
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.dock[b] === dock.id && fleet.kind[b] === kind && fleet.state[b] !== AFLOAT.sink) n++;
    return n;
  }

  /** Begins a ship if the slip is free; without enough wood the city sends for more. Returns its slot, or -1. */
  private lay(s: Sim, c: City, dock: Building, kind: number): number {
    const { fleet } = s.boats;
    this.yards.add(dock.id);
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.dock[b] === dock.id && fleet.state[b] <= AFLOAT.launch) return -1;
    const model = modelFor(c, kind);
    if (model < 0) return -1;
    const wood = SHIP_DEFS[model].wood + HARBOR.spare;
    if (c.stock[GOOD.wood] < wood) {
      this.timber.set(c.id, wood);
      return -1;
    }
    return layKeel(s, c, dock, kind, model);
  }
}

/** Metal for nails, rams and rudders. */
const METAL = [GOOD.ore, GOOD.tools, GOOD.weapons];
const ironOf = (c: City): number => METAL.reduce((sum, good) => sum + c.stock[good], 0);

function forge(c: City): void {
  let left: number = NAVY.ships.iron;
  for (const good of METAL) left -= take(c, good, left);
}

/** People who would follow a call to arms to this place. */
export function callable(s: Sim, k: Kingdom, base: City): number {
  let n = 0;
  for (const c of k.cities) {
    if (c.famine || c.held !== 0 || (c !== base && s.routes.between(s, c, base) > ARMY.call)) continue;
    n += c.jobs[JOB.soldier] * (1 - ARMY.stay) + Math.floor(c.adults * HOSTS[c.race].levy);
  }
  return n;
}

/** People who would stand on the wall of a city, and those who would come to its help. */
export function defendersOf(s: Sim, c: City): number {
  let n = c.jobs[JOB.soldier] + Math.floor(c.adults * HOSTS[c.race].levy * SIEGE.arms);
  for (const o of s.kingdoms.get(c.realm)?.cities ?? []) {
    if (o !== c && s.routes.between(s, o, c) <= ARMY.call) n += (o.jobs[JOB.soldier] + Math.floor(o.adults * HOSTS[o.race].levy)) * 0.5;
  }
  return n;
}
