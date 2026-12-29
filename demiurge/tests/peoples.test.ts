import { describe, expect, it } from 'vitest';
import { personName } from '../src/civ/Naming';
import { FIRST_RACE, HARVEST, isPerson, KIND_COUNT, RACES, SPECIE, TICKS_PER_YEAR, UNDEAD } from '../src/engine/config';
import { describePerson } from '../src/inspect/person';
import { ACTION, FLAG, STATE } from '../src/sim/Creatures';
import { DEFS } from '../src/sim/Kinds';
import { HUNTS } from '../src/sim/Senses';
import type { Sim } from '../src/engine/Sim';
import { flat, live, meadow, run, town } from './worlds';

const HUMAN = FIRST_RACE;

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
    expect(DEFS.slice(FIRST_RACE).map((d) => d.key)).toEqual(['human', 'elf', 'dwarf', 'orc', 'undead']);
    // The dead are not one of the peoples.
    expect(isPerson(UNDEAD)).toBe(false);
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

  it('live twenty years off mild land alone', () => {
    const s = live('velmora');
    alone(s);
    const { x, y } = meadow(s, HARVEST.mild);
    const nomads = band(s, HUMAN, 6, x, y);
    // They never feel at home, so they never settle.
    for (let k = 0; k < 20 * TICKS_PER_YEAR; k++) {
      if (k % 20 === 0) for (const i of nomads) s.animals.pool.arrivedAt[i] = s.tick;
      s.step();
    }
    expect(s.cities.list.length).toBe(0);
    expect(s.ecology.counts[HUMAN]).toBe(6);
    const { pool } = s.animals;
    for (let i = 0; i < pool.count; i++) if (pool.alive[i] === 1) expect(pool.hunger[i]).toBeLessThan(0.95);
  }, 90_000);

  it('stand together against a wolf, and a lone child runs', () => {
    const s = live('velmora');
    alone(s);
    const { x, y } = meadow(s);
    const { pool } = s.animals;
    const men = band(s, FIRST_RACE + 3, 4, x, y);
    const wolf = s.animals.spawn(s, SPECIE.wolf, x + 3, y, 0);
    pool.hunger[wolf] = 0.95;
    pool.action[wolf] = ACTION.hunt;
    pool.target[wolf] = pool.handle(men[0]);
    pool.vx[wolf] = -4;
    s.animals.hash.rebuild(pool);
    expect(s.people.mind.consider(s, men[0])).toBe(ACTION.fight);
    pool.age[men[1]] = 5;
    expect(s.people.mind.consider(s, men[1])).toBe(ACTION.flee);
    run(s, 400);
    expect(s.animals.pool.state[wolf] === STATE.dead || s.animals.pool.alive[wolf] === 0 || pool.health[wolf] < 1).toBe(true);
  });

  it('run home from a beast, where the hearth keeps it away', () => {
    const s = flat();
    const c = town(s, 6, 128, 128);
    const { pool } = s.animals;
    const child = c.members[0];
    pool.age[child] = 5;
    pool.job[child] = 0;
    pool.x[child] = pool.prevX[child] = 128 + 17;
    pool.y[child] = pool.prevY[child] = 128;
    // It comes from the side: straight away from it would lead past the village.
    const wolf = s.animals.spawn(s, SPECIE.wolf, 128 + 17, 128 - 6, 0);
    pool.hunger[wolf] = 0.95;
    pool.action[wolf] = ACTION.hunt;
    pool.target[wolf] = pool.handle(child);
    s.animals.hash.rebuild(pool);
    let fled = 0;
    let gained = 0;
    for (let k = 0; k < 20 * 8; k++) {
      const before = Math.hypot(pool.x[child] - c.x, pool.y[child] - c.y);
      s.step();
      if (pool.state[child] !== STATE.flee) continue;
      fled++;
      gained += before - Math.hypot(pool.x[child] - c.x, pool.y[child] - c.y);
    }
    expect(fled).toBeGreaterThan(20);
    // Most of the flight brings the child closer to the fire.
    expect(gained / fled).toBeGreaterThan(0.08);
    expect(pool.state[child]).not.toBe(STATE.dead);
  });

  it('turn round and fight once the beast is upon them, even hurt and alone', () => {
    const s = live('Demiurge');
    alone(s);
    const { x, y } = meadow(s);
    const [i] = band(s, HUMAN, 1, x, y);
    const { pool } = s.animals;
    pool.health[i] = 0.35;
    const wolf = s.animals.spawn(s, SPECIE.wolf, x + 1, y, 0);
    pool.hunger[wolf] = 0.95;
    pool.action[wolf] = ACTION.hunt;
    pool.target[wolf] = pool.handle(i);
    s.animals.hash.rebuild(pool);
    s.people.mind.consider(s, i);
    expect(s.people.mind.scores[ACTION.fight]).toBeGreaterThan(0);
    expect(s.people.mind.scores[ACTION.flee]).toBe(0);
    pool.age[i] = 5;
    s.people.mind.consider(s, i);
    expect(s.people.mind.scores[ACTION.fight]).toBe(0);
    expect(s.people.mind.scores[ACTION.flee]).toBeGreaterThan(1);
  });

  it('burn, fall and drown like everybody else, and explain themselves', () => {
    const s = live('velmora');
    alone(s);
    const { x, y } = meadow(s);
    const [i] = band(s, HUMAN, 1, x, y);
    const { pool } = s.animals;
    const sections = describePerson(s, i, false).sections.map(({ label }) => label);
    expect(sections).toEqual(['Body', 'Mind', 'Needs and wishes', 'Memories', 'Character', 'Characteristics', 'Skills', 'Family', 'Friends and rivals', 'Life']);
    pool.flags[i] |= FLAG.burning;
    expect(s.people.mind.consider(s, i)).toBe(ACTION.flee);
    s.animals.kill(s, i, 'meteor');
    expect(s.ecology.counts[HUMAN]).toBe(0);
    expect(pool.food[i]).toBe(0);
    run(s, TICKS_PER_YEAR);
    expect(pool.alive[i]).toBe(0);
  });
});
