import { DRAGON, GOOD, TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { personName } from '../civ/Naming';
import { STATE } from '../sim/Creatures';
import { isAlive, isFlying, MOOD, type Dragon } from './Dragon';
import { honor, honorBody } from '../folk/Deeds';
import { lives } from '../folk/Person';

const DT = 1 / TICKS_PER_SECOND;

/** `share` of its full health. `by` is the slot of who did it, or -1 for the sky. */
export function wound(s: Sim, d: Dragon, share: number, by: number): void {
  if (!isAlive(d)) return;
  const { pool } = s.animals;
  const { effects, rng } = s;
  d.health -= share;
  if (s.tick - d.hurtAt > 12) {
    effects.burst('scales', d.x + rng.range(-0.8, 0.8), d.y, 1, d.z + 0.8);
    effects.sound('scales', d.x, d.y, 0.7, rng.range(0.9, 1.1));
  }
  d.hurtAt = s.tick;
  // Whoever hurts it in its sleep has its full attention.
  if (d.mood === MOOD.rest) {
    d.mood = MOOD.guard;
    d.moodAt = s.tick;
    d.until = s.tick + 100;
    d.fresh = d.health;
  }
  const city = by < 0 ? 0 : pool.city[by];
  if (city !== 0) d.wounds.set(city, (d.wounds.get(city) ?? 0) + share);
  if (by >= 0) d.foes.add(s.folk.of(s, by).id);
  if (d.health <= 0) slay(s, d, by);
}

/** The last blow. Out of the sky it falls first. */
function slay(s: Sim, d: Dragon, by: number): void {
  const { pool } = s.animals;
  const { effects } = s;
  d.health = 0;
  if (by >= 0) {
    pool.kills[by]++;
    d.slayer = personName(s, by);
    d.slayerId = s.folk.of(s, by).id;
    const realm = s.kingdoms.get(s.cities.get(pool.city[by])?.realm ?? 0);
    d.slayerRealm = realm?.name ?? '';
    d.slayerRealmId = realm?.id ?? 0;
    honorBody(s, by, 'dragon', d.name);
  }
  for (const id of d.foes) {
    const p = s.folk.get(id);
    if (p && lives(p) && (by < 0 || pool.who[by] !== id)) honor(s, p, 'stood', d.name);
  }
  effects.sound('roar', d.x, d.y, 1.3, 0.72);
  effects.hitStop(120, d.x, d.y);
  d.moodAt = s.tick;
  if (isFlying(d)) d.mood = MOOD.fall;
  else lie(s, d);
}

/** Head over heels, faster and faster. */
export function drop(s: Sim, d: Dragon): void {
  const time = (s.tick - d.moodAt) * DT;
  d.z = Math.max(0, d.z - (2 + time * 14) * DT);
  d.speed = Math.max(0, d.speed - 4 * DT);
  const x = d.x + Math.cos(d.dir) * d.speed * DT;
  const y = d.y + Math.sin(d.dir) * d.speed * DT;
  if (s.world.at(x, y) >= 0) [d.x, d.y] = [x, y];
  d.dir += 1.6 * DT;
  if (s.tick % 3 === 0) s.effects.burst('smoke', d.x, d.y, 0.6, d.z + 0.5);
  if (d.z === 0) lie(s, d);
}

/** On the ground, for good. */
function lie(s: Sim, d: Dragon): void {
  const { effects, animals, bodies, world } = s;
  const { pool } = animals;
  const { x, y } = d;
  const fell = d.mood === MOOD.fall;
  d.mood = MOOD.dead;
  d.moodAt = s.tick;
  d.z = d.speed = 0;
  effects.shake(fell ? 0.8 : 0.4, x, y);
  effects.sound('impact', x, y, fell ? 1 : 0.6, 0.8);
  if (world.water[world.at(x, y)] !== 0) effects.burst('splash', x, y, 3);
  else {
    effects.burst('dustRing', x, y, 2);
    effects.burst('collapse', x, y, 1.6, 0.3);
  }
  if (fell) {
    s.buildings.blast(s, x, y, 1.6, 3);
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.state[i] === STATE.held) continue;
      const [dx, dy] = [pool.x[i] - x, pool.y[i] - y];
      const far = Math.hypot(dx, dy);
      if (far > 3.4) continue;
      animals.hurt(s, i, 0.5 * (1 - far / 4), 'fall');
      if (pool.state[i] !== STATE.dead) bodies.launch(s, i, (dx / Math.max(0.3, far)) * 5, (dy / Math.max(0.3, far)) * 5, 6);
    }
  }
  // What it carried lies in the grass, and belongs to whoever is at home here.
  const owner = s.cities.get(world.owner[world.at(x, y)]);
  if (d.loot > 0 && owner) {
    owner.stock[GOOD.gold] += d.loot;
    effects.burst('gold', x, y, 2.4, 0.6);
  }
  d.loot = 0;
  s.events.emit('dragon.slain', 3, { dragon: d.id, name: d.name, slayer: d.slayer, person: d.slayerId, realm: d.slayerRealm, realmId: d.slayerRealmId, people: d.people, houses: d.houses }, x, y);
}

/** An arrow comes down at this place and height. Does it meet the dragon? */
export function pierced(s: Sim, id: number, x: number, y: number, z: number, harm: number, by: number): boolean {
  const d = s.dragons.get(id);
  if (!d || !isAlive(d) || Math.hypot(d.x - x, d.y - y) > DRAGON.body || Math.abs(d.z + 0.5 - z) > DRAGON.body) return false;
  wound(s, d, harm / DRAGON.health, by);
  return true;
}
