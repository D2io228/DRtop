import { BODY, CROP, LAVA, LOOSE, SEA, secondsToTicks, TICKS_PER_SECOND, VOLCANO } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { STATE } from './Creatures';
import type { Toll } from './Toll';
import type { Volcano } from './Volcanoes';

/** A lump of glowing rock on its way through the air. */
export interface Bomb {
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  readonly vx: number;
  readonly vy: number;
  vz: number;
  /** Radius in tiles. */
  readonly size: number;
}

/** A piece of the ash cloud. It rises over the crater, then the wind takes it. */
export interface Puff {
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  /** Height at which it stops rising, and its full radius. */
  readonly top: number;
  readonly size: number;
  age: number;
  readonly life: number;
  /** Picture and place in the crowd. */
  readonly seed: number;
}

const DT = 1 / TICKS_PER_SECOND;
/** Ticks for which lava goes on running after the last pulse. */
const AFTER = secondsToTicks(VOLCANO.cooldown);
/** The wind around the puff that is moved. */
const draft: Push = { x: 0, y: 0 };
const mix = ([low, high]: readonly [number, number], t: number): number => low + (high - low) * t;

/** One eruption: pulses of lava, bombs, and the ash that drifts away with the wind. */
export class Eruption {
  readonly bombs: Bomb[] = [];
  readonly puffs: Puff[] = [];
  /** Ticks since it began, and until it ends. */
  age = 0;
  readonly length: number;
  /** Tick of the last pulse, seen from its beginning; the fountain follows it. */
  pulse = 0;
  private next = 1;
  private readonly vent: number[] = [];
  private readonly rate: number;

  constructor(
    readonly volcano: Volcano,
    { world }: Sim,
    private readonly share: number,
    readonly toll: Toll,
  ) {
    this.length = Math.round(secondsToTicks(mix(VOLCANO.erupt, volcano.size)) * (0.5 + 0.5 * share));
    const { x, y, crater, radius } = volcano;
    const r = Math.max(0.8, crater * 0.7);
    for (let ty = Math.floor(y - r); ty <= y + r; ty++) {
      for (let tx = Math.floor(x - r); tx <= x + r; tx++) if (world.inside(tx, ty) && Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= r) this.vent.push(ty * world.w + tx);
    }
    this.rate = (VOLCANO.lava * radius * radius * share * LAVA.every) / this.length / Math.max(1, this.vent.length);
  }

  get erupting(): boolean {
    return this.age < this.length;
  }

  /** Whoever dies now still dies of this eruption. */
  get open(): boolean {
    return this.age < this.length + AFTER;
  }

  /** Nothing of it is left in the air. */
  get over(): boolean {
    return !this.open && this.puffs.length === 0 && this.bombs.length === 0;
  }

  /** 0..1: how high the fountain stands right now. */
  get power(): number {
    if (!this.erupting) return 0;
    const surge = Math.exp(-(this.age - this.pulse) / (TICKS_PER_SECOND * 1.1));
    return Math.min(1, this.age / 20, (this.length - this.age) / 60) * (0.3 + 0.7 * surge);
  }

  tick(s: Sim): void {
    this.age++;
    if (this.erupting) {
      if (this.age >= this.next) this.burst(s);
      if (this.age % 2 === 0) this.flow(s);
      if (this.age % VOLCANO.puffEvery === 0 && this.puffs.length < VOLCANO.puff.most) this.puff(s);
      if (this.age % (TICKS_PER_SECOND * 2) === 0) s.effects.sound('magma', this.volcano.x, this.volcano.y, 0.9);
    }
    for (let k = this.bombs.length - 1; k >= 0; k--) if (this.fly(s, this.bombs[k])) this.bombs.splice(k, 1);
    if (this.puffs.length > 0) this.drift(s);
  }

  /** The crater fills; after a pulse it brims over. */
  private flow(s: Sim): void {
    const amount = this.rate * 1.35 * (0.35 + this.power);
    for (const i of this.vent) s.lava.pour(s, i, amount, 1, this.volcano.id);
  }

