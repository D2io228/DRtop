import { CYCLONE, REFERENCE_AREA, STORM_NAMES } from '../engine/config';
import { seasonIndexOf } from '../engine/Calendar';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Cause } from '../sim/Creatures';
import { smooth, type Front, type Swirl } from '../sim/Fronts';

const EVERY = 4;
/** Deaths a great storm has to answer for. */
const ITS_WORK: ReadonlySet<Cause> = new Set(['drowned', 'fall', 'lightning', 'cold', 'crushed', 'buried']);
const mix = ([from, to]: readonly [number, number], t: number): number => from + (to - from) * t;
/** Places around the eye where it feels what is below it: how many, and how many radii away. */
const FEELERS = 12;

/** Tiles from the eye to the strongest wind, and how strong that can get, for a brush of this size. */
export const radiusOf = (size: number): number => mix(CYCLONE.radius, (size - 1) / 19);
export const forceOf = (size: number): number => mix(CYCLONE.force, (size - 1) / 19);

/** What a great storm has done so far. */
export interface Tempest {
  houses: number;
  killed: number;
  people: number;
  boats: number;
}

/** A great storm: an eye, walls of cloud around it, a name and a way. */
export interface Cyclone {
  readonly id: number;
  readonly name: string;
  x: number;
  y: number;
  /** Tiles from the eye to the strongest wind, and that wind (1 = a full gale). */
  radius: number;
  force: number;
  /** 1 = its winds go clockwise on the map, -1 = the other way. */
  readonly spin: number;
  /** Direction it goes in, as an angle, and the place it is meant to pass, if a god has called it. */
  heading: number;
  goal: { readonly x: number; readonly y: number } | null;
  /** The strongest wind it could have, what it has gathered of it, and the strongest it ever was. */
  readonly most: number;
  power: number;
  peak: number;
  age: number;
  /** What feeds it or starves it right now: shares of warm sea and of land below it, 0..1. */
  warm: number;
  land: number;
  /** Its clouds are part of the weather. */
  readonly front: Front;
  readonly swirl: Swirl;
  /** The way behind it: x, y and force, again and again. */
  readonly track: number[];
  /** The city it went over last, and the one that suffered most. */
  landed: number;
  readonly suffered: Map<number, number>;
  readonly toll: Tempest;
}

/**
 * Great storms. A warm sea feeds them, land and cold water starve them; their clouds are fronts of
 * the weather that wind around an eye, and `Air` makes a whirl of the wind around everything in `list`.
 */
export class Cyclones implements System {
  readonly id = 'cyclones';
  readonly every = EVERY;
  readonly list: Cyclone[] = [];
  /** How many there have been. */
  born = 0;
  private readonly ground = { warm: 0, land: 0 };

  init(s: Sim): void {
    this.list.length = 0;
    this.born = 0;
    s.events.on('building.lost', ({ data, x, y }) => {
      if (this.list.length === 0 || data?.cause === 'erased' || data?.cause === 'time' || x === undefined || y === undefined) return;
      const c = this.over(x, y);
      if (!c) return;
      c.toll.houses++;
      this.hurt(c, Number(data?.city), 3);
    });
    s.events.on('boat.lost', ({ x, y }) => {
      const c = x === undefined || y === undefined ? null : this.over(x, y);
      if (c) c.toll.boats++;
    });
  }

  tick(s: Sim): void {
    if (s.tick % CYCLONE.natural.every < EVERY) this.nature(s);
    for (let k = this.list.length - 1; k >= 0; k--) {
      const c = this.list[k];
      this.go(s, c);
      this.feed(s, c);
      if (s.weather.fronts.includes(c.front)) continue;
      this.list.splice(k, 1);
      this.end(s, c);
    }
  }

  /** The great storm whose winds reach a place, or null; of two the closer one. */
  over(x: number, y: number): Cyclone | null {
    let best: Cyclone | null = null;
    let near: number = CYCLONE.harms;
    for (const c of this.list) {
      const r = Math.hypot(x - c.x, y - c.y) / c.radius;
      if (r >= near) continue;
      near = r;
      best = c;
    }
    return best;
  }

