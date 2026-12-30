import { ENGINE, ENGINES, FIRST_RACE, HOSTS, isRampart, KEEP, secondsToTicks, SHOT, SIEGE, TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { radiusOf, type City } from '../civ/City';
import { pierce } from '../civ/Combat';
import { STATE } from '../sim/Creatures';
import { WALK } from '../sim/Kinds';
import { STAND, type Building } from '../world/Building';
import { markAt, type Army } from './Army';
import { footing } from './Scout';
import { keepIn } from './Arms';
import { crewOf, served, type Engine, type Siege } from './Siege';

const spot = { x: 0, y: 0 };

/** Everybody who can be spared puts their hands to it: what this army builds, side by side before its line. */
export function assemble(s: Sim, siege: Siege, army: Army, era: number): Engine[] {
  const wanted = HOSTS[army.race].engines;
  const kinds: number[] = [];
  // The best thing that throws which this age knows.
  const throws = era >= ENGINES[ENGINE.cannon].era ? ENGINE.cannon : era >= ENGINES[ENGINE.trebuchet].era ? ENGINE.trebuchet : ENGINE.catapult;
  for (let n = 0; n < Math.max(...wanted); n++) {
    if (n < wanted[ENGINE.ram]) kinds.push(ENGINE.ram);
    if (n < wanted[ENGINE.catapult] && era >= ENGINES[throws].era) kinds.push(throws);
  }
  let hands = Math.floor((army.people - 1) * SIEGE.crews);
  const list: Engine[] = [];
  for (const kind of kinds) {
    const crew = Math.min(hands, ENGINES[kind].crew);
    if (crew < ENGINES[kind].least) break;
    hands -= crew;
    list.push({
      id: siege.id * 16 + list.length, kind, color: army.color, x: 0, y: 0, prevX: 0, prevY: 0, dx: army.dx, dy: army.dy, built: 0, health: 1,
      way: new Float32Array(0), along: 0, struck: -1e9, next: 0, seen: new Array<number>(crew).fill(-1e9), hand: army.general,
    });
  }
  for (const [n, engine] of list.entries()) {
    const off = (n - (list.length - 1) / 2) * 3.2;
    place(s, engine, army.x + army.dx * 2.4 - army.dy * off, army.y + army.dy * 2.4 + army.dx * off);
  }
  return list;
}

function place(s: Sim, engine: Engine, x: number, y: number): void {
  const tile = footing(s.world, x, y);
  engine.x = engine.prevX = tile < 0 ? x : (tile % s.world.w) + 0.5;
  engine.y = engine.prevY = tile < 0 ? y : ((tile / s.world.w) | 0) + 0.5;
}

/** Hammering. Returns whether everything is finished. */
export function construct(s: Sim, siege: Siege): boolean {
  let done = true;
  for (const engine of siege.engines) {
    if (engine.built >= 1) continue;
    engine.built = Math.min(1, engine.built + crewOf(engine, s.tick) / (engine.seen.length * secondsToTicks(ENGINES[engine.kind].builds)));
    if (engine.built < 1) done = false;
    else {
      s.effects.burst('raise', engine.x, engine.y, 0.8, 0.6);
      s.effects.sound('chime', engine.x, engine.y, 0.6, 0.8);
    }
  }
  return done;
}

const turn = (engine: Engine, x: number, y: number): void => {
  const d = Math.max(0.01, Math.hypot(x - engine.x, y - engine.y));
  engine.dx = (x - engine.x) / d;
  engine.dy = (y - engine.y) / d;
};

/** One tick of an engine: it rolls to its place, then it does what it was built for. */
export function run(s: Sim, siege: Siege, engine: Engine, c: City, race: number): void {
  const def = ENGINES[engine.kind];
  engine.prevX = engine.x;
  engine.prevY = engine.y;
  if (!served(engine, s.tick)) return;
  const end = engine.way.length / 2 - 1;
  if (engine.along < end) {
    const pace = (WALK[FIRST_RACE + race] * def.pace * crewOf(engine, s.tick)) / engine.seen.length;
    engine.along = Math.min(end, engine.along + pace / TICKS_PER_SECOND);
    markAt(engine.way, engine.along, spot);
    if (Math.hypot(spot.x - engine.x, spot.y - engine.y) > 0.01) turn(engine, spot.x, spot.y);
    engine.x = spot.x;
    engine.y = spot.y;
    if (s.rng.float() < 0.04) s.effects.burst('dust', engine.x, engine.y, 0.4);
    engine.next = s.tick + secondsToTicks(1);
    return;
  }
  turn(engine, siege.gx, siege.gy);
  if (s.tick < engine.next) return;
  engine.next = s.tick + secondsToTicks(def.every * s.rng.range(0.9, 1.15));
  engine.struck = s.tick;
  if (engine.kind === ENGINE.ram) knock(s, siege, engine);
  else hurl(s, siege, engine, c);
}

/** Walls in the shelter of a castle or a fortress feel less of every blow. */
function shelter(s: Sim, x: number, y: number): number {
  for (const c of s.cities.list) if (Math.hypot(c.x - x, c.y - y) < radiusOf(c) + 4) return keepIn(c) ? KEEP.soft : 1;
  return 1;
}

/** The ram swings against the gate. */
function knock(s: Sim, siege: Siege, engine: Engine): void {
  const b = s.world.buildings[siege.goal];
  if (!b || b.stand === STAND.ruin) return;
  const [x, y] = [b.x + 0.5, b.y + 0.6];
  s.buildings.damage(s, b, ENGINES[engine.kind].harm * SIEGE.soft[b.look] * shelter(s, x, y), 'blast');
  s.effects.burst('chips', x, y, 1.2, 0.7);
  s.effects.burst('dust', x, y, 0.6);
  s.effects.sound('thud', x, y, 1, 0.7);
  s.effects.shake(0.04, x, y);
}

/** What a catapult aims at: towers first, then the wall, the gate only if there is nothing else. */
function markFor(engine: Engine, c: City): Building | null {
  let best: Building | null = null;
  let least = Infinity;
  for (const b of c.walls) {
    if (b.stand === STAND.ruin) continue;
    const d = Math.hypot(b.x + 0.5 - engine.x, b.y + 0.5 - engine.y);
    if (d > SIEGE.stone.range) continue;
    // Where the wall is weak already, one more stone may do it.
    const cost = d + b.health * 3 + (b.shut ? 5 : 0);
    if (cost < least) [best, least] = [b, cost];
  }
  return best;
}

function hurl(s: Sim, siege: Siege, engine: Engine, c: City): void {
  const { rng } = s;
  const hand = s.animals.pool.resolve(engine.hand);
  if (hand < 0) return;
  const mark = markFor(engine, c);
  const off = SIEGE.stone.astray * rng.float() ** 1.5;
  const angle = rng.range(0, Math.PI * 2);
  const x = (mark ? mark.x + 0.5 : siege.gx) + Math.cos(angle) * off;
  const y = (mark ? mark.y + 0.5 : siege.gy) + Math.sin(angle) * off;
  const cannon = engine.kind === ENGINE.cannon;
  s.projectiles.fire(s, cannon ? SHOT.iron : SHOT.stone, hand, x, y, -1, ENGINES[engine.kind].harm, 'slain', engine);
  if (cannon) {
    s.effects.burst('muzzle', engine.x + engine.dx, engine.y + engine.dy, 1.8, 1, engine.dx * 2.4, engine.dy * 2.4);
    s.effects.sound('cannon', engine.x, engine.y, 1, rng.range(0.92, 1.05));
    s.effects.shake(0.05, engine.x, engine.y);
    return;
  }
  s.effects.sound('whoosh', engine.x, engine.y, 0.8, engine.kind === ENGINE.trebuchet ? 0.55 : 0.7);
  s.effects.burst('dust', engine.x, engine.y, 0.6);
}

/** A stone comes down: it breaks what stands there and throws over who is near. `i` = who has shot it, or -1. */
export function crash(s: Sim, i: number, x: number, y: number, force: number): void {
  const { effects, rng, world } = s;
  const { pool, hash } = s.animals;
  const { splash, hurt, push, lift } = SIEGE.stone;
  const b = s.buildings.at(world, world.at(x, y));
  if (b && b.stand !== STAND.ruin) s.buildings.damage(s, b, force * (isRampart(b.type) ? SIEGE.soft[b.look] * shelter(s, x, y) : 0.5), 'blast');
  for (let k = 0; k < 4; k++) {
    const a = rng.range(0, Math.PI * 2);
    const v = rng.range(1.5, 4);
    effects.burst('debris', x, y, 0.5, 0.5, Math.cos(a) * v, Math.sin(a) * v);
  }
  effects.burst('dust', x, y, 1.4);
  effects.sound('rumble', x, y, 0.5, rng.range(1.2, 1.4));
  effects.shake(0.06, x, y);
  const hit: number[] = [];
  const cx1 = hash.highX(x, splash);
  const cy1 = hash.highY(y, splash);
  for (let cy = hash.low(y, splash); cy <= cy1; cy++) {
    const row = cy * hash.cols;
    const end = hash.start[row + cx1 + 1];
    for (let k = hash.start[row + hash.low(x, splash)]; k < end; k++) if (Math.hypot(hash.x[k] - x, hash.y[k] - y) < splash) hit.push(hash.items[k]);
  }
  for (const j of hit) {
    if (pool.alive[j] === 0 || pool.state[j] === STATE.dead || pool.state[j] === STATE.held || pool.state[j] === STATE.indoors) continue;
    const [dx, dy] = [pool.x[j] - x, pool.y[j] - y];
    const d = Math.max(0.2, Math.hypot(dx, dy));
    const blow = (1 - d / splash) ** 2;
    pierce(s, i, j, hurt * (0.4 + blow), 'slain');
    if (pool.state[j] !== STATE.dead) s.bodies.launch(s, j, (dx / d) * push * blow, (dy / d) * push * blow, lift * blow);
  }
}

/** It falls apart, or is burnt by those who leave it behind. */
export function wreck(s: Sim, engine: Engine): void {
  s.effects.burst('collapse', engine.x, engine.y, 0.6, 0.4);
  s.effects.sound('treefall', engine.x, engine.y, 0.7, 1.2);
}