  private burst(s: Sim): void {
    const { effects, rng } = s;
    const { x, y, size, crater, radius } = this.volcano;
    const first = this.age === 1;
    const might = first ? 1 : rng.range(0.35, 1);
    this.pulse = this.age;
    this.next = this.age + secondsToTicks(rng.range(VOLCANO.pulse[0], VOLCANO.pulse[1]));
    effects.shake(mix(VOLCANO.trauma, size) * (first ? 1.5 : might), x, y);
    effects.sound('eruption', x, y, (0.65 + size * 0.45) * (first ? 1.2 : 0.55 + might * 0.45), 1.15 - size * 0.3 - might * 0.1);
    effects.burst('fireball', x, y, 0.5 + size * 0.5 + might * 0.4, 0.6);
    effects.burst('sparks', x, y, 2 + size * 3, 1);
    if (first) {
      effects.flash(0.9, x, y);
      effects.blast(x, y, radius * 1.8);
      effects.sway(x, y, radius * 4);
      effects.scatterBirds(x, y, radius * 6);
    }
    const n = Math.round(mix(VOLCANO.bombs, size) * (0.5 + might * 0.7) * (0.5 + 0.5 * this.share));
    for (let k = 0; k < n; k++) this.toss(s, crater, might);
  }

  /** Aims at a place on the slopes or beyond, and finds the arc that leads there. */
  private toss(s: Sim, crater: number, might: number): void {
    const { rng } = s;
    const { x, y, radius } = this.volcano;
    const a = rng.range(0, Math.PI * 2);
    const far = radius * rng.range(VOLCANO.bomb.reach[0], VOLCANO.bomb.reach[1]) * (0.65 + 0.35 * might);
    const vz = rng.range(VOLCANO.bomb.up[0], VOLCANO.bomb.up[1]);
    const time = (2 * vz) / BODY.gravity;
    const from = rng.float() * crater * 0.4;
    const px = x + Math.cos(a) * from;
    const py = y + Math.sin(a) * from;
    this.bombs.push({ x: px, y: py, z: 0.4, prevX: px, prevY: py, prevZ: 0.4, vx: (Math.cos(a) * far) / time, vy: (Math.sin(a) * far) / time, vz, size: rng.range(0.14, 0.34) + radius * 0.008 });
  }

  /** Returns true when it has landed. */
  private fly(s: Sim, bomb: Bomb): boolean {
    bomb.prevX = bomb.x;
    bomb.prevY = bomb.y;
    bomb.prevZ = bomb.z;
    bomb.vz -= BODY.gravity * DT;
    bomb.x += bomb.vx * DT;
    bomb.y += bomb.vy * DT;
    bomb.z += bomb.vz * DT;
    if (bomb.z > 0) return false;
    this.land(s, bomb);
    return true;
  }

  private land(s: Sim, { x, y, size, vx, vy }: Bomb): void {
    const { world, effects, fire, rng } = s;
    const i = world.at(x, y);
    if (i < 0) return;
    if (world.isDeep(i)) {
      effects.burst('splash', x, y, 1.6);
      effects.burst('boil', x, y, 1);
      effects.sound('hiss', x, y, 0.9, 0.9);
      return;
    }
    const { blast, harm, hurt, fire: kindles } = VOLCANO.bomb;
    effects.burst('debris', x, y, 1);
    effects.burst('sparks', x, y, 1, 0.2);
    effects.burst('smoke', x, y, 1);
    effects.sound('thud', x, y, 1.1, 0.8);
    effects.shake(0.08, x, y);
    for (let ty = Math.floor(y - blast); ty <= y + blast; ty++) {
      for (let tx = Math.floor(x - blast); tx <= x + blast; tx++) {
        const j = world.at(tx, ty);
        if (j < 0 || Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > blast) continue;
        const b = world.buildings[world.building[j]];
        if (b) this.toll.damage(s, b, (harm * rng.range(0.4, 1)) / (b.w * b.h), 'lava');
        if (rng.float() < kindles) fire.ignite(s, j);
        world.scorch[j] = Math.max(world.scorch[j], 170);
        world.touchGrass(j);
      }
    }
    // Some stay whole and roll on; the others break open, and a little lava runs out and sets.
    if (world.building[i] === 0 && rng.chance(LOOSE.rocks.volcano)) s.things.drop(s, 'boulder', x, y, 0.2, vx * 0.5, vy * 0.5, 3, { size: LOOSE.boulder[size > 0.33 ? 1 : 0], look: 1, source: 'eruption' });
    else if (world.building[i] === 0) s.lava.pour(s, i, 0.0016 + size * 0.004, 0.8, this.volcano.id);
    const { pool } = s.animals;
    for (let k = 0; k < pool.count; k++) {
      if (pool.alive[k] === 0 || pool.state[k] === STATE.dead || pool.state[k] === STATE.held) continue;
      const d = Math.hypot(pool.x[k] - x, pool.y[k] - y);
      if (d > blast) continue;
      this.toll.hurt(s, k, hurt * (1.35 - d / blast), 'lava');
      if (pool.alive[k] !== 0) s.bodies.launch(s, k, ((pool.x[k] - x) / Math.max(0.3, d)) * 5, ((pool.y[k] - y) / Math.max(0.3, d)) * 5, 5);
    }
  }