  /** Somebody died below its clouds, of its wind or its water. */
  mourn(x: number, y: number, cause: Cause, person: boolean, city: number): void {
    const c = ITS_WORK.has(cause) ? this.over(x, y) : null;
    if (!c) return;
    c.toll.killed++;
    if (!person) return;
    c.toll.people++;
    this.hurt(c, city, 1);
  }

  /** One gathers near a place and comes over it. `size` = that of the brush, 1..20. */
  call(s: Sim, x: number, y: number, size: number): Cyclone | null {
    if (this.list.length >= CYCLONE.most) return null;
    const [bx, by] = this.cradle(s, x, y);
    return this.gather(s, bx, by, size, Math.atan2(y - by, x - bx), { x, y });
  }

  /** The best place for one to be born that is meant to come over another place: warm sea, not too close and not too far. */
  private cradle({ world, weather, rng }: Sim, x: number, y: number): [x: number, y: number] {
    const [near, far] = CYCLONE.coming;
    const wind = Math.atan2(-weather.vy, -weather.vx);
    let best = -Infinity;
    let spot: [number, number] = [x, y];
    for (let k = 0; k < CYCLONE.places; k++) {
      const angle = wind + ((k % 10) / 10) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const away = near + (far - near) * ((Math.floor(k / 10) + rng.float()) / (CYCLONE.places / 10));
      const [bx, by] = [x + Math.cos(angle) * away, y + Math.sin(angle) * away];
      const i = world.at(bx, by);
      if (i < 0) continue;
      const score = (world.isDeep(i) ? 2 : 0) - away / far + Math.cos(angle - wind) * 0.4;
      if (score <= best) continue;
      best = score;
      spot = [bx, by];
    }
    return spot;
  }

  private gather(s: Sim, x: number, y: number, size: number, heading: number, goal: Cyclone['goal']): Cyclone {
    const { rng, weather, world } = s;
    const radius = radiusOf(size);
    const most = forceOf(size);
    // Seen from above they turn against the clock north of the equator, and with it south of it.
    const spin = y < world.h / 2 ? -1 : 1;
    const swirl: Swirl = { radius, spin, turn: rng.range(0, Math.PI * 2) };
    const id = ++this.born;
    const c: Cyclone = {
      id, name: STORM_NAMES[(s.world.params.seed.value + id * 7) % STORM_NAMES.length], x, y, radius, force: 0, spin, heading, goal, most, power: most * CYCLONE.newborn, peak: 0, age: 0, warm: 1, land: 0,
      front: weather.wind(s, x, y, swirl), swirl, track: [x, y, 0], landed: 0, suffered: new Map(), toll: { houses: 0, killed: 0, people: 0, boats: 0 },
    };
    this.list.push(c);
    s.effects.scatterBirds(x, y, radius * 2);
    s.events.emit('tempest.began', 2, { storm: c.name, size: Math.round(radius * 2) }, x, y);
    return c;
  }

  /** The wind of the world pushes it, and its own turning bends its way toward the nearer pole. */
  private go(s: Sim, c: Cyclone): void {
    const { weather, world } = s;
    const { front, swirl } = c;
    const since = Math.max(0, s.tick - weather.at);
    c.x = front.x + front.vx * since;
    c.y = front.y + front.vy * since;
    c.age += EVERY;
    if (c.goal) {
      const [dx, dy] = [c.goal.x - c.x, c.goal.y - c.y];
      c.heading = Math.atan2(dy, dx);
      if (dx * dx + dy * dy < c.radius * c.radius * 0.1) c.goal = null;
    } else c.heading += CYCLONE.bend * c.spin * EVERY;
    const pace = Math.max(1e-6, Math.hypot(weather.vx, weather.vy));
    const led = c.goal ? CYCLONE.led * 0.4 : CYCLONE.led;
    front.vx = CYCLONE.pace * (Math.cos(c.heading) * (1 - led) + (weather.vx / pace) * led);
    front.vy = CYCLONE.pace * (Math.sin(c.heading) * (1 - led) + (weather.vy / pace) * led);
    swirl.turn += CYCLONE.turning * Math.min(1.4, c.force) * EVERY;
    if (c.age % CYCLONE.track < EVERY) c.track.push(c.x, c.y, c.force);
    const beyond = c.radius * CYCLONE.reach * 0.6;
    if (c.x < -beyond || c.y < -beyond || c.x > world.w + beyond || c.y > world.h + beyond) front.leaving = true;
  }

