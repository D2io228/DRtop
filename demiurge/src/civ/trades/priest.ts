import { BUILDING, MISSION, RELATION, SERMON, secondsToTicks, TENET, THINK_EVERY } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import type { Sim } from '../../engine/Sim';
import { teaches, type Faith } from '../../faith/Faith';
import { weighSermon } from '../../faith/Persuasion';
import { honor } from '../../folk/Deeds';
import { shunned, turnedAway } from '../../plague/Quarantine';
import { because } from '../../realm/Because';
import { sumOf } from '../../realm/Opinions';
import { STATE } from '../../sim/Creatures';
import { leave } from '../../sim/Shelter';
import { STAND, type Building } from '../../world/Building';
import { doorX, doorY, type City } from '../City';
import { enter } from '../Home';
import { travelTo, WAY, walkTo } from '../Walk';
import { finish, provide, type Trade } from './trade';

/** Stages of a rite, kept in the lowest bits of `strokes`; the others count the sermons. */
export const RITE = { walk: 0, preach: 1, back: 2, pray: 3 } as const;
export const riteOf = (strokes: number): number => strokes & 3;
const LONG = SERMON.strokes * THINK_EVERY;
const PRAYS = secondsToTicks(MISSION.prays);

/** The temple of a city where somebody can pray, the greatest first, or null. */
export function templeOf(c: City): Building | null {
  let best: Building | null = null;
  for (const b of c.buildings) if (b.stand === STAND.whole && (b.type === BUILDING.cathedral || (b.type === BUILDING.temple && !best))) best = b;
  return best;
}
/** An order that lives in an abbey sends its people out, too. */
const sendersOf = (c: City): number => MISSION.from + (c.buildings.some((b) => b.type === BUILDING.monastery && b.stand === STAND.whole) ? MISSION.order : 0);

/** A city whose people have yet to hear the word, or null: large ones, near ones, those of the same blood and crown first. */
function missionFor(s: Sim, i: number, city: City, faith: Faith): City | null {
  const { pool } = s.animals;
  const { sent } = s.faiths;
  const won = (city.creeds.get(faith.id) ?? 0) / Math.max(1, city.members.length);
  const eager = MISSION.chance * (teaches(faith, 'word') ? TENET.word.missions : 1) * (won >= MISSION.won ? 1 : 0.2);
  if (s.rng.float() >= eager || pool.hunger[i] > 0.5 || pool.age[i] > pool.life[i] * 0.85) return null;
  let away = 0;
  for (const handle of sent.keys()) if (pool.city[pool.resolve(handle)] === city.id) away++;
  if (away >= sendersOf(city)) return null;
  let best: City | null = null;
  let most = 0;
  for (const o of s.cities.list) {
    if (o === city || o.held !== 0 || shunned(city, o)) continue;
    const heathens = o.members.length - (o.creeds.get(faith.id) ?? 0);
    const far = Math.hypot(o.x - city.x, o.y - city.y);
    if (heathens < 4 || far > MISSION.reach) continue;
    const kind = (o.race === faith.race ? 1 : 0.45) * (o.realm === city.realm ? 1.6 : s.diplomacy.relation(o.realm, city.realm) === RELATION.war ? 0.2 : 1);
    const points = (heathens / (15 + far)) * kind * s.rng.range(0.4, 1);
    if (points <= most || [...sent.values()].filter((id) => id === o.id).length >= MISSION.to || s.routes.between(s, city, o) > MISSION.reach) continue;
    most = points;
    best = o;
  }
  return best;
}

