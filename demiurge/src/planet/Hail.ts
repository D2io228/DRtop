import { CROP, HAIL, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { SWIMS } from '../sim/Kinds';
import { STATE } from '../sim/Creatures';
import type { Front } from '../sim/Fronts';

/** A strip of hail below one thundercloud. */
export interface Shower {
  readonly front: Front;
  /** Where along the front it falls (-1..1), half its width in tiles, and the size of its stones in cm. */
  readonly side: number;
  readonly width: number;
  readonly size: number;
  readonly until: number;
  x: number;
  y: number;
  crops: number;
  roofs: number;
  hurt: number;
  city: number;
}

const RUN = HAIL.every;
const DT = RUN / TICKS_PER_SECOND;
/** Of so many creatures one is looked at per run. */
const SOME = 5;

/** Stones of ice that a strong warm updraft has carried up and down in a thundercloud until it could not hold them any longer. */
export class Hail implements System {
  readonly id = 'hail';
  readonly every = RUN;
  readonly list: Shower[] = [];
  private turn = 0;

  init(): void {
    this.list.length = this.turn = 0;
  }

  tick(s: Sim): void {
    this.turn = (this.turn + 1) % SOME;
    for (const f of s.weather.fronts) if (f.kind === 'storm' && !f.hailed && f.grown > 0.85) this.look(s, f);
    for (let k = this.list.length - 1; k >= 0; k--) {
      const shower = this.list[k];
      if (s.tick < shower.until && !shower.front.leaving) {
        this.follow(shower);
        this.fall(s, shower);
        continue;
      }
      this.list.splice(k, 1);
      this.tell(s, shower);
    }
  }

  /** Size of the stones that fall at a place now in cm, 0 = none. */
  sizeAt(x: number, y: number): number {
    for (const h of this.list) if (Math.hypot(h.x - x, h.y - y) < h.width) return h.size;
    return 0;
  }

  /** Once in the life of a thunderstorm it is settled whether it carries hail: when it has come over warm land. */
  private look(s: Sim, f: Front): void {
    const { world, rng, seasons } = s;
    const i = world.at(f.x, f.y);
    if (i < 0) return;
    f.hailed = true;
    const [cool, hot] = HAIL.warm;
    const warm = (seasons.airAt(world, i) + f.chill - cool) / (hot - cool);
    const [least, most] = HAIL.chance;
    if (warm <= 0 || rng.float() > least + (most - least) * Math.min(1, warm)) return;
    const size = Math.min(HAIL.most, HAIL.least - Math.log(1 - rng.float() * 0.999) * HAIL.mean * Math.min(1.4, 0.6 + warm * 0.6));
    this.begin(s, f, rng.range(-0.5, 0.5), size);
  }

  begin(s: Sim, front: Front, side: number, size: number): Shower {
    const { rng } = s;
    const shower: Shower = {
      front, side, size, width: rng.range(HAIL.width[0], HAIL.width[1]), until: s.tick + Math.round(rng.range(HAIL.seconds[0], HAIL.seconds[1]) * TICKS_PER_SECOND),
      x: 0, y: 0, crops: 0, roofs: 0, hurt: 0, city: 0,
    };
    front.hailed = true;
    this.follow(shower);
    this.list.push(shower);
    s.effects.sound('hail', shower.x, shower.y, Math.min(1, 0.4 + size / 8), Math.max(0.6, 1.3 - size * 0.08));
    return shower;
  }

  private follow(h: Shower): void {
    const { front: f, side } = h;
    const across = side * f.length;
    const along = -f.bow * side * side;
    h.x = f.x + along * f.cos - across * f.sin;
    h.y = f.y + along * f.sin + across * f.cos;
  }

  private fall(s: Sim, h: Shower): void {
    const { world, rng, effects, buildings } = s;
    const falls = h.width * h.width * Math.PI * HAIL.stones * DT * 8;
    for (let n = 0; n < falls; n++) {
      const a = rng.float() * Math.PI * 2;
      const r = Math.sqrt(rng.float()) * h.width;
      const x = h.x + Math.cos(a) * r;
      const y = h.y + Math.sin(a) * r;
      const i = world.at(x, y);
      if (i < 0) continue;
      effects.burst('hail', x, y, 0, Math.min(1.6, 0.7 + h.size * 0.12));
      if (world.owner[i] !== 0) h.city = world.owner[i];
      if (world.crop[i] >= CROP.sown && rng.float() < (h.size - HAIL.crop) * 0.4) {
        world.crop[i] = CROP.tilled;
        world.touch(i);
        h.crops++;
      }
      const house = h.size < HAIL.roof ? null : buildings.at(world, i);
      if (!house) continue;
      const before = house.health;
      buildings.damage(s, house, HAIL.harm * (h.size - HAIL.roof + 1), 'storm');
      if (before >= 0.8 && house.health < 0.8) h.roofs++;
    }
    if (rng.float() < 0.2) effects.sound('hail', h.x, h.y, Math.min(0.9, 0.3 + h.size / 9), Math.max(0.6, 1.3 - h.size * 0.08));
    if (h.size >= HAIL.bones) this.hit(s, h);
  }

  /** Whoever is out in it without a roof or a tree. */
  private hit(s: Sim, h: Shower): void {
    const { animals, world, rng } = s;
    const { pool } = animals;
    for (let i = this.turn; i < pool.count; i += SOME) {
      if (pool.alive[i] === 0 || Math.hypot(pool.x[i] - h.x, pool.y[i] - h.y) > h.width) continue;
      const state = pool.state[i];
      const tile = world.at(pool.x[i], pool.y[i]);
      if (SWIMS[pool.species[i]] === 1 || state === STATE.dead || state === STATE.indoors || state === STATE.held || tile < 0 || world.treeStage[tile] > 1 || rng.float() > 0.35) continue;
      pool.health[i] -= HAIL.bruise * (h.size - HAIL.bones + 1);
      pool.hurtAt[i] = s.tick;
      h.hurt++;
      if (pool.health[i] <= 0) animals.kill(s, i, 'crushed');
    }
  }

  private tell(s: Sim, { crops, roofs, size, city, x, y, hurt }: Shower): void {
    const { worth } = HAIL;
    const town = s.cities.get(city);
    if (!town || (crops < worth.crops && roofs < worth.roofs && size < worth.size)) return;
    s.events.emit('hail.fell', roofs >= worth.roofs ? 2 : 1, { name: town.name, city: town.id, size: Math.round(size), crops, roofs, hurt }, x, y);
  }
}
