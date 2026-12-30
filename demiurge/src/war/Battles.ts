import { ARM, BATTLE, FIRST_RACE, HOSTS, secondsToTicks, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { fight, reachOf } from '../civ/Combat';
import { seek } from './Seek';
import { sumOf } from '../realm/Opinions';
import type { War } from '../realm/Wars';
import { STATE } from '../sim/Creatures';
import { paceAt, passable } from '../sim/Ground';
import { WALK } from '../sim/Kinds';
import { face, go, stay } from '../sim/Travel';
import { lineOf, shout, STAGE, type Army } from './Army';
import { commemorate, overgrow, type Battlefield } from './Battlefield';
import { moraleOf } from './Morale';
import { release } from './Veterans';
import { embarked } from './Voyage';

/** What happens in a battle: lines are formed, one side closes in, everybody fights, the losers run. */
export const PHASE = { deploy: 0, closing: 1, melee: 2, chase: 3 } as const;

export interface Battle {
  readonly id: number;
  readonly war: number;
  /** The nearest city gives it a name. */
  readonly place: string;
  /** The two armies that began it: names and numbers of their kingdoms. */
  readonly names: [string, string];
  readonly realms: [number, number];
  phase: number;
  since: number;
  readonly started: number;
  x: number;
  y: number;
  /** Armies that still stand, by the side of the war; armies that ever came; people at first and now. */
  readonly sides: [number[], number[]];
  readonly joined: [number, number];
  readonly began: [number, number];
  readonly now: [number, number];
  /** People who have been killed. */
  fallen: number;
  /** The side that closes in. */
  charges: 0 | 1;
}

const ticks = (seconds: number): number => secondsToTicks(seconds);
/** Runs of this system between two looks at who meets whom. */
const LOOKS = 4;
const place = { x: 0, y: 0 };

/** Battles in the field: from the moment two banners see each other until one of them runs. */
export class Battles implements System {
  readonly id = 'battles';
  readonly every = 5;
  readonly list: Battle[] = [];
  /** Where battles were fought, the oldest first. */
  readonly fields: Battlefield[] = [];
  private count = 0;

  init(): void {
    this.list.length = 0;
    this.fields.length = 0;
    this.count = 0;
  }

  get(id: number): Battle | null {
    if (id === 0) return null;
    for (const battle of this.list) if (battle.id === id) return battle;
    return null;
  }

  tick(s: Sim): void {
    overgrow(this.fields, s.tick);
    if (s.armies.list.length > 1 && Math.floor(s.tick / this.every) % LOOKS === 0) this.meet(s);
    for (let n = this.list.length - 1; n >= 0; n--) this.direct(s, this.list[n]);
  }

  /** Erases what is left of battles whose middle lies here. Returns how many. */
  clear(s: Sim, inside: (x: number, y: number) => boolean): number {
    let n = 0;
    for (let k = this.fields.length - 1; k >= 0; k--) {
      const { x, y } = this.fields[k];
      if (!inside(x, y)) continue;
      s.effects.burst('poof', x, y, 3, 0.4);
      this.fields.splice(k, 1);
      n++;
    }
    return n;
  }

  /** Slot `i` has been killed: does it belong to a battle? */
  fell(s: Sim, i: number): void {
    const battle = this.get(s.armies.get(s.animals.pool.army[i])?.battle ?? 0);
    if (battle) battle.fallen++;
  }

  /** Two banners in sight of each other. */
  private meet(s: Sim): void {
    const { list } = s.armies;
    for (let n = 0; n < list.length; n++) {
      for (let m = n + 1; m < list.length; m++) {
        const [a, b] = [list[n], list[m]];
        // Whoever stands behind a wall stays there.
        if (a.stage >= STAGE.guard || b.stage >= STAGE.guard || (a.battle !== 0 && b.battle !== 0) || embarked(a) || embarked(b)) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > BATTLE.sight || (d > BATTLE.surprise && !(gathered(a) && gathered(b)))) continue;
        const war = s.wars.between(a.kingdom, b.kingdom);
        if (!war) continue;
        const battle = this.get(a.battle) ?? this.get(b.battle) ?? this.begin(s, war, a, b);
        if (battle.phase === PHASE.chase || battle.war !== war.id) continue;
        this.enter(s, battle, war, a, b);
        this.enter(s, battle, war, b, a);
      }
    }
  }

  /** Two armies fall on each other at once, in the gap of a wall or between houses. */
  clash(s: Sim, war: War, a: Army, b: Army): void {
    const battle = this.begin(s, war, a, b);
    this.enter(s, battle, war, a, b);
    this.enter(s, battle, war, b, a);
    this.turnTo(s, battle, PHASE.melee);
  }

  private begin(s: Sim, war: War, a: Army, b: Army): Battle {
    const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    let near = '';
    let least = Infinity;
    for (const c of s.cities.list) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < least) [near, least] = [c.name, d];
    }
    const [first, second] = s.wars.party(war, a.kingdom)?.side === 0 ? [a, b] : [b, a];
    const battle: Battle = {
      id: ++this.count, war: war.id, place: near, names: [first.name, second.name], realms: [first.kingdom, second.kingdom], phase: PHASE.deploy, since: s.tick, started: s.tick, x, y,
      sides: [[], []], joined: [0, 0], began: [0, 0], now: [0, 0], fallen: 0, charges: 0,
    };
    this.list.push(battle);
    s.effects.sound('warhorn', x, y);
    s.events.emit('battle.begun', 2, { war: war.id, battle: battle.id, place: near, one: first.name, oneId: first.kingdom, other: second.name, otherId: second.kingdom, people: a.people + b.people }, x, y);
    return battle;
  }

  private enter(s: Sim, battle: Battle, war: War, army: Army, foe: Army): void {
    if (army.battle !== 0) return;
    const side = s.wars.party(war, army.kingdom)?.side ?? 0;
    const { pool } = s.animals;
    battle.sides[side].push(army.id);
    battle.joined[side]++;
    battle.began[side] += army.people;
    army.battle = battle.id;
    army.strength = army.people;
    army.camps = false;
    army.speed = 0;
    s.armies.close(s, army);
    turn(army, foe.x, foe.y);
    // Whoever has slept by the fire is on their feet now.
    for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id && pool.state[i] === STATE.sleep) pool.state[i] = STATE.wander;
    battle.charges = this.charging(s, battle);
  }

  /** Those with fewer bows have to come closer; among equals, the stronger side does. */
  private charging(s: Sim, battle: Battle): 0 | 1 {
    const bows = [0, 1].map((side) => battle.sides[side].reduce((n, id) => n + HOSTS[s.armies.get(id)?.race ?? 0].bows, 0) / Math.max(1, battle.sides[side].length));
    if (Math.abs(bows[0] - bows[1]) > 0.1) return bows[0] < bows[1] ? 0 : 1;
    return battle.began[0] >= battle.began[1] ? 0 : 1;
  }

  /** One look at the whole battle. */
  private direct(s: Sim, battle: Battle): void {
    this.muster(s, battle);
    const waited = s.tick - battle.since;
    if (battle.phase === PHASE.chase) {
      if (waited > ticks(BATTLE.chase)) this.finish(s, battle);
      return;
    }
    for (const side of [0, 1] as const) if (battle.sides[side].length === 0) return this.won(s, battle, side === 0 ? 1 : 0);
    if (battle.phase === PHASE.deploy) {
      if (waited < ticks(BATTLE.forms) || (waited < ticks(BATTLE.deploy) && this.forming(s, battle))) return;
      this.turnTo(s, battle, PHASE.closing);
    } else if (battle.phase === PHASE.closing) {
      if (!this.closeIn(s, battle) && waited < ticks(BATTLE.closing)) return;
      this.turnTo(s, battle, PHASE.melee);
    } else for (const side of [0, 1] as const) for (const id of battle.sides[side]) this.drift(s, id);
    this.judge(s, battle, battle.phase === PHASE.melee && waited > ticks(BATTLE.long));
  }

  private turnTo(s: Sim, battle: Battle, phase: number): void {
    battle.phase = phase;
    battle.since = s.tick;
    s.effects.sound('warhorn', battle.x, battle.y, 0.8, phase === PHASE.melee ? 1.25 : 1.1);
    if (phase === PHASE.melee) for (const side of battle.sides) shout(s, 'warcry', s.armies.get(side[0] ?? 0));
    if (phase === PHASE.chase) for (const side of battle.sides) shout(s, 'cheer', s.armies.get(side[0] ?? 0));
  }

  /** Counts who is still there; armies that are gone leave the battle. */
  private muster(s: Sim, battle: Battle): void {
    let [x, y, all] = [0, 0, 0];
    for (const side of [0, 1] as const) {
      const ids = battle.sides[side];
      battle.now[side] = 0;
      for (let n = ids.length - 1; n >= 0; n--) {
        const army = s.armies.get(ids[n]);
        if (!army || army.battle !== battle.id || army.people === 0) {
          ids.splice(n, 1);
          continue;
        }
        battle.now[side] += army.people;
        x += army.midX * army.people;
        y += army.midY * army.people;
        all += army.people;
      }
    }
    if (all === 0) return;
    battle.x = x / all;
    battle.y = y / all;
  }

  /** Are there still many who look for their place in the line? */
  private forming(s: Sim, battle: Battle): boolean {
    for (const side of [0, 1] as const) {
      for (const id of battle.sides[side]) {
        const army = s.armies.get(id);
        if (army && army.ready < army.people * 0.75) return true;
      }
    }
    return false;
  }

  /** The line moves on. Returns whether it is near enough to run. */
  private closeIn(s: Sim, battle: Battle): boolean {
    let met = false;
    for (const id of battle.sides[battle.charges]) {
      const army = s.armies.get(id);
      const foe = army && this.nearest(s, battle.sides[1 - battle.charges], army);
      if (!army || !foe) continue;
      turn(army, foe.x, foe.y);
      turn(foe, army.x, army.y);
      const d = Math.hypot(foe.x - army.x, foe.y - army.y);
      const kind = FIRST_RACE + army.race;
      const holds = HOSTS[army.race].bows > BATTLE.shooters && d < BATTLE.sight * 0.55;
      const step = holds ? 0 : (WALK[kind] * BATTLE.pace * paceAt(s.world, s.world.at(army.x, army.y), kind) * this.every) / TICKS_PER_SECOND;
      const [nx, ny] = [army.x + army.dx * step, army.y + army.dy * step];
      // Water or a wall in the way: everybody finds their own way from here.
      if (!passable(s.world, s.world.at(nx, ny), false)) return true;
      army.x = nx;
      army.y = ny;
      if (d <= BATTLE.clash) met = true;
    }
    return met;
  }

  private nearest(s: Sim, ids: readonly number[], to: Army): Army | null {
    let best: Army | null = null;
    let least = Infinity;
    for (const id of ids) {
      const army = s.armies.get(id);
      const d = army ? Math.hypot(army.x - to.x, army.y - to.y) : Infinity;
      if (d < least) [best, least] = [army, d];
    }
    return best;
  }

  /** In the turmoil the banner stays with its people. */
  private drift(s: Sim, id: number): void {
    const army = s.armies.get(id);
    if (!army) return;
    army.x += (army.midX - army.x) * 0.1;
    army.y += (army.midY - army.y) * 0.1;
  }

  /** Whose heart fails? After a long fight the weaker one gives in. */
  private judge(s: Sim, battle: Battle, late: boolean): void {
    let weakest: Army | null = null;
    for (const side of [0, 1] as const) {
      for (let n = battle.sides[side].length - 1; n >= 0; n--) {
        const army = s.armies.get(battle.sides[side][n]);
        if (!army) continue;
        army.morale = Math.max(0, Math.min(100, sumOf(moraleOf(s, army))));
        if (army.morale < BATTLE.morale.breaks) this.rout(s, battle, army);
        else if (!weakest || army.morale < weakest.morale) weakest = army;
      }
    }
    if (late && weakest) this.rout(s, battle, weakest);
  }

  /** An army has had enough. */
  private rout(s: Sim, battle: Battle, army: Army): void {
    const side = battle.sides[0].includes(army.id) ? 0 : 1;
    battle.sides[side].splice(battle.sides[side].indexOf(army.id), 1);
    s.events.emit('army.routed', 2, { army: army.id, kingdom: army.kingdom, name: army.name, place: battle.place }, army.midX, army.midY);
    release(s, army, false, battle.place);
    s.captives.take(s, army, battle);
    s.armies.scatter(s, army, battle);
  }

  private won(s: Sim, battle: Battle, side: 0 | 1): void {
    this.turnTo(s, battle, PHASE.chase);
    const [winner, loser] = [battle.names[side], battle.names[1 - side]];
    const war = s.wars.get(battle.war);
    commemorate(this.fields, s, battle, war, side);
    for (const id of battle.sides[side]) {
      const army = s.armies.get(id);
      if (army) release(s, army, true, battle.place);
    }
    const lead = s.armies.get(battle.sides[side][0] ?? 0);
    const foe = war?.parties.find((p) => p.side !== side);
    if (lead && foe) s.wars.mark(lead.kingdom, foe.kingdom, 'battle', Math.min(1.4, BATTLE.worth[0] + BATTLE.worth[1] * battle.began[1 - side]));
    s.events.emit('battle.ended', 3, { war: battle.war, battle: battle.id, place: battle.place, winner, winnerId: battle.realms[side], loser, loserId: battle.realms[1 - side], kingdom: lead?.kingdom ?? 0, people: battle.began[0] + battle.began[1], fallen: battle.fallen }, battle.x, battle.y);
    s.plagues.haunt(s, battle.x, battle.y, battle.fallen, battle.place);
  }

  private finish(s: Sim, battle: Battle): void {
    this.list.splice(this.list.indexOf(battle), 1);
    for (const side of battle.sides) {
      for (const id of side) {
        const army = s.armies.get(id);
        if (army) s.armies.resume(s, army);
      }
    }
  }

  /** One thought of somebody who fights in a battle. */
  follow(s: Sim, i: number, army: Army, battle: Battle): void {
    const { pool } = s.animals;
    const turmoil = battle.phase >= PHASE.melee;
    const bow = (pool.arm[i] & ARM.bow) !== 0;
    const reach = battle.phase === PHASE.deploy ? BATTLE.guard : bow ? Math.max(BATTLE.guard, reachOf(s, i)) : BATTLE.guard;
    const far = !turmoil ? reach : pool.post[i] === 1 ? BATTLE.general : battle.phase === PHASE.chase ? BATTLE.pursue : BATTLE.seeks;
    const foe = seek(s, i, far);
    if (foe >= 0) {
      if (turmoil && s.rng.float() < BATTLE.dust) s.effects.burst('dust', pool.x[i], pool.y[i], 0.5);
      return fight(s, i, foe);
    }
    pool.state[i] = STATE.wander;
    if (turmoil) {
      place.x = army.x;
      place.y = army.y;
    } else lineOf(army, pool.post[i], place);
    const d = Math.hypot(place.x - pool.x[i], place.y - pool.y[i]);
    if (d < (turmoil ? 3 : 0.35)) {
      stay(s, i);
      face(s, i, pool.x[i] + army.dx);
      return;
    }
    const walk = WALK[pool.species[i]];
    if (!go(s, i, place.x, place.y, Math.min(walk * 1.4, Math.max(walk * 0.4, d * 2)), 2 + d / walk)) stay(s, i);
  }
}

/** Have enough people come to call it an army? */
const gathered = (army: Army): boolean => army.stage !== STAGE.muster || army.ready >= army.people * BATTLE.gathered;

/** An army looks at a point. */
function turn(army: Army, x: number, y: number): void {
  const d = Math.hypot(x - army.x, y - army.y);
  if (d < 0.5) return;
  army.dx = (x - army.x) / d;
  army.dy = (y - army.y) / d;
}