/** A sermon is over: who has been won? Returns how many. */
export function preach(s: Sim, i: number, c: City, faith: Faith): number {
  const { pool } = s.animals;
  const speaker = s.folk.of(s, i);
  let won = 0;
  for (const j of c.members) {
    if (j === i || pool.alive[j] === 0 || pool.state[j] === STATE.dead || pool.state[j] === STATE.sleep || Math.hypot(pool.x[j] - pool.x[i], pool.y[j] - pool.y[i]) > SERMON.reach) continue;
    const p = s.folk.of(s, j);
    if (p.faith === faith.id || s.faiths.isProphet(p)) continue;
    const reasons = weighSermon(s, faith, i, j, c);
    if (s.rng.float() * 100 >= Math.max(SERMON.least, Math.min(SERMON.top, sumOf(reasons)))) continue;
    s.faiths.convert(s, p, faith, 'sermon', speaker.id, reasons.slice(1).sort((a, b) => b.points - a.points)[0]?.key ?? 'word', because(reasons));
    honor(s, speaker, 'convert');
    s.effects.burst('insight', pool.x[j], pool.y[j], 0.4, 1.2);
    won++;
  }
  if (won > 0) s.faiths.version++;
  return won;
}

/** Speaks to the people on the plaza, at home or far away, and goes back to pray. */
export const priest: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    const faith = s.faiths.get(s.folk.of(s, i).faith);
    if (!faith) return false;
    const goal = missionFor(s, i, city, faith) ?? city;
    pool.spot[i] = goal.id;
    if (goal === city) return true;
    s.faiths.sent.set(pool.handle(i), goal.id);
    provide(s, i, city, s.routes.between(s, city, goal) * MISSION.ration, MISSION.haste);
    s.events.emit('mission.sent', 0, { from: city.id, to: goal.id, faith: faith.id }, pool.x[i], pool.y[i]);
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const faith = s.faiths.get(s.folk.of(s, i).faith);
    const goal = s.cities.get(pool.spot[i]);
    const count = pool.strokes[i] >> 2;
    const stage = goal && faith ? riteOf(pool.strokes[i]) : RITE.back;
    const next = (to: number, n = count): void => {
      pool.strokes[i] = (n << 2) | to;
      pool.tries[i] = 0;
    };
    switch (stage) {
      case RITE.walk: {
        if (!goal) return finish(s, i);
        if (goal !== city && turnedAway(s, i, goal)) return next(RITE.back);
        // Every sermon somewhere else around the plaza, so that all hear one.
        const angle = hash01(i, count, goal.id) * Math.PI * 2;
        const [x, y] = [goal.x + Math.cos(angle) * 2.6, goal.y + 1.4 + Math.sin(angle) * 1.8];
        const way = goal === city ? walkTo(s, i, x, y, 1.6) : travelTo(s, i, goal, x, y, 1.6, MISSION.haste);
        if (way === WAY.going) return;
        if (way === WAY.blocked) return next(RITE.back);
        pool.until[i] = s.tick + LONG;
        return next(RITE.preach);
      }
      case RITE.preach: {
        if (!goal || !faith) return next(RITE.back);
        const beat = Math.floor((pool.until[i] - s.tick) / THINK_EVERY);
        if (beat % 3 === 0) s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
        if (beat === SERMON.strokes - 2) s.effects.sound('sermon', pool.x[i], pool.y[i], 0.8);
        if (s.tick < pool.until[i]) return;
        preach(s, i, goal, faith);
        if (goal !== city && count + 1 < SERMON.stay) return next(RITE.walk, count + 1);
        s.faiths.sent.delete(pool.handle(i));
        return next(RITE.back);
      }
      case RITE.back: {
        s.faiths.sent.delete(pool.handle(i));
        const temple = templeOf(city);
        const [x, y] = temple ? [doorX(s.world, temple), doorY(s.world, temple)] : [city.x, city.y + 0.8];
        const way = travelTo(s, i, city, x, y, temple ? 0.5 : 2.5, MISSION.haste);
        if (way === WAY.going) return;
        if (way === WAY.blocked || !temple) return finish(s, i);
        enter(s, i, temple);
        pool.until[i] = s.tick + PRAYS;
        s.effects.sound('prayer', x, y, 0.7);
        return next(RITE.pray);
      }
      default: {
        const temple = s.world.buildings[pool.inside[i]];
        if (!temple) return finish(s, i);
        leave(s, i);
        pool.state[i] = STATE.work;
        s.effects.burst('insight', doorX(s.world, temple), temple.y + temple.h - 0.2, 0.5, 1.6);
        finish(s, i);
      }
    }
  },
};
