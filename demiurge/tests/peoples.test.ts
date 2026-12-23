import { describe, expect, it } from 'vitest';
import { personName } from '../src/civ/Naming';
import { FIRST_RACE, isPerson, KIND_COUNT, RACES, SPECIE, TICKS_PER_YEAR } from '../src/engine/config';
import { describePerson } from '../src/inspect/person';
import { ACTION, FLAG, STATE } from '../src/sim/Creatures';
import { passable } from '../src/sim/Ground';
import { DEFS } from '../src/sim/Kinds';
import { HUNTS } from '../src/sim/Senses';
import type { Sim } from '../src/engine/Sim';
import { live, run } from './worlds';

const HUMAN = FIRST_RACE;

/** A meadow with room around it, as x and y. */
function meadow(s: Sim): { x: number; y: number } {
  const { world } = s;
  const { w } = world;
  for (let i = w * 20; i < world.size - w * 20; i++) {
    if (i % w < 20 || i % w > w - 20) continue;
    let open = true;
    for (let d = -6; d <= 6 && open; d += 3) open = passable(world, i + d, false) && passable(world, i + d * w, false) && world.grass[i + d] > 90;
    if (open) return { x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 };
  }
  throw new Error('no meadow');
}

function band(s: Sim, kind: number, n: number, x: number, y: number): number[] {
  return Array.from({ length: n }, (_, k) => {
    const i = s.animals.spawn(s, kind, x + (k % 3), y + Math.floor(k / 3), 0);
    s.animals.pool.age[i] = 20;
    return i;
  });
}

const alone = (s: Sim): void => {
  for (let k = 0; k < FIRST_RACE; k++) s.animals.eraseAll(s, k);
};

describe('the four races', () => {
  it('are kinds of creatures like the animals', () => {
    expect(DEFS).toHaveLength(KIND_COUNT);
    expect(DEFS.slice(FIRST_RACE).map((d) => d.key)).toEqual(['human', 'elf', 'dwarf', 'orc']);
    expect(isPerson(SPECIE.fish)).toBe(false);
    expect(isPerson(HUMAN)).toBe(true);
    // Game is shy of people, and only wolves and bears dare to attack them.
    expect(HUNTS[HUMAN * KIND_COUNT + SPECIE.deer]).toBe(1);
    expect(HUNTS[SPECIE.wolf * KIND_COUNT + HUMAN]).toBe(1);
    expect(HUNTS[SPECIE.sheep * KIND_COUNT + HUMAN]).toBe(0);
  });

  it('speak languages of their own', () => {
    const s = live('Demiurge');
    const { x, y } = meadow(s);
    const names = RACES.map((_, k) => band(s, FIRST_RACE + k, 6, x, y).map((i) => personName(s, i)));
    for (const list of names) expect(new Set(list).size).toBeGreaterThan(3);
    const [i] = band(s, HUMAN, 1, x, y);
    expect(personName(s, i)).toBe(personName(s, i));
  });

  it('live twenty years off the land alone', () => {
    const s = live('velmora');
    alone(s);
    const { x, y } = meadow(s);
    band(s, HUMAN, 6, x, y);
    run(s, 20 * TICKS_PER_YEAR);
    expect(s.ecology.counts[HUMAN]).toBe(6);
    const { pool } = s.animals;
    for (let i = 0; i < pool.count; i++) if (pool.alive[i] === 1) expect(pool.hunger[i]).toBeLessThan(0.95);
  }, 30000);

  it('stand together against a wolf, and a lone child runs', () => {
    const s = live('velmora');
    alone(s);
    const { x, y } = meadow(s);
    const { pool } = s.animals;
    const men = band(s, FIRST_RACE + 3, 4, x, y);
    const wolf = s.animals.spawn(s, SPECIE.wolf, x + 3, y, 0);
    pool.hunger[wolf] = 0.95;
    pool.action[wolf] = ACTION.hunt;
    pool.vx[wolf] = -4;
    s.animals.hash.rebuild(pool);
    expect(s.people.mind.consider(s, men[0])).toBe(ACTION.fight);
    pool.age[men[1]] = 5;
    expect(s.people.mind.consider(s, men[1])).toBe(ACTION.flee);
    run(s, 400);
    expect(s.animals.pool.state[wolf] === STATE.dead || s.animals.pool.alive[wolf] === 0 || pool.health[wolf] < 1).toBe(true);
  });

  it('burn, fall and drown like everybody else, and explain themselves', () => {
    const s = live('velmora');
    alone(s);
    const { x, y } = meadow(s);
    const [i] = band(s, HUMAN, 1, x, y);
    const { pool } = s.animals;
    const sections = describePerson(s, i, false).sections.map(({ label }) => label);
    expect(sections).toEqual(['Body', 'Mind', 'Life']);
    pool.flags[i] |= FLAG.burning;
    expect(s.people.mind.consider(s, i)).toBe(ACTION.flee);
    s.animals.kill(s, i, 'meteor');
    expect(s.ecology.counts[HUMAN]).toBe(0);
    expect(pool.food[i]).toBe(0);
    run(s, TICKS_PER_YEAR);
    expect(pool.alive[i]).toBe(0);
  });
});
