import { describe, expect, it } from 'vitest';
import { BUILDING, FIRST_RACE, GOOD, JOB, RACES, SOLDIER, STAGE, STEP, TICKS_PER_SEASON, TICKS_PER_YEAR, TREE, WAYS } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import { fight, reachOf } from '../src/civ/Combat';
import { partners } from '../src/civ/Commerce';
import { hostile, minds } from '../src/civ/Foes';
import { atOdds, forgive, resents, wrong } from '../src/civ/Grudges';
import type { Kingdom } from '../src/civ/Kingdoms';
import { bestTarget, prize } from '../src/civ/Plunder';
import { MARCH, type Raid } from '../src/civ/Raids';
import { demandOf, eraFor, goalOf, harvestOf } from '../src/civ/Supply';
import { woodcutter } from '../src/civ/trades/woodcutter';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { ACTION, STATE } from '../src/sim/Creatures';
import { DEFS } from '../src/sim/Kinds';
import { setTree } from '../src/sim/Trees';
import { build, flat, run, town } from './worlds';

const [HUMAN, ELF, DWARF, ORC] = [0, 1, 2, 3];
const realm = (s: Sim, c: City): Kingdom => s.kingdoms.get(c.realm) as Kingdom;

/** Two cities of two peoples, 34 tiles apart, with full larders. */
function pair(one: number, two: number): { s: Sim; a: City; b: City } {
  const s = flat();
  const a = town(s, 24, 90, 100, one);
  const b = town(s, 16, 124, 100, two);
  return { s, a, b };
}

/** Grown people of a city, without the ruler. */
const grown = (s: Sim, c: City): number[] => c.members.filter((i) => s.animals.pool.age[i] >= DEFS[s.animals.pool.species[i]].maturity && s.animals.pool.job[i] !== JOB.ruler);

/** Runs until a raid is over, and returns the kinds of events it caused. */
function follow(s: Sim, raid: Raid, each = (): void => {}, years = 8): string[] {
  const seen: string[] = [];
  for (const type of ['raid.struck', 'raid.beaten', 'raid.home', 'grudge.begun'] as const) s.events.on(type, () => seen.push(type));
  for (let k = 0; k < years * TICKS_PER_YEAR && s.raids.get(raid.id); k++) {
    each();
    s.step();
  }
  s.step();
  return seen;
}

describe('the four peoples', () => {
  it('each do something better than all others', () => {
    const best = (pick: (n: number) => number): number => [0, 1, 2, 3].reduce((a, b) => (pick(b) > pick(a) ? b : a));
    expect(best((r) => WAYS[r].farming)).toBe(HUMAN);
    expect(best((r) => WAYS[r].trading)).toBe(HUMAN);
    expect(best((r) => WAYS[r].bow)).toBe(ELF);
    expect(best((r) => WAYS[r].replant)).toBe(ELF);
    expect(best((r) => WAYS[r].mining)).toBe(DWARF);
    expect(best((r) => WAYS[r].grudge)).toBe(DWARF);
    expect(best((r) => WAYS[r].guards)).toBe(ORC);
    expect(WAYS).toHaveLength(RACES.length);
  });

  it('want different things with the same number of people', () => {
    const s = flat();
    const c = town(s, 24, 100, 100, HUMAN);
    c.goodsRoom = 1000;
    const as = <T>(race: number, of: () => T): T => {
      (c as { race: number }).race = race;
      c.way = WAYS[race];
      return of();
    };
    expect(as(DWARF, () => demandOf(c, 'smithy'))).toBeGreaterThan(as(ELF, () => demandOf(c, 'smithy')));
    expect(as(DWARF, () => goalOf(c, GOOD.stone))).toBeGreaterThan(as(HUMAN, () => goalOf(c, GOOD.stone)));
    expect(as(ORC, () => goalOf(c, GOOD.weapons))).toBeGreaterThan(as(HUMAN, () => goalOf(c, GOOD.weapons)));
    expect(as(ORC, () => harvestOf(c))).toBeLessThan(as(HUMAN, () => harvestOf(c)));
    expect(as(ORC, () => demandOf(c, 'barracks'))).toBe(1);
    expect(as(HUMAN, () => demandOf(c, 'barracks'))).toBe(0);
    expect(eraFor(ORC, BUILDING.barracks)).toBeLessThan(eraFor(HUMAN, BUILDING.barracks));
  });

  it('plant again after felling, if they are elves', () => {
    for (const race of [ELF, HUMAN]) {
      const s = flat();
      const c = town(s, 8, 100, 100, race);
      const { world } = s;
      const { pool } = s.animals;
      const tile = 100 * world.w + 112;
      setTree(world, tile, TREE.oak, STAGE.mature);
      const before = world.treeCount;
      const i = grown(s, c)[0];
      for (let k = 0; k < 200 && world.treeStage[tile] === STAGE.mature; k++) {
        pool.x[i] = 111.9;
        pool.y[i] = 100.6;
        pool.spot[i] = tile;
        pool.step[i] = STEP.labor;
        woodcutter.labor(s, i, c);
      }
      expect(world.treeCount - before).toBe(race === ELF ? WAYS[ELF].replant - 1 : -1);
    }
  });
});