  /** Warm water makes it stronger. Land and cold water take its strength. */
  private feed(s: Sim, c: Cyclone): void {
    const { ground } = this;
    this.feel(s, c.x, c.y, c.radius, ground);
    c.warm = ground.warm;
    c.land = ground.land;
    // One that was called does not die on its way.
    const feed = c.goal ? Math.max(0.85, ground.warm) : ground.warm;
    const target = c.most * feed;
    if (target > c.power) c.power += ((target - c.power) * EVERY) / CYCLONE.gains;
    else c.power -= (c.power - target) * EVERY * (ground.land / CYCLONE.starves + (1 - ground.land) / CYCLONE.cools);
    if (c.power < CYCLONE.least) c.front.leaving = true;
    c.force = c.power * smooth(c.front.grown);
    c.peak = Math.max(c.peak, c.force);
    this.land(s, c);
  }

  /** Warm sea, land and cold sea below a storm of this size at a place. */
  private feel({ world, seasons }: Sim, x: number, y: number, radius: number, out: { warm: number; land: number }): void {
    let [warm, land, n] = [0, 0, 0];
    for (let k = 0; k < FEELERS; k++) {
      const away = radius * (0.35 + 1.1 * (k / FEELERS));
      const i = world.at(x + Math.cos(k * 2.4) * away, y + Math.sin(k * 2.4) * away);
      if (i < 0) continue;
      n++;
      if (!world.isDeep(i)) land++;
      else warm += smooth((seasons.airAt(world, i) - CYCLONE.warmth[0]) / (CYCLONE.warmth[1] - CYCLONE.warmth[0]));
    }
    // Beyond the edge of the map there is open sea like the one before it.
    out.warm = n === 0 ? 0 : warm / n;
    out.land = n === 0 ? 0 : land / n;
  }

  /** It says so when the wall of its eye goes over a city. */
  private land(s: Sim, c: Cyclone): void {
    const i = s.world.at(c.x, c.y);
    if (i < 0) return;
    for (const city of s.cities.list) {
      if (city.id === c.landed || Math.hypot(city.x - c.x, city.y - c.y) > c.radius * 1.15) continue;
      c.landed = city.id;
      this.hurt(c, city.id, 0.5);
      s.events.emit('tempest.landed', c.force > 1 ? 2 : 1, { storm: c.name, name: city.name, city: city.id, force: Math.round(c.force * 100) }, city.x, city.y);
      return;
    }
  }

  private hurt(c: Cyclone, city: number, much: number): void {
    if (city > 0) c.suffered.set(city, (c.suffered.get(city) ?? 0) + much);
  }

  private end(s: Sim, c: Cyclone): void {
    let [worst, most] = [0, 0];
    for (const [id, much] of c.suffered) if (much > most && s.cities.get(id)) [worst, most] = [id, much];
    const town = s.cities.get(worst);
    const { houses, killed, people, boats } = c.toll;
    s.events.emit('tempest.over', houses + people > 0 ? 2 : 1, { storm: c.name, name: town?.name ?? '', city: town?.id ?? 0, houses, killed, people, boats, force: Math.round(c.peak * 100) }, town?.x ?? c.x, town?.y ?? c.y);
  }

  /** Late in summer one gathers by itself, where enough of the sea is warm. */
  private nature(s: Sim): void {
    const { rng, world } = s;
    const { natural } = CYCLONE;
    const season = natural.season[seasonIndexOf(s.tick)];
    if (season === 0 || this.list.length >= CYCLONE.most) return;
    if (!rng.chance((season * natural.every * Math.sqrt(world.size / REFERENCE_AREA)) / (natural.years * natural.ticks))) return;
    // It looks for warm water here and there: where there is little of it, it often finds none.
    const { ground } = this;
    let [x, y, n] = [0, 0, 0];
    do {
      if (n++ === natural.looks) return;
      x = rng.range(0, world.w);
      y = rng.range(0, world.h);
      this.feel(s, x, y, CYCLONE.radius[1], ground);
    } while (ground.warm < natural.warm);
    const heading = Math.atan2(world.h / 2 - y, world.w / 2 - x) + rng.range(-0.7, 0.7);
    this.gather(s, x, y, rng.int(natural.size[0], natural.size[1]), heading, null);
  }
}
