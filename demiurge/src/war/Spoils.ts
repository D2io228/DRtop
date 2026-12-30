import { manner } from '../culture/Customs';
import { BUILDING, isPerson, JOB, KNOWLEDGE, LEARNING, LESSON, SIEGE } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { take, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { learn } from '../civ/Knowledge';
import { prize } from '../civ/Plunder';
import { dropWork } from '../civ/Work';
import { because } from '../realm/Because';
import { opinionOf, sumOf, type Reason } from '../realm/Opinions';
import { swayOf } from '../realm/Rulers';
import type { War } from '../realm/Wars';
import { STATE } from '../sim/Creatures';
import { STAND, type Building } from '../world/Building';
import { shout, type Army } from './Army';
import type { Siege } from './Siege';
import { honorBody } from '../folk/Deeds';

export type FateKey = keyof typeof SIEGE.fate;

/** What speaks for burning a city down instead of keeping it, in points. From 0 on it burns. */
export function weighFate(s: Sim, k: Kingdom, c: City, wanted: boolean): Array<Reason<FateKey>> {
  const { fate } = SIEGE;
  const owner = s.kingdoms.get(c.realm);
  const seat = s.cities.get(k.capital);
  const list: Array<Reason<FateKey>> = [{ key: 'mercy', points: fate.mercy }];
  const add = (key: FateKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  if (owner) add('hatred', -Math.min(0, opinionOf(s, k, owner)) * fate.hatred);
  add('temper', swayOf(k, 'war') * fate.temper[1] - swayOf(k, 'mercy') * fate.temper[0]);
  if (seat) add('far', Math.max(0, Math.hypot(seat.x - c.x, seat.y - c.y) - fate.far[0]) * fate.far[1]);
  add('people', c.members.length * fate.people);
  if (c.rank === 0) add('small', fate.small);
  if (wanted) add('prize', fate.prize);
  if (k.race === c.race) add('kin', fate.kin);
  return list;
}

/** The same for an army before a city, with what the war is about. */
export function fateOf(s: Sim, army: Army, c: City): Array<Reason<FateKey>> {
  const k = s.kingdoms.get(army.kingdom);
  const war = s.wars.get(army.war);
  return k ? weighFate(s, k, c, war?.prize === c.id && s.wars.party(war, k.id)?.side === 0) : [];
}

/** The banner of the victors goes up on the plaza. */
export function capture(s: Sim, siege: Siege, army: Army, c: City): void {
  const { x, y } = c;
  const k = s.kingdoms.get(army.kingdom);
  const war = s.wars.get(army.war);
  const own = s.kingdoms.get(c.realm);
  if (!k || !war || !own) return;
  const general = s.animals.pool.resolve(army.general);
  siege.razed = false;
  siege.torches = 0;
  s.effects.burst('raise', x, y, 2.5, 1);
  s.effects.sound('fanfare', x, y, 0.8, 0.85);
  shout(s, 'cheer', army);
  if (s.wars.party(war, own.id)?.side === s.wars.party(war, k.id)?.side) {
    s.wars.hold(s, c, 0);
    if (general >= 0) honorBody(s, general, 'freed', c.name);
    s.events.emit('city.freed', 2, { war: war.id, siege: siege.id, city: c.id, name: c.name, by: k.name, byId: k.id }, x, y);
    return;
  }
  if (general >= 0) honorBody(s, general, 'city', c.name);
  const reasons = fateOf(s, army, c);
  siege.razed = sumOf(reasons) >= 0;
  siege.torches = Math.round((SIEGE.fires[0] + SIEGE.fires[1] * c.members.length) * manner(s, s.cities.get(k.capital), 'sack'));
  disarm(s, c);
  plunderBooks(s, k, c);
  if (siege.razed) s.wars.mark(k.id, own.id, 'razed');
  else s.wars.hold(s, c, k.id);
  s.events.emit(siege.razed ? 'city.razed' : 'city.captured', 3, { war: war.id, siege: siege.id, city: c.id, name: c.name, from: own.name, fromId: own.id, by: k.name, byId: k.id, people: c.members.length, because: because(reasons) }, x, y);
  escape(s, war, c, siege.razed ? 1 : SIEGE.refugees);
}

/** Nobody in a conquered city keeps a weapon. */
function disarm(s: Sim, c: City): void {
  const { pool } = s.animals;
  for (const i of c.members) if (pool.alive[i] === 1 && pool.city[i] === c.id && pool.job[i] === JOB.soldier && pool.army[i] === 0 && pool.raid[i] === 0) dropWork(s, i);
}

/** Whole households take what they can carry and run. */
function escape(s: Sim, war: War, c: City, share: number): void {
  const { pool } = s.animals;
  const party = c.members.filter(
    (i) =>
      pool.alive[i] === 1 && pool.city[i] === c.id && isPerson(pool.species[i]) && pool.state[i] <= STATE.indoors && pool.army[i] === 0 && pool.captive[i] === 0 && pool.raid[i] === 0 && pool.errand[i] === 0 && pool.boat[i] === 0 &&
      pool.trek[i] === 0 && pool.job[i] !== JOB.ruler && hash01(pool.home[i] || i, c.id, 7001) < share,
  );
  if (party.length === 0) return;
  const to = haven(s, c);
  s.treks.flee(s, c, party, to);
  s.events.emit('refugees.fled', 1, { war: war.id, from: c.name, fromId: c.id, people: party.length, to: to?.name ?? '', toId: to?.id ?? 0 }, c.x, c.y);
}

/** The nearest city that takes refugees in: an own one, one of friends, one of the same people. */
function haven(s: Sim, c: City): City | null {
  let best: City | null = null;
  let least = Infinity;
  for (const o of s.cities.list) {
    if (o === c || o.held !== 0 || o.members.length === 0 || s.sieges.of(o.id)) continue;
    const kin = o.realm === c.realm ? 1 : s.diplomacy.friends(o.realm, c.realm) ? 1.6 : o.race === c.race ? 2.2 : 0;
    if (kin === 0) continue;
    const d = s.routes.between(s, c, o) * kin;
    if (d < least) [best, least] = [o, d];
  }
  return best;
}

/** What one soldier carries away from a city. */
export function bagFrom(s: Sim, i: number, c: City): void {
  const { pool } = s.animals;
  const good = prize(c, false);
  if (good < 0) return;
  const amount = take(c, good, Math.min(SIEGE.bag, (c.stock[good] * (1 - SIEGE.leaves)) / 3));
  if (amount < 0.5) return;
  pool.carry[i] = good;
  pool.load[i] = amount;
}

/** Sets a house on fire, wherever it can burn. */
export function torch(s: Sim, b: Building): void {
  s.buildings.eachTile(s.world, b, (i) => {
    if (s.rng.float() < 0.6) s.fire.ignite(s, i);
  });
  s.effects.burst('dust', b.x + b.w / 2, b.y + b.h, 0.8);
}

/** Nothing is left of a city that was burnt down. */
export function level(s: Sim, c: City): void {
  for (const b of [...c.buildings]) if (b.stand !== STAND.ruin) s.buildings.damage(s, b, 1e3, 'fire');
  for (const b of [...c.walls]) if (b.stand !== STAND.ruin && hash01(b.x, b.y, 7013) < 0.6) s.buildings.damage(s, b, 1e3, 'fire');
  c.ring = null;
  c.stock.fill(0);
}

/** The books of a town belong to whoever takes it. */
function plunderBooks(s: Sim, k: Kingdom, c: City): void {
  if (c.buildings.some((b) => b.type === BUILDING.library && b.stand === STAND.whole)) learn(s, k, LESSON.contact, LEARNING.books * KNOWLEDGE.study * (0.5 + c.letters));
}
