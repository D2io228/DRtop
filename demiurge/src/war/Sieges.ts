import { keepIn } from './Arms';
import { BUILDING, FIRST_RACE, JOB, KEEP, LORE, secondsToTicks, SHOT, SIEGE, SOLDIER, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { bar } from '../civ/Gates';
import { MARCH } from '../civ/Raids';
import { NONE, STATE } from '../sim/Creatures';
import { WALK } from '../sim/Kinds';
import { STAND } from '../world/Building';
import { carry, lengthOf, shout, STAGE, type Army } from './Army';
import { assemble, construct, run, wreck } from './Engines';
import { apart, station, wayOut, wayTo } from './Garrison';
import { footing, Scout, trail } from './Scout';
import { seek } from './Seek';
import { SIEGE_PHASE, type Siege } from './Siege';
import { capture, level, torch } from './Spoils';
import { settled } from './Strategy';

/** Ticks between two looks around, and between two looks at the wall. */
const WATCH = 20;
const CALLS = secondsToTicks(SIEGE.calls);
const ARROWS = secondsToTicks(SIEGE.tower.every);

/** Cities under siege: gates are shut, engines are built, walls fall, and somebody else's banner goes up. */
export class Sieges implements System {
  readonly id = 'sieges';
  readonly every = 1;
  readonly list: Siege[] = [];
  private readonly scout = new Scout();
  private count = 0;

  init(): void {
    this.list.length = 0;
    this.count = 0;
  }

  /** The siege of a city, from the moment the enemy is seen, or null. */
  of(city: number): Siege | null {
    for (const siege of this.list) if (siege.city === city) return siege;
    return null;
  }

  /** Does nobody get out of this city any more? */
  shut(city: number): boolean {
    return this.of(city)?.shut === true;
  }

  /** Is this army before the walls, or already inside? */
  laidBy(army: Army): Siege | null {
    const siege = this.of(army.goal);
    return siege?.army === army.id && siege.begun !== 0 ? siege : null;
  }

  tick(s: Sim): void {
    const looks = s.tick % WATCH === 0;
    if (looks && s.wars.list.length > 0) this.watch(s);
    for (let n = this.list.length - 1; n >= 0; n--) {
      const c = s.cities.get(this.list[n].city);
      if (c && this.list[n].phase < SIEGE_PHASE.sack) this.towers(s, c);
      this.conduct(s, this.list[n], c, looks);
    }
    for (const raid of s.raids.list) {
      const c = raid.stage === MARCH.out || raid.stage === MARCH.loot ? s.cities.get(raid.to) : null;
      if (c) this.towers(s, c);
    }
  }

  /** Who comes near, and who stands before a city without having begun? */
  private watch(s: Sim): void {
    for (const army of s.armies.list) {
      if ((army.stage !== STAGE.march && army.stage !== STAGE.stand) || army.foe !== 0 || army.battle !== 0) continue;
      const c = s.cities.get(army.goal);
      const siege = c && this.of(c.id);
      if (!c || (siege && (siege.army !== army.id || siege.begun !== 0)) || settled(s, army, c)) continue;
      if (army.stage === STAGE.stand) this.begin(s, army);
      else if (!siege && !army.camps && apart(s.world, c, army.x, army.y) < SIEGE.warn) this.open(s, army, c);
    }
  }

  private open(s: Sim, army: Army, c: City): Siege {
    const siege: Siege = {
      id: ++this.count, war: army.war, city: c.id, name: c.name, army: army.id, kingdom: army.kingdom, by: army.name, phase: SIEGE_PHASE.coming, since: s.tick, begun: 0, shut: false,
      goal: 0, gx: c.x, gy: c.y, line: new Float32Array(0), along: 0, engines: [], manned: 0, garrison: 0, nests: [], calls: 0, razed: false, torches: 0,
    };
    this.list.push(siege);
    return siege;
  }

  /** The army has halted before the city. */
  begin(s: Sim, army: Army): void {
    const c = s.cities.get(army.goal);
    const war = s.wars.get(army.war);
    if (!c || !war || settled(s, army, c)) return;
    const known = this.of(c.id);
    // Friends are here already: this army only stands by.
    if (known && known.army !== army.id) return;
    const siege = known ?? this.open(s, army, c);
    siege.begun = s.tick;
    s.armies.close(s, army);
    look(army, c.x, c.y);
    // The people of an occupied city open the gates themselves.
    if (c.held !== 0) return this.storm(s, siege, army, c, []);
    this.bar(s, siege, c, true);
    s.effects.sound('warhorn', army.x, army.y, 0.9, 0.9);
    s.events.emit('siege.begun', 2, { war: siege.war, siege: siege.id, city: c.id, name: c.name, by: army.name, byId: army.kingdom, people: army.people }, c.x, c.y);
    this.call(s, siege, c);
    const way = wayOut(s, this.scout, c);
    if (way) return this.storm(s, siege, army, c, way);
    if (!this.aim(s, siege, army, c)) return s.armies.turnBack(s, army);
    this.enter(s, siege, SIEGE_PHASE.works);
    siege.engines = assemble(s, siege, army, s.kingdoms.get(army.kingdom)?.ages[LORE.war] ?? 0);
  }

  private enter(s: Sim, siege: Siege, phase: number): void {
    siege.phase = phase;
    siege.since = s.tick;
  }

  private bar(s: Sim, siege: Siege, c: City, shut: boolean): void {
    if (siege.shut === shut) return;
    siege.shut = shut;
    for (const b of c.walls) if (b.type === BUILDING.gate) bar(s, b, shut);
    if (c.walls.length > 0) s.effects.sound('door', c.x, c.y, 1.2, 0.6);
  }

  /** Everybody who can hold a weapon is called to the wall. */
  private call(s: Sim, siege: Siege, c: City): void {
    siege.calls = s.tick + CALLS;
    const old = s.armies.get(siege.garrison);
    if (old && old.stage === STAGE.guard && old.people > 0) return;
    const garrison = s.armies.defend(s, siege.war, c);
    siege.garrison = garrison?.id ?? 0;
    if (garrison) station(s, this.scout, siege, c, garrison);
  }

  /** Chooses a gate, and the place before it. Returns false when it cannot be reached. */
  private aim(s: Sim, siege: Siege, army: Army, c: City): boolean {
    const found = wayTo(s, this.scout, c, army.x, army.y);
    if (!found) return false;
    const { tiles, goal } = found;
    siege.goal = goal.id;
    siege.gx = goal.x + 0.5;
    siege.gy = goal.y + 0.5;
    const { w } = s.world;
    let n = tiles.length - 1;
    while (n > 0 && Math.hypot((tiles[n] % w) + 0.5 - siege.gx, ((tiles[n] / w) | 0) + 0.5 - siege.gy) < SIEGE.before) n--;
    siege.line = trail(s.world, tiles.slice(0, n + 1));
    siege.along = 0;
    const garrison = s.armies.get(siege.garrison);
    if (garrison) station(s, this.scout, siege, c, garrison);
    return true;
  }

  /** The engines set out: the ram for the gate, catapults to both sides of the line. */
  private advance(s: Sim, siege: Siege, c: City, army: Army): void {
    const { world } = s;
    const { line } = siege;
    const last = line.length - 2;
    const [lx, ly] = [line[last], line[last + 1]];
    const d = Math.max(0.5, Math.hypot(siege.gx - lx, siege.gy - ly));
    const [dx, dy] = [(siege.gx - lx) / d, (siege.gy - ly) / d];
    let side = 1;
    for (const engine of siege.engines) {
      const start = footing(world, engine.x, engine.y);
      let tiles: number[] | null;
      if (engine.kind === 0) tiles = wayTo(s, this.scout, c, engine.x, engine.y)?.tiles ?? null;
      else {
        const off = side * SIEGE.aside;
        side = side > 0 ? -side : -side + 1;
        const to = footing(world, lx - dy * off, ly + dx * off);
        tiles = this.scout.way(world, start, c.x, c.y, (x, y) => y * world.w + x === to);
      }
      engine.way = tiles ? trail(world, tiles) : Float32Array.of(engine.x, engine.y);
      engine.along = 0;
    }
    army.way = line;
    army.along = 0;
    this.enter(s, siege, SIEGE_PHASE.batter);
    s.effects.sound('warhorn', army.x, army.y, 0.7, 1.05);
  }

  private conduct(s: Sim, siege: Siege, c: City | null, looks: boolean): void {
    const army = s.armies.get(siege.army);
    if (!c || !army || army.stage >= STAGE.home || army.goal !== siege.city || !s.wars.get(siege.war)) return this.lift(s, siege, c, army);
    if (siege.phase === SIEGE_PHASE.coming) {
      if (looks && !siege.shut && c.held === 0 && apart(s.world, c, army.x, army.y) < SIEGE.shut) this.bar(s, siege, c, true);
      return;
    }
    if (siege.phase < SIEGE_PHASE.storm) {
      if (s.tick >= siege.calls) this.call(s, siege, c);
      // Others take the place of those who have fallen.
      if (looks && army.people < siege.manned) s.armies.close(s, army);
      siege.manned = army.people;
      // Not for any price.
      if (army.battle === 0 && army.people < army.raised * SIEGE.holds) return s.armies.turnBack(s, army);
    }
    // While they fight in the field, the engines stand still.
    if (army.battle !== 0) return;
    if (siege.phase === SIEGE_PHASE.works) {
      if (construct(s, siege)) this.advance(s, siege, c, army);
    } else if (siege.phase === SIEGE_PHASE.batter) this.batter(s, siege, army, c, looks);
    else if (siege.phase === SIEGE_PHASE.storm) this.press(s, siege, army, c);
    else this.sack(s, siege, army, c);
  }

  /** Stones fly, the ram swings, until there is a way in. */
  private batter(s: Sim, siege: Siege, army: Army, c: City, looks: boolean): void {
    if (army.along < lengthOf(army) && !army.camps) {
      army.along = Math.min(lengthOf(army), army.along + (WALK[FIRST_RACE + army.race] * 0.6) / TICKS_PER_SECOND);
      carry(army);
    } else look(army, siege.gx, siege.gy);
    for (const engine of siege.engines) run(s, siege, engine, c, army.race);
    if (!looks) return;
    this.burn(s, siege);
    const way = wayOut(s, this.scout, c);
    if (way) return this.storm(s, siege, army, c, way);
    if (siege.engines.length === 0) {
      siege.engines = assemble(s, siege, army, s.kingdoms.get(army.kingdom)?.ages[LORE.war] ?? 0);
      return this.enter(s, siege, SIEGE_PHASE.works);
    }
    // The gate is gone, but something else is in the way.
    if (s.world.buildings[siege.goal]?.stand === STAND.whole) return;
    if (this.aim(s, siege, army, c)) this.advance(s, siege, c, army);
    else s.armies.turnBack(s, army);
  }

  /** Engines that stand in a fire are lost. */
  private burn(s: Sim, siege: Siege): void {
    for (let n = siege.engines.length - 1; n >= 0; n--) {
      const engine = siege.engines[n];
      if (s.world.fire[s.world.at(engine.x, engine.y)] === 0) continue;
      engine.health -= 0.34;
      if (engine.health > 0) continue;
      wreck(s, engine);
      siege.engines.splice(n, 1);
    }
  }

  /** A blow from the sky: engines near it are gone. */
  blast(s: Sim, x: number, y: number, reach: number): void {
    for (const siege of this.list) {
      for (let n = siege.engines.length - 1; n >= 0; n--) {
        const engine = siege.engines[n];
        if (Math.hypot(engine.x - x, engine.y - y) > reach) continue;
        wreck(s, engine);
        siege.engines.splice(n, 1);
      }
    }
  }

  /** The way is free: everybody goes in. */
  private storm(s: Sim, siege: Siege, army: Army, c: City, way: readonly number[]): void {
    const { world } = s;
    this.enter(s, siege, SIEGE_PHASE.storm);
    siege.nests.length = 0;
    const last = way.length > 0 ? way[way.length - 1] : -1;
    if (last >= 0) {
      siege.gx = (last % world.w) + 0.5;
      siege.gy = ((last / world.w) | 0) + 0.5;
    }
    const garrison = s.armies.get(siege.garrison);
    if (garrison) station(s, this.scout, siege, c, garrison);
    s.effects.sound('warhorn', army.x, army.y, 1, 1.2);
    shout(s, 'warcry', army);
    if (siege.engines.length > 0) s.events.emit('wall.breached', 2, { war: siege.war, siege: siege.id, city: c.id, name: c.name, by: army.name, byId: army.kingdom }, siege.gx, siege.gy);
  }

  /** First those who defend the city, then the way to its plaza. */
  private press(s: Sim, siege: Siege, army: Army, c: City): void {
    const garrison = s.armies.get(siege.garrison);
    const war = s.wars.get(siege.war);
    if (war && garrison && garrison.stage === STAGE.guard && garrison.people > 0 && Math.hypot(garrison.x - army.x, garrison.y - army.y) < SIEGE.meets) return s.battles.clash(s, war, army, garrison);
    if (army.stage === STAGE.storm) return;
    const { world } = s;
    const plaza = footing(world, c.x, c.y);
    const tiles = this.scout.way(world, footing(world, army.x, army.y), c.x, c.y, (x, y) => y * world.w + x === plaza);
    if (!tiles) return s.armies.turnBack(s, army);
    s.armies.charge(s, army, trail(world, tiles));
  }

  /** The banner stands on the plaza. */
  take(s: Sim, army: Army): void {
    const siege = this.laidBy(army);
    const c = s.cities.get(army.goal);
    if (!siege || !c) return;
    this.enter(s, siege, SIEGE_PHASE.sack);
    s.armies.halt(s, army, SIEGE.patience);
    capture(s, siege, army, c);
    const owner = s.kingdoms.get(c.realm);
    if (owner && owner.id !== army.kingdom) s.tidings.tell(s, 'fallen', c, owner, s.kingdoms.get(army.kingdom));
    this.bar(s, siege, c, false);
  }

  /** Plunder, and fire. */
  private sack(s: Sim, siege: Siege, army: Army, c: City): void {
    const waited = s.tick - siege.since;
    const lasts = secondsToTicks(siege.razed ? SIEGE.razes : c.held === army.kingdom ? SIEGE.sack : 1);
    if (siege.razed && c.buildings.length > 0 && waited % 9 === 0) torch(s, c.buildings[(waited / 9) % c.buildings.length]);
    if (waited < lasts) return;
    if (siege.razed) level(s, c);
    this.close(s, siege, c);
    if (siege.razed || c.held !== army.kingdom) s.armies.turnBack(s, army);
    else s.armies.halt(s, army, SIEGE.stays);
  }

  private close(s: Sim, siege: Siege, c: City | null): void {
    this.list.splice(this.list.indexOf(siege), 1);
    if (c) this.bar(s, siege, c, false);
    for (const engine of siege.engines) wreck(s, engine);
    const garrison = s.armies.get(siege.garrison);
    if (garrison) s.armies.release(s, garrison);
  }

  /** They are gone, for whatever reason. */
  private lift(s: Sim, siege: Siege, c: City | null, army: Army | null): void {
    this.close(s, siege, c);
    if (!c || siege.begun === 0 || siege.phase === SIEGE_PHASE.sack || !s.wars.get(siege.war) || c.realm === army?.kingdom) return;
    s.effects.sound('chime', c.x, c.y, 1, 0.8);
    s.events.emit('siege.lifted', 2, { war: siege.war, siege: siege.id, city: c.id, name: c.name, by: siege.by, byId: siege.kingdom }, c.x, c.y);
  }

  /** Somebody stands on every tower, and nobody comes near unpunished. */
  private towers(s: Sim, c: City): void {
    if (c.held !== 0) return;
    const { pool } = s.animals;
    let hand = NONE;
    const { range, force, high } = SIEGE.tower;
    const keep = keepIn(c);
    const last = c.walls.length;
    for (let k = 0; k < (keep ? last + 1 : last); k++) {
      const b = k === last && keep ? keep : c.walls[k];
      if ((b.type !== BUILDING.tower && b !== keep) || b.stand !== STAND.whole || (s.tick + b.id * 7) % ARROWS !== 0) continue;
      for (let n = 0; n < c.members.length && hand < 0; n++) {
        const i = c.members[(b.id + n) % c.members.length];
        if (pool.alive[i] === 1 && pool.city[i] === c.id && pool.state[i] <= STATE.indoors && pool.army[i] === 0 && pool.boat[i] === 0 && pool.job[i] !== JOB.none) hand = i;
      }
      if (hand < 0) return;
      const from = { x: b.x + b.w / 2, y: b.y + 0.5, z: b === keep ? KEEP.high : high };
      const foe = seek(s, hand, b === keep ? KEEP.range : range, from.x, from.y);
      if (foe < 0) continue;
      const { rng } = s;
      const off = rng.range(-0.7, 0.7);
      s.projectiles.fire(s, SHOT.arrow, hand, pool.x[foe] + off, pool.y[foe] + rng.range(-0.7, 0.7), foe, SOLDIER.arrow * (b === keep ? KEEP.force : force), 'slain', from);
      s.effects.sound('bow', from.x, from.y, 0.6, rng.range(0.85, 0.95));
    }
  }
}

/** An army turns to a point. */
function look(army: Army, x: number, y: number): void {
  const d = Math.hypot(x - army.x, y - army.y);
  if (d < 0.5) return;
  army.dx = (x - army.x) / d;
  army.dy = (y - army.y) / d;
}