  private puff(s: Sim): void {
    const { rng } = s;
    const { x, y, crater, size } = this.volcano;
    const { height, life, size: sizes } = VOLCANO.puff;
    const a = rng.range(0, Math.PI * 2);
    const r = rng.float() * crater * 0.6;
    const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
    this.puffs.push({
      x: px, y: py, z: 0.5, prevX: px, prevY: py, prevZ: 0.5, top: mix(height, size) * rng.range(0.7, 1.15), size: mix(sizes, size) * rng.range(0.6, 1.1),
      age: 0, life: secondsToTicks(rng.range(life[0], life[1])), seed: rng.int(0, 1 << 16),
    });
  }

  private drift(s: Sim): void {
    const { wind, air } = s;
    const { rise, drift } = VOLCANO.puff;
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const puff = this.puffs[k];
      if (++puff.age >= puff.life) {
        this.puffs.splice(k, 1);
        continue;
      }
      puff.prevX = puff.x;
      puff.prevY = puff.y;
      puff.prevZ = puff.z;
      const high = puff.z / puff.top;
      puff.z += rise * (1.15 - high) * DT;
      // High up it is the wind of the world that takes it, near the ground the one of the valley.
      const aloft = Math.min(1, high) * 0.6;
      air.at(puff.x, puff.y, draft);
      const vx = draft.x * (1 - aloft) + wind.x * wind.strength * aloft;
      const vy = draft.y * (1 - aloft) + wind.y * wind.strength * aloft;
      const force = Math.hypot(vx, vy);
      // The higher, the stronger it is; every puff goes its own way a little.
      const speed = force > 0 ? (mix(drift, force) * (0.15 + high) * DT) / force : 0;
      const stray = ((puff.seed & 255) / 255 - 0.5) * 0.7;
      puff.x += (vx - vy * stray) * speed;
      puff.y += (vy + vx * stray) * speed;
      if (high > 0.55 && (puff.age + k) % VOLCANO.fall.every === 0) this.snow(s, puff);
    }
  }

  /** Grey flakes sink onto the land: bad for the harvest, good for the soil. */
  private snow(s: Sim, puff: Puff): void {
    const { world, rng } = s;
    const { tiles, ash, most } = VOLCANO.fall;
    const spread = puff.size * 1.5;
    const left = 1 - puff.age / puff.life;
    for (let n = 0; n < tiles; n++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.float()) * spread;
      const i = world.at(puff.x + Math.cos(a) * r, puff.y + Math.sin(a) * r);
      if (i < 0 || world.isDeep(i) || world.height[i] < SEA || world.lava[i] !== 0 || world.fire[i] !== 0 || world.building[i] !== 0) continue;
      const before = world.ash[i];
      if (before >= most) continue;
      world.ash[i] = Math.min(most, before + ash * (0.4 + left));
      world.grass[i] *= 0.88;
      world.fertility[i] = Math.min(1, world.fertility[i] + 0.012);
      if (world.crop[i] > CROP.tilled && rng.float() < VOLCANO.smother) world.crop[i] = CROP.tilled;
      if (before >> 5 !== world.ash[i] >> 5) world.touchGrass(i);
    }
  }
}