describe('grudges', () => {
  it('begin with a raid, end trade, and fade after as many years as a people remembers', () => {
    const { s, a, b } = pair(HUMAN, ORC);
    expect([...partners(s, a)]).toEqual([b]);
    wrong(s, realm(s, a), realm(s, b), 'raid');
    expect(resents(s, realm(s, a), b.realm)?.why).toBe('raid');
    expect(resents(s, realm(s, b), a.realm)).toBeNull();
    expect(atOdds(s, a.realm, b.realm)).toBe(true);
    expect([...partners(s, a)]).toEqual([]);
    expect([...partners(s, b)]).toEqual([]);
    (s as { tick: number }).tick += WAYS[HUMAN].grudge * TICKS_PER_YEAR + 1;
    expect(atOdds(s, a.realm, b.realm)).toBe(false);
  });

  it('come slowly from felled trees, and only among those who love them', () => {
    const { s, a, b } = pair(ELF, HUMAN);
    for (let n = 0; n < 4; n++) wrong(s, realm(s, a), realm(s, b), 'felling');
    expect(resents(s, realm(s, a), b.realm)).toBeNull();
    wrong(s, realm(s, a), realm(s, b), 'felling');
    expect(resents(s, realm(s, a), b.realm)).not.toBeNull();
    forgive(realm(s, a), b.realm);
    expect(atOdds(s, a.realm, b.realm)).toBe(false);
  });

  it('make guards turn on trespassers, but not on each other at home', () => {
    const { s, a, b } = pair(HUMAN, ORC);
    const { pool } = s.animals;
    const [guard] = grown(s, a);
    const [stranger, other] = grown(s, b);
    pool.job[guard] = JOB.soldier;
    pool.job[stranger] = pool.job[other] = JOB.farmer;
    s.world.owner.fill(a.id);
    expect(hostile(s, guard, stranger)).toBe(false);
    wrong(s, realm(s, a), realm(s, b), 'raid');
    expect(hostile(s, guard, stranger)).toBe(true);
    expect(minds(s, guard, stranger)).toBe(true);
    expect(minds(s, stranger, guard)).toBe(true);
    expect(hostile(s, stranger, other)).toBe(false);
    s.world.owner.fill(b.id);
    expect(hostile(s, guard, stranger)).toBe(false);
  });
});

