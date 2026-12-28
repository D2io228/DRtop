import { BIOME, DRAGON, GREAT_WAVE, METEOR, SHOCK, SLOPES, STAGE, TICKS_PER_SECOND } from '../engine/config';
import { wound } from '../dragon/Wounds';
import { wipeTraces } from '../civ/Traffic';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { hash01 } from '../engine/Rng';
import { STATE } from './Creatures';
import type { Blaze } from './Fire';
import { EARTH } from './Landslide';
import { glare } from '../physics/Shocks';
import { ejecta } from '../physics/Remains';
import { clearTree, isTall, uproot } from './Trees';

export interface Meteor {
  x: number;
  y: number;
  /** Radius of the crater. */
  radius: number;
  /** Ticks since it was called, and the ticks of the warning and of the flight. */
  age: number;
  readonly warning: number;
  readonly flight: number;
}

/** A crater that is opening, or smoking afterwards. */
interface Crater {
  x: number;
  y: number;
  radius: number;
  age: number;
  readonly carve: number;
  readonly smoke: number;
  tiles: Int32Array;
  from: Float32Array;
  to: Float32Array;
}

/** Meteors from the first warning to the last smoke (sections 5.5 and 7.5). */
export class Meteors implements System {
  readonly id = 'meteors';
  readonly every = 1;
  /** On their way. */
  readonly falling: Meteor[] = [];
  readonly craters: Crater[] = [];

  init(): void {
    this.falling.length = this.craters.length = 0;
  }

  /** `pace` is the speed of the game: the fall takes the same real time at any speed. */
  call(x: number, y: number, radius: number, pace: number): void {
    const ticks = (seconds: number): number => Math.max(2, Math.round(seconds * TICKS_PER_SECOND * pace));
    this.falling.push({ x, y, radius, age: 0, warning: ticks(METEOR.warning), flight: ticks(METEOR.flight) });
  }

  tick(s: Sim): void {
    for (let k = this.falling.length - 1; k >= 0; k--) {
      const meteor = this.falling[k];
      // In a paused world it is heard only once it moves.
      if (meteor.age === 0) s.effects.sound('whistle', meteor.x, meteor.y, 0.8 + meteor.radius / 20);
      if (++meteor.age < meteor.warning + meteor.flight) continue;
      this.falling.splice(k, 1);
      this.impact(s, meteor);
    }
    for (let k = this.craters.length - 1; k >= 0; k--) {
      const crater = this.craters[k];
      if (++crater.age <= crater.carve) this.open(s, crater);
      else if (crater.age > crater.carve + crater.smoke) this.craters.splice(k, 1);
      else this.smolder(s, crater);
    }
  }

  private impact(s: Sim, meteor: Meteor): void {
    const { x, y, radius } = meteor;
    const { effects } = s;
    const force = (radius - METEOR.base) / (METEOR.max - METEOR.base);
    const mix = ([low, high]: readonly [number, number]): number => low + (high - low) * Math.min(1, Math.max(0, force));
    const deep = s.world.isDeep(s.world.at(x, y));
    effects.flash(1, x, y);
    effects.hitStop(mix(METEOR.stopMs), x, y);
    effects.shake(mix(METEOR.trauma), x, y);
    effects.sound('boom', x, y, 0.8 + force * 0.5, 1.15 - force * 0.35);
    effects.blast(x, y, radius * METEOR.blast);
    effects.sway(x, y, radius * METEOR.blast);
    effects.scatterBirds(x, y, radius * 5);
    effects.burst('fireball', x, y, 0.6 + force, 0.3);
    effects.burst('dustRing', x, y, 1 + force);
    const rocks = 4 + Math.round(radius * 1.6);
    for (let k = 0; k < rocks; k++) {
      const a = s.rng.range(0, Math.PI * 2);
      const v = s.rng.range(2, 5 + radius);
      const r = s.rng.float() * radius * 0.8;
      effects.burst(deep ? 'splash' : 'debris', x + Math.cos(a) * r, y + Math.sin(a) * r, 1, 0.2, Math.cos(a) * v, Math.sin(a) * v);
    }
    if (deep) s.greatWaves.rise(s, x, y, Math.min(1, Math.max(0, force)) * GREAT_WAVE.star, 'star', s.rng.range(0, Math.PI));
    // First the fire, while there is still something to burn; the ground gives way after that.
    this.kindle(s, meteor);
    glare(s, x, y, radius);
    this.fell(s, meteor);
    s.buildings.blast(s, x, y, radius, radius * METEOR.blast);
    s.boats.blast(s, x, y, radius, radius * METEOR.blast);
    s.sieges.blast(s, x, y, radius * METEOR.blast * 0.6);
    s.things.shove(s, x, y, radius * METEOR.blast, 14 + radius * 1.5);
    ejecta(s, x, y, radius);
    const killed = this.strikeAnimals(s, meteor);
    const d = s.dragons.near(x, y, radius * METEOR.blast, true);
    if (d) wound(s, d, DRAGON.star, -1);
    this.craters.push(this.dig(s, meteor, meteor.warning + meteor.flight));
    s.slopes.shock(s, x, y, radius * METEOR.blast * SLOPES.meteor.reach, SLOPES.meteor.push);
    s.shocks.start(s, x, y, radius * METEOR.blast, radius * SHOCK.reach);
    s.planet.veil.raise(s, radius);
    s.events.emit('meteor.impact', 3, { killed, radius: Math.round(radius) }, x, y);
  }

