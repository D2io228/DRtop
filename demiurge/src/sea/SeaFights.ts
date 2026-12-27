import { BOAT, BOATS, NAVY, SAILING, secondsToTicks, type BoatKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { mate } from './Crews';
import { AFLOAT } from './Fleet';
import { realmOf } from './Waters';

interface Ship {
  readonly handle: number;
  readonly kind: number;
  readonly side: 0 | 1;
  /** Handles of everybody who was on board when the fight reached it. */
  readonly crew: readonly number[];
}

/** Ships that shoot at each other, from the first arrow until it is quiet again. */
export interface SeaFight {
  readonly war: number;
  /** Numbers, names and colors of the two kingdoms that began it, by the side of the war. */
  readonly realms: readonly [number, number];
  readonly names: readonly [string, string];
  readonly since: number;
  last: number;
  x: number;
  y: number;
  readonly ships: Ship[];
}

const QUIET = secondsToTicks(NAVY.battle.quiet);

/** Keeps the books of what happens between ships. */
export class SeaFights {
  readonly list: SeaFight[] = [];
  /** Ships sunk in all wars. */
  sunk = 0;

  clear(): void {
    this.list.length = 0;
    this.sunk = 0;
  }

  /** The fight a boat takes part in, or null. */
  of(handle: number): SeaFight | null {
    for (const fight of this.list) if (fight.ships.some((ship) => ship.handle === handle)) return fight;
    return null;
  }

  /** Boat `a` has shot at boat `b`, or run into it. */
  note(s: Sim, a: number, b: number): void {
    this.record(s, realmOf(s, a), realmOf(s, b), (a_, b_) => [a_, b_], a, b);
  }

  /** Arrows from the shore count as well. */
  shelled(s: Sim, realm: number, b: number): void {
    this.record(s, realm, realmOf(s, b), (_, b_) => [b_], -1, b);
  }

  private record(s: Sim, own: number, other: number, who: (a: number, b: number) => number[], a: number, b: number): void {
    const war = s.wars.between(own, other);
    if (!war) return;
    const { fleet } = s.boats;
    const [x, y] = [fleet.x[b], fleet.y[b]];
    let fight = this.list.find((one) => one.war === war.id && Math.hypot(one.x - x, one.y - y) < NAVY.battle.near);
    if (!fight) {
      const first = s.wars.party(war, own)?.side === 0;
      const [ka, kb] = [s.kingdoms.get(own), s.kingdoms.get(other)];
      if (!ka || !kb) return;
      fight = { war: war.id, realms: first ? [own, other] : [other, own], names: first ? [ka.name, kb.name] : [kb.name, ka.name], since: s.tick, last: s.tick, x, y, ships: [] };
      this.list.push(fight);
      s.effects.sound('warhorn', x, y, 0.8, 0.8);
    }
    fight.last = s.tick;
    fight.x += (x - fight.x) * 0.1;
    fight.y += (y - fight.y) * 0.1;
    for (const ship of who(a, b)) {
      const handle = fleet.handle(ship);
      if (fight.ships.some((one) => one.handle === handle)) continue;
      const crew: number[] = [];
      for (let seat = 0; seat < Math.min(SAILING.seats, fleet.crew[ship]); seat++) {
        const i = mate(s, ship, seat);
        if (i >= 0) crew.push(s.animals.pool.handle(i));
      }
      fight.ships.push({ handle, kind: fleet.kind[ship], side: s.wars.party(war, realmOf(s, ship))?.side ?? 0, crew });
    }
  }

  /** Counts what is left once nobody shoots any more. */
  tick(s: Sim): void {
    for (let n = this.list.length - 1; n >= 0; n--) {
      const fight = this.list[n];
      if (s.tick - fight.last < QUIET) continue;
      this.list.splice(n, 1);
      this.close(s, fight);
    }
  }

  private close(s: Sim, { war, realms, names, ships, x, y }: SeaFight): void {
    const { fleet } = s.boats;
    const { pool } = s.animals;
    const sunk = [0, 0];
    const fallen = [0, 0];
    for (const { handle, kind, side, crew } of ships) {
      const b = fleet.resolve(handle);
      if (b < 0 || fleet.state[b] === AFLOAT.sink) {
        sunk[side]++;
        this.sunk++;
        s.wars.mark(realms[side === 0 ? 1 : 0], realms[side], 'battle', NAVY.score[BOATS[kind].key as BoatKey]);
      }
      for (const one of crew) {
        const i = pool.resolve(one);
        if (i < 0 || pool.state[i] === STATE.dead) fallen[side]++;
      }
    }
    for (const { handle, kind, side } of ships) {
      const b = fleet.resolve(handle);
      if (b >= 0 && kind === BOAT.warship) fleet.brought[b] += sunk[1 - side];
    }
    const ship = NAVY.losses.ship;
    const losses = fallen[0] + fallen[1] + (sunk[0] + sunk[1]) * ship;
    // A few arrows in the rigging are no battle.
    if (losses === 0) return;
    const won = fallen[0] + sunk[0] * ship <= fallen[1] + sunk[1] * ship ? 0 : 1;
    const lost = 1 - won;
    let near = '';
    let least = Infinity;
    for (const c of s.cities.list) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < least) [near, least] = [c.name, d];
    }
    s.events.emit('sea.battle', losses >= NAVY.losses.historic ? 3 : losses >= NAVY.losses.notable ? 2 : 1, {
      war, by: names[won], byId: realms[won], from: names[lost], fromId: realms[lost], place: near, ships: ships.length, sunk: sunk[lost], own: sunk[won], fallen: fallen[0] + fallen[1],
    }, x, y);
  }
}