describe('raids', () => {
  it('march together, carry something home, and are not forgotten', { timeout: 60000 }, () => {
    const { s, a, b } = pair(ORC, HUMAN);
    b.stock[GOOD.tools] = 60;
    const band = grown(s, a).slice(0, 8);
    const raid = s.raids.send(s, a, b, band);
    expect(s.animals.pool.rations[band[0]]).toBeGreaterThan(0);
    expect(s.raids.of(a.id)).toBe(raid);
    let [alarmed, angry] = [false, false];
    s.events.on('raid.struck', () => (alarmed = b.alarm > s.tick + TICKS_PER_YEAR));
    s.events.on('raid.home', () => (angry = resents(s, realm(s, b), a.realm) !== null));
    const seen = follow(s, raid);
    expect(seen).toContain('raid.struck');
    expect(seen).toContain('grudge.begun');
    expect(seen).toContain('raid.home');
    expect(raid.stage).toBe(MARCH.home);
    expect(a.stock[GOOD.tools]).toBeGreaterThan(0);
    expect(b.stock[GOOD.tools]).toBeLessThan(60);
    expect(alarmed).toBe(true);
    expect(angry).toBe(true);
    expect(s.raids.list).toHaveLength(0);
    for (const i of a.members) expect(s.animals.pool.raid[i]).toBe(0);
  });

  it('fail against a city with many trained guards', { timeout: 60000 }, () => {
    // A single thief may still slip through before the guards are there: one raid of six has to be beaten.
    const fallen: Array<readonly [raiders: number, others: number]> = [];
    expect([0, 1, 2, 3, 4, 5].map((luck) => driven(luck, fallen))).toContain(true);
    // Beaten or not: it costs the raiders more than those they came for.
    expect(fallen.reduce((sum, [raiders, others]) => sum + raiders - others, 0)).toBeGreaterThan(0);
  });

  function driven(luck: number, fallen: Array<readonly [raiders: number, others: number]>): boolean {
    const s = flat();
    for (let n = 0; n < luck; n++) s.rng.float();
    const a = town(s, 12, 90, 100, ORC);
    const b = town(s, 40, 124, 100, DWARF, 4);
    build(s, b, BUILDING.barracks, 128, 92);
    build(s, b, BUILDING.barracks, 116, 92);
    b.drill = b.armed = 1;
    b.stock[GOOD.weapons] = 60;
    b.alarm = s.tick + 50 * TICKS_PER_YEAR;
    run(s, TICKS_PER_YEAR);
    expect(b.jobs[JOB.soldier]).toBeGreaterThan(2);
    const raid = s.raids.send(s, a, b, grown(s, a).slice(0, 5));
    // Ten of them never take off their armor.
    const { pool } = s.animals;
    const guards = grown(s, b).slice(0, 10).map((i) => pool.handle(i));
    const seen = follow(s, raid, (): void => {
      for (const guard of guards) if (pool.resolve(guard) >= 0) pool.job[pool.resolve(guard)] = JOB.soldier;
    });
    expect(seen.includes('raid.beaten')).toBe(raid.beaten);
    expect(s.raids.get(raid.id)).toBeNull();
    fallen.push([a.deaths, b.deaths]);
    return raid.beaten;
  }

  it('are chosen for what is worth taking', () => {
    const { s, a, b } = pair(ORC, HUMAN);
    b.stock.fill(0);
    expect(prize(b, false)).toBe(-1);
    expect(bestTarget(s, a, 6)).toBeNull();
    b.stock[GOOD.weapons] = 40;
    b.stock[GOOD.gold] = 20;
    expect(prize(b, true)).toBe(GOOD.gold);
    expect(bestTarget(s, a, 6)).toBe(b);
    // Those who were raided a moment ago are awake.
    b.alarm = s.tick + 10;
    expect(bestTarget(s, a, 6)).toBeNull();
    b.alarm = 0;
    b.jobs[JOB.soldier] = 20;
    expect(bestTarget(s, a, 6)).toBeNull();
  });

  it('of dwarves only go against those who wronged them, and settle the debt', () => {
    const { s, a, b } = pair(DWARF, HUMAN);
    b.stock[GOOD.gold] = 60;
    expect(bestTarget(s, a, 6)).toBeNull();
    wrong(s, realm(s, a), realm(s, b), 'raid');
    expect(bestTarget(s, a, 6)).toBe(b);
    expect(s.raids.send(s, a, b, grown(s, a).slice(0, 6)).debt).toBe(true);
  });

  it('are never planned by humans and elves', () => {
    for (const race of [HUMAN, ELF]) {
      const { s, a, b } = pair(race, ORC);
      b.stock.fill(200);
      a.jobs[JOB.soldier] = 12;
      for (const i of grown(s, a)) s.animals.pool.job[i] = JOB.soldier;
      s.raids.consider(s, a);
      expect(s.raids.list).toHaveLength(0);
    }
  });

  it('show in the Inspector: the band, the thought, the grudge', () => {
    const { s, a, b } = pair(ORC, HUMAN);
    const band = grown(s, a).slice(0, 6);
    s.raids.send(s, a, b, band);
    wrong(s, realm(s, a), realm(s, b), 'raid');
    const rows = describeCity(s, a).sections.find(({ label }) => label === 'Guard and grudges')?.rows ?? [];
    expect(rows.find(({ label }) => label === 'Raid')?.value).toBe('6 of 6');
    expect(rows.find(({ label }) => label.startsWith('Against'))?.value).toBe(`${WAYS[ORC].grudge} years more`);
    s.animals.pool.action[band[0]] = ACTION.raid;
    const person = describePerson(s, band[0], false);
    expect(person.sections.flatMap((section) => section.rows).some(({ why }) => why?.includes(`We march on ${b.name}`))).toBe(true);
  });
});

