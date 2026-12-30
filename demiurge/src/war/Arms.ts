import { ARM, ARMORY, BUILDING, GOOD, JOB, LORE, secondsToTicks, SHOT, SHOTS, SKILL, WEAPONS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { edgeIn } from '../folk/Skill';
import { STAND, type Building } from '../world/Building';
import type { Fighter } from './Levy';

const REST = secondsToTicks(WEAPONS.charge.rest);
export const LOAD_TICKS = secondsToTicks(WEAPONS.gun.every);

/** Does a town have an arsenal that stands? */
export const arsenalIn = (c: City): boolean => c.buildings.some((b) => b.type === BUILDING.arsenal && b.stand === STAND.whole);

/** The castle or the fortress of a town, or null. */
export const keepIn = (c: City): Building | null => c.buildings.find((b) => (b.type === BUILDING.castle || b.type === BUILDING.fortress) && b.stand === STAND.whole) ?? null;

/** What the age has to give, on top of blade and bow: horses from the stables of each town, pikes for those on foot, guns for some of the shooters. */
export function equip(s: Sim, k: Kingdom, base: City, band: readonly Fighter[], rides: boolean): void {
  const { pool } = s.animals;
  const armory = ARMORY[Math.min(k.ages[LORE.war], ARMORY.length - 1)];
  let riders = rides ? Math.round(band.length * armory.riders) : 0;
  let guns = Math.round(band.filter((one) => (one.arm & ARM.bow) !== 0).length * armory.guns);
  const shots = Math.round(WEAPONS.gun.shots * (arsenalIn(base) ? WEAPONS.arsenal.shots : 1));
  for (const one of band) {
    const { i, city } = one;
    if ((one.arm & ARM.bow) !== 0) {
      // A gun is made of the same iron as a sword: no weapons in store, no guns.
      if (guns <= 0 || city.stock[GOOD.weapons] < 0.5) continue;
      city.stock[GOOD.weapons] -= 0.3;
      guns--;
      one.arm |= ARM.gun;
      pool.powder[i] = shots;
    }
  }
  // Soldiers have the first choice of the horses, then those who have come from the fields.
  for (const levy of [0, ARM.levy]) {
    for (const one of band) {
      if (riders <= 0) break;
      const { stock } = one.city;
      if ((one.arm & ARM.levy) !== levy || (one.arm & (ARM.bow | ARM.horse)) !== 0 || stock[GOOD.horses] < 1) continue;
      riders--;
      stock[GOOD.horses]--;
      one.arm |= ARM.horse;
      pool.mount[one.i] = 1 + (pool.variant[one.i] % 3);
    }
  }
  let pikes = Math.round(band.length * armory.pikes);
  for (const one of band) {
    if (pikes <= 0) return;
    if ((one.arm & (ARM.bow | ARM.horse)) !== 0) continue;
    one.arm |= ARM.pike;
    pikes--;
  }
}

/** Is there dry powder in the pan? */
export function loaded(s: Sim, i: number): boolean {
  const { pool } = s.animals;
  return (pool.arm[i] & ARM.gun) !== 0 && pool.powder[i] > 0 && s.weather.rainAt(pool.x[i], pool.y[i]) < WEAPONS.gun.wet;
}

/** One shot from a gun: fire, smoke, and a ball that hardly anybody sees coming. */
export function shootGun(s: Sim, i: number, foe: number, harm: number): void {
  const { rng, effects } = s;
  const { pool } = s.animals;
  const { gun } = WEAPONS;
  const [dx, dy] = [pool.x[foe] - pool.x[i], pool.y[foe] - pool.y[i]];
  const d = Math.max(0.2, Math.hypot(dx, dy));
  const time = d / SHOTS[SHOT.ball].speed;
  let x = pool.x[foe] + pool.vx[foe] * time;
  let y = pool.y[foe] + pool.vy[foe] * time;
  if (rng.float() < Math.max(0, 0.4 * gun.astray - edgeIn(s, i, JOB.soldier) * SKILL.aim)) {
    const angle = rng.range(0, Math.PI * 2);
    const off = 0.8 + d * 0.18;
    x += Math.cos(angle) * off;
    y += Math.sin(angle) * off;
  }
  pool.powder[i]--;
  s.projectiles.fire(s, SHOT.ball, i, x, y, foe, harm * gun.force, 'slain');
  effects.burst('muzzle', pool.x[i] + (dx / d) * 0.5, pool.y[i] + (dy / d) * 0.5, 0.7, 0.8, (dx / d) * 1.6, (dy / d) * 1.6);
  effects.sound('musket', pool.x[i], pool.y[i], 0.8, rng.range(0.92, 1.08));
  // The noise alone takes the heart of those who have never heard it.
  const era = s.cities.get(pool.city[foe])?.ages[LORE.war] ?? 0;
  const army = s.armies.get(pool.army[foe]);
  if (army && ARMORY[Math.min(era, ARMORY.length - 1)].guns === 0) army.shaken += gun.frightens;
}

/** What horse and pike make of a blow: a rider who comes in at a run, a hedge that stops them. */
export function clashOf(s: Sim, i: number, foe: number): number {
  const { pool } = s.animals;
  const { charge } = WEAPONS;
  const [rides, foeRides] = [(pool.arm[i] & ARM.horse) !== 0 && pool.mount[i] !== 0, pool.mount[foe] !== 0 && pool.army[foe] !== 0];
  if (rides && s.tick - pool.breathAt[i] > REST) return (pool.arm[foe] & ARM.pike) !== 0 ? charge.hedge : charge.force;
  return foeRides && (pool.arm[i] & ARM.pike) !== 0 ? charge.stopped : 1;
}

/** What of a blow comes through the armor that their age can forge. */
export function armorOf(s: Sim, i: number): number {
  const { pool } = s.animals;
  if (pool.army[i] === 0) return 1;
  return ARMORY[Math.min(s.cities.get(pool.city[i])?.ages[LORE.metal] ?? 0, ARMORY.length - 1)].armor;
}

/** What an arrow of this age is worth. */
export const bowOf = (s: Sim, i: number): number => (s.animals.pool.army[i] === 0 ? 1 : ARMORY[Math.min(s.cities.get(s.animals.pool.city[i])?.ages[LORE.war] ?? 0, ARMORY.length - 1)].bows);

/** Riders, pikes and guns of an army, and the shots that are left in the bags. */
export function countArms(s: Sim, army: number): { riders: number; pikes: number; guns: number; shots: number } {
  const { pool } = s.animals;
  const all = { riders: 0, pikes: 0, guns: 0, shots: 0 };
  for (let i = 0; i < pool.count; i++) {
    if (pool.army[i] !== army || pool.alive[i] === 0) continue;
    if ((pool.arm[i] & ARM.horse) !== 0 && pool.mount[i] !== 0) all.riders++;
    if ((pool.arm[i] & ARM.pike) !== 0) all.pikes++;
    if ((pool.arm[i] & ARM.gun) !== 0) {
      all.guns++;
      all.shots += pool.powder[i];
    }
  }
  all.shots = all.guns > 0 ? Math.round(all.shots / all.guns) : 0;
  return all;
}
