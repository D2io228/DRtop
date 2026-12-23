import { describe, expect, it } from 'vitest';
import { CROSSING, SPECIE, TICKS_PER_SECOND, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { FLAG, STATE } from '../src/sim/Creatures';
import { cross } from '../src/sim/Crossing';
import { live, run } from './worlds';

/** A meadow cut in two by a strait: the land in the west is 1, the land in the east 2. */
function strait(from: number, width: number): Sim {
  const s = live('meadow', { kind: 'grassland' });
  const { world } = s;
  world.landmassTiles.push(0);
  for (let i = 0; i < world.size; i++) {
    const x = i % world.w;
    if (x < from || world.landmass[i] <= 0) continue;
    if (x < from + width) {
      world.landmass[i] = 0;
      world.water[i] = WATER.ocean;
    } else world.landmass[i] = 2;
  }
  return s;
}

const landOf = (s: Sim, i: number): number => s.world.landmass[s.world.at(s.animals.pool.x[i], s.animals.pool.y[i])];

describe('swimming to another land', () => {
  it('takes a wolf across a strait and leaves it there in good health', () => {
    const s = strait(120, 14);
    const { pool } = s.animals;
    const wolf = s.animals.spawn(s, SPECIE.wolf, 112, 128);
    let swam = false;
    for (let k = 0; k < TICKS_PER_SECOND * 60 && landOf(s, wolf) !== 2; k++) {
      if (pool.state[wolf] < STATE.swim && (pool.flags[wolf] & FLAG.arrived) !== 0) pool.until[wolf] = 0;
      if (pool.state[wolf] < STATE.swim && k % 40 === 0) expect(cross(s, wolf, 160, 128, false)).toBe(true);
      s.step();
      swam ||= pool.state[wolf] === STATE.swim;
    }
    run(s, 20);
    expect(swam).toBe(true);
    expect(landOf(s, wolf)).toBe(2);
    expect(pool.flags[wolf] & FLAG.bound).toBe(0);
    expect(pool.health[wolf]).toBe(1);
  });

  it('is nothing for rabbits, nor within one land, nor across an ocean', () => {
    const s = strait(120, CROSSING.width + 30);
    const { animals } = s;
    const rabbit = animals.spawn(s, SPECIE.rabbit, 118, 128);
    const wolf = animals.spawn(s, SPECIE.wolf, 118, 128);
    expect(cross(s, rabbit, 215, 128, false)).toBe(false);
    expect(cross(s, wolf, 60, 128, false)).toBe(false);
    cross(s, wolf, 215, 128, false);
    expect(animals.pool.flags[wolf] & FLAG.bound).toBe(0);
    expect(animals.pool.state[wolf]).not.toBe(STATE.airborne);
  });

  it('is what a starving hunter does when all prey lives on the other side', () => {
    const s = strait(120, 10);
    const { animals } = s;
    for (let n = 0; n < 24; n++) animals.spawn(s, SPECIE.sheep, 140 + (n % 6), 126 + Math.floor(n / 6));
    const wolf = animals.spawn(s, SPECIE.wolf, 108, 128);
    animals.pool.hunger[wolf] = 0.7;
    for (let k = 0; k < TICKS_PER_SECOND * 60 && landOf(s, wolf) !== 2; k++) s.step();
    expect(landOf(s, wolf)).toBe(2);
  });
});

describe('a bear without berries, fish and prey', () => {
  it('lives on roots, but not well enough to have young', () => {
    const s = live('meadow', { kind: 'grassland' });
    const { animals } = s;
    const { pool } = animals;
    // Far from the sea, so that there is nothing to fish.
    const bear = animals.spawn(s, SPECIE.bear, 128, 128);
    pool.age[bear] = 5;
    pool.hunger[bear] = 0.9;
    s.world.fish.fill(0);
    s.world.berries.fill(0);
    let least = 1;
    for (let k = 0; k < TICKS_PER_SECOND * 60; k++) {
      s.step();
      least = Math.min(least, pool.hunger[bear]);
    }
    expect(pool.health[bear]).toBeGreaterThan(0.9);
    expect(pool.hunger[bear]).toBeLessThan(1);
    expect(least).toBeGreaterThan(0.7);
  });
});

describe('the last ones of a kind', () => {
  it('bear the sex that is missing', () => {
    const s = live('meadow', { kind: 'grassland' });
    const { animals } = s;
    const { pool } = animals;
    const mother = animals.spawn(s, SPECIE.bear, 128, 128);
    pool.flags[mother] |= FLAG.female;
    for (let n = 0; n < 3; n++) {
      const other = animals.spawn(s, SPECIE.bear, 132 + n, 128);
      pool.flags[other] |= FLAG.female;
    }
    animals.conceive(mother);
    s.step();
    let sons = 0;
    for (let i = 0; i < pool.count; i++) if (pool.alive[i] === 1 && pool.species[i] === SPECIE.bear && (pool.flags[i] & FLAG.female) === 0) sons++;
    expect(sons).toBeGreaterThan(0);
  });

  it('begin as pairs in every new world', () => {
    const { pool } = live('eden').animals;
    let females = 0;
    let all = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.species[i] !== SPECIE.wolf) continue;
      all++;
      females += pool.flags[i] & FLAG.female;
    }
    expect(Math.abs(all - 2 * females)).toBeLessThanOrEqual(1);
  });
});

describe('the smell of prey', () => {
  /** Twelve animals of a kind that stay where they are. */
  const herd = (s: Sim, species: number, x: number): void => {
    for (let n = 0; n < 12; n++) s.animals.spawn(s, species, x + (n % 4) * 0.4, 135 + (n >> 2) * 0.4);
  };
  const sniff = (s: Sim, species: number): number => {
    for (let n = 0; n < 12; n++) s.ecology.scent.census(s);
    const way = s.ecology.scent.trail(s, 104, 136, species);
    expect(way.far).toBeGreaterThan(0);
    return way.x;
  };

  it('does not lure hunters to a shore with the herd on the other side', () => {
    // Chunk 4 is mostly home, but its herd stands on the other land.
    const s = strait(146, 2);
    herd(s, SPECIE.sheep, 152);
    herd(s, SPECIE.rabbit, 56);
    expect(sniff(s, SPECIE.wolf)).toBeLessThan(0);
  });

  it('leads everyone to what they eat: rabbits are nothing for a bear', () => {
    const s = live('meadow', { kind: 'grassland' });
    herd(s, SPECIE.rabbit, 140);
    herd(s, SPECIE.deer, 56);
    expect(sniff(s, SPECIE.bear)).toBeLessThan(0);
    const near = live('meadow', { kind: 'grassland' });
    herd(near, SPECIE.rabbit, 140);
    expect(sniff(near, SPECIE.wolf)).toBeGreaterThan(0);
  });
});