describe('soldiers', () => {
  it('train at the barracks, and forget over the seasons', { timeout: 60000 }, () => {
    const s = flat();
    const c = town(s, 24, 100, 100, ORC);
    build(s, c, BUILDING.barracks, 106, 92);
    let most = 0;
    for (let k = 0; k < 4 * TICKS_PER_YEAR; k++) {
      if (k % 100 === 0) c.stock[GOOD.grain] = 200;
      s.step();
      most = Math.max(most, c.drill);
    }
    expect(c.jobs[JOB.soldier]).toBeGreaterThan(0);
    // A few bouts are enough to see it; how many there are is a matter of chance.
    expect(most).toBeGreaterThan(0.1);
    c.drill = 1;
    for (const b of [...c.buildings]) if (b.type === BUILDING.barracks) s.buildings.erase(s, b.id);
    run(s, TICKS_PER_SEASON + 1);
    expect(c.drill).toBeCloseTo(1 - SOLDIER.forget);
  });

  it('shoot from afar when they are elves, and take blows better than others', () => {
    const s = flat();
    const { pool } = s.animals;
    const elf = s.animals.spawn(s, FIRST_RACE + ELF, 100.5, 100.5, 0);
    const bear = s.animals.spawn(s, 4, 105.5, 100.5, 6);
    pool.job[elf] = JOB.soldier;
    expect(reachOf(s, elf)).toBe(WAYS[ELF].bow);
    for (let k = 0; k < 10; k++) {
      pool.breathAt[elf] = 0;
      fight(s, elf, bear);
    }
    // Arrows take their time.
    for (let k = 0; k < 20; k++) s.projectiles.tick(s);
    expect(pool.health[bear]).toBeLessThan(1);
    expect(pool.state[elf]).toBe(STATE.fight);
    pool.job[elf] = JOB.farmer;
    expect(reachOf(s, elf)).toBe(0);
  });
});

describe('ways over land', () => {
  it('lead around a lake that a single search cannot get past', { timeout: 60000 }, () => {
    const s = flat();
    const { world } = s;
    for (let y = 40; y < 140; y++) for (let x = 104; x < 112; x++) world.landmass[y * world.w + x] = 0;
    const a = town(s, 12, 90, 100, ORC);
    const b = town(s, 12, 126, 100, HUMAN);
    const way = s.routes.between(s, a, b);
    expect(way).toBeGreaterThan(80);
    expect(way).toBeLessThan(150);
    expect(s.routes.between(s, b, a)).toBe(way);
    expect(s.routes.ahead(s, a.x, a.y, b)).toBeGreaterThanOrEqual(0);
    // No way at all: an island.
    for (let y = 0; y < world.h; y++) for (let x = 104; x < 112; x++) world.landmass[y * world.w + x] = 0;
    s.routes.forget();
    expect(s.routes.between(s, a, b)).toBe(Infinity);
  });
});