  /** Trunks near the center are torn out and fall away from it. */
  private fell(s: Sim, { x, y, radius }: Meteor): void {
    const { world } = s;
    const reach = radius * METEOR.blast * METEOR.uproot;
    for (let ty = Math.max(0, Math.floor(y - reach)); ty <= Math.min(world.h - 1, y + reach); ty++) {
      for (let tx = Math.max(0, Math.floor(x - reach)); tx <= Math.min(world.w - 1, x + reach); tx++) {
        const i = ty * world.w + tx;
        if (world.treeStage[i] === STAGE.none) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d > reach) continue;
        if (d > radius * 0.6 && isTall(world, i)) uproot(s, i, tx, ty, tx + 0.5 < x ? -1 : 1, 'blast');
        else clearTree(world, i);
      }
    }
  }

  /** Kills in the crater, throws everybody else away from it. Returns the number of dead. */
  private strikeAnimals(s: Sim, { x, y, radius }: Meteor): number {
    const { animals, bodies } = s;
    const { pool } = animals;
    const blast = radius * METEOR.blast;
    let killed = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.held) continue;
      const dx = pool.x[i] - x;
      const dy = pool.y[i] - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > blast) continue;
      const alive = pool.state[i] !== STATE.dead;
      if (d < radius) animals.kill(s, i, 'meteor');
      else animals.hurt(s, i, METEOR.hurt * (1 - (d - radius) / (blast - radius)) ** 2, 'meteor');
      if (alive && pool.state[i] === STATE.dead) killed++;
      if (pool.alive[i] === 0) continue;
      const push = METEOR.impulse * (1 - d / blast) ** 2;
      const away = Math.max(0.3, d);
      bodies.launch(s, i, (dx / away) * push, (dy / away) * push, METEOR.lift * push);
    }
    return killed;
  }

  /** Plans the crater: a bowl with a rocky, uneven rim. The land follows within a moment. */
  private dig(s: Sim, { x, y, radius }: Meteor, flightTicks: number): Crater {
    const { world, land } = s;
    const reach = Math.ceil(radius * METEOR.ejecta) + 1;
    const tiles: number[] = [];
    const to: number[] = [];
    const depth = METEOR.depth * radius;
    for (let ty = Math.max(0, Math.floor(y - reach)); ty <= Math.min(world.h - 1, y + reach); ty++) {
      for (let tx = Math.max(0, Math.floor(x - reach)); tx <= Math.min(world.w - 1, x + reach); tx++) {
        const rough = (hash01(tx, ty, 829) - 0.5) * 0.14;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y) / radius + rough;
        if (d > METEOR.ejecta) continue;
        const i = ty * world.w + tx;
        const deep = world.isDeep(i);
        if (d < METEOR.rimEdge) {
          const rim = Math.sin((Math.PI * Math.max(0, d - 0.86)) / (METEOR.rimEdge - 0.86)) * depth * METEOR.rim;
          tiles.push(i);
          to.push(world.height[i] - (d < 1 ? depth * (1 - d * d) : 0) + rim * (0.7 + 6 * Math.abs(rough)));
          if (!deep) land.paint(i, BIOME.crater);
          wipeTraces(s, i);
        }
        if (deep) continue;
        world.grass[i] = d < METEOR.rimEdge ? 0 : world.grass[i] * Math.min(1, (d - METEOR.rimEdge) * 1.2);
        // Ash and scorched earth thin out in streaks.
        const streak = hash01(Math.round(Math.atan2(ty + 0.5 - y, tx + 0.5 - x) * 9), 0, 839);
        if (d < METEOR.rimEdge + (METEOR.ejecta - METEOR.rimEdge) * streak) world.scorch[i] = Math.max(world.scorch[i], 235 - d * 70);
        world.touch(i);
      }
    }
    const pace = flightTicks / (METEOR.warning + METEOR.flight);
    return {
      x, y, radius, age: 0,
      carve: Math.max(2, Math.round(METEOR.carve * pace)),
      smoke: Math.round(METEOR.aftermath * pace),
      tiles: Int32Array.from(tiles),
      from: Float32Array.from(tiles, (i) => world.height[i]),
      to: Float32Array.from(to),
    };
  }

  private open({ land }: Sim, { age, carve, tiles, from, to }: Crater): void {
    const t = 1 - (1 - age / carve) ** 2;
    for (let k = 0; k < tiles.length; k++) land.shape(tiles[k], from[k] + (to[k] - from[k]) * t, EARTH.rock);
  }

  /** A ring of fire around the rim. */
  private kindle(s: Sim, { x, y, radius }: Meteor): void {
    const { world, fire, rng } = s;
    const { from, to, chance } = METEOR.fire;
    const reach = Math.ceil(radius * to);
    let blaze: Blaze | undefined;
    for (let ty = Math.floor(y - reach); ty <= y + reach; ty++) {
      for (let tx = Math.floor(x - reach); tx <= x + reach; tx++) {
        if (!world.inside(tx, ty)) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y) / radius;
        const i = ty * world.w + tx;
        if (d < from || d > to || rng.float() > chance || fire.flammability(world, i) <= 0) continue;
        blaze ??= fire.open();
        fire.ignite(s, i, blaze);
      }
    }
  }

  /** Dust drifts away, embers glow, for a few seconds. */
  private smolder(s: Sim, { x, y, radius, age, carve, smoke }: Crater): void {
    const { effects, rng } = s;
    const left = 1 - (age - carve) / smoke;
    const every = Math.max(1, Math.round(smoke / 40));
    if (age % every !== 0) return;
    for (let k = 0; k < 1 + radius / 4; k++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.float()) * radius;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (s.world.isDeep(Math.max(0, s.world.at(px, py)))) effects.burst('steam', px, py, 1.5 * left);
      else {
        effects.burst('smoke', px, py, 1.2 * left);
        if (rng.float() < 0.4 * left) effects.burst('embers', px, py, 0.7);
      }
    }
  }
}
