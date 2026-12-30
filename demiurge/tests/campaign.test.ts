import { describe, expect, it, vi } from 'vitest';
import { ARM, ARMORY, BOAT, BUILDING, CAMPAIGN, CAPTIVE, DESERT, ENGINE, GOOD, SHOT, WEAPONS } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { GameEvent } from '../src/engine/EventBus';
import type { Kingdom } from '../src/civ/Kingdoms';
import { fight, reachOf } from '../src/civ/Combat';
import { campaignRows, captiveRows, captiveSection } from '../src/inspect/campaign';
import { sumOf } from '../src/realm/Opinions';
import { publicWork } from '../src/town/Amenities';
import { STAGE, type Army } from '../src/war/Army';
import { clashOf, countArms, loaded } from '../src/war/Arms';
import { weighDesertion, type Lot } from '../src/war/Campaigns';
import { assemble } from '../src/war/Engines';
import type { Siege } from '../src/war/Siege';
import { planOf } from '../src/war/Strategy';
import { AFLOAT } from '../src/sea/Fleet';
import { armed, holed } from '../src/sea/Gunnery';
import { harbors, moor } from './straits';
import { build, courts, run } from './worlds';

const [HUMAN, ELF] = [0, 1];

/** Two kingdoms at war, and the host of the first one on its way. */
function march(apart = 90, era = 1, people = 60): ReturnType<typeof courts> & { army: Army; news: GameEvent[] } {
  const world = courts(HUMAN, ELF, apart, people);
  const { s, a, b, from, to } = world;
  for (const c of [from, to]) {
    c.stock.fill(900);
    c.era = era;
  }
  for (const k of [a, b]) Object.assign(k, { era });
  const news: GameEvent[] = [];
  for (const type of ['army.melted', 'captives.taken', 'captive.ransomed', 'captives.exchanged'] as const) s.events.on(type, (e) => news.push({ ...e }));
  s.wars.declare(s, a, b);
  const plan = planOf(s, a);
  const army = plan && s.armies.raise(s, a, plan);
  if (!army) throw new Error('nobody marches');
  return { ...world, army, news };
}

const ranks = (s: Sim, army: Army): number[] => Array.from({ length: s.animals.pool.count }, (_, i) => i).filter((i) => s.animals.pool.army[i] === army.id);
const lotOf = (s: Sim, army: Army): Lot => {
  const lot = s.campaigns.of(army.id);
  if (!lot) throw new Error('nobody counts the carts');
  return lot;
};
/** The chest of a crown, with so many coins in it. */
function chest(s: Sim, k: Kingdom, coins: number): { chest: number } {
  const st = s.states.of(k.id);
  if (!st) throw new Error('no state');
  st.chest = coins;
  return st;
}
/** Puts the banner somewhere else, and everybody with it. */
function carry(s: Sim, army: Army, x: number, y: number): void {
  army.stage = STAGE.march;
  army.x = army.midX = x;
  army.y = army.midY = y;
  for (const i of ranks(s, army)) [s.animals.pool.x[i], s.animals.pool.y[i]] = [x, y];
}

describe('an army in the field', () => {
  it('lives on a line that gets thinner with every mile, and in winter', () => {
    const { s, army, from } = march();
    carry(s, army, from.x + 10, from.y);
    s.campaigns.tick(s);
    expect(lotOf(s, army).line).toBeCloseTo(1, 1);
    carry(s, army, from.x + 70, from.y);
    s.campaigns.tick(s);
    const far = lotOf(s, army).line;
    expect(far).toBeLessThan(0.7);
    s.tick = 460;
    s.campaigns.tick(s);
    expect(lotOf(s, army).line).toBeLessThan(far * 0.7);
  });

  it('gets no bread any more when an enemy host stands on the way', () => {
    const { s, army, from, b } = march();
    carry(s, army, from.x + 60, from.y);
    for (const i of ranks(s, army)) s.animals.pool.rations[i] = 0;
    s.campaigns.tick(s);
    expect(lotOf(s, army).bread).toBeGreaterThan(0);
    const { bread } = lotOf(s, army);
    s.armies.list.push({ ...army, id: 99, kingdom: b.id, name: b.name, x: from.x + 30, y: from.y + 2 });
    for (const i of ranks(s, army)) s.animals.pool.rations[i] = 0;
    s.campaigns.tick(s);
    expect(lotOf(s, army).cut).toBe(b.name);
    expect(lotOf(s, army).line).toBe(0);
    expect(lotOf(s, army).bread).toBe(bread);
  });

  it('is paid from the chest, and remembers what is owed', () => {
    const { s, a, army, from } = march();
    carry(s, army, from.x + 12, from.y);
    const st = chest(s, a, 1000);
    s.campaigns.tick(s);
    expect(st.chest).toBeLessThan(1000);
    expect(lotOf(s, army).owed).toBe(0);
    for (let n = 0; n < 6; n++) {
      chest(s, a, 0);
      s.campaigns.tick(s);
    }
    expect(lotOf(s, army).owed).toBeGreaterThan(0.6);
    s.campaigns.plundered(army.id);
    expect(lotOf(s, army).owed).toBeLessThan(0.6);
  });

  it('falls apart without a battle: unpaid, hungry, far from home', { timeout: 60_000 }, () => {
    const { s, a, b, army, from, news } = march(110);
    const war = s.wars.between(a.id, b.id);
    carry(s, army, from.x + 85, from.y);
    army.stage = STAGE.stand;
    army.camps = true;
    s.campaigns.tick(s);
    const raised = army.people;
    from.famine = true;
    for (let n = 0; n < 40 && news.length === 0; n++) {
      chest(s, a, 0);
      army.hunger = 0.9;
      army.morale = 35;
      army.stage = STAGE.stand;
      s.campaigns.tick(s);
      s.events.flush();
    }
    const [melted] = news;
    expect(melted?.type).toBe('army.melted');
    expect(['hunger', 'pay', 'sick', 'desertion']).toContain(melted.data?.why);
    expect(Number(melted.data?.left) + Number(melted.data?.dead)).toBeGreaterThan(0);
    expect(army.people).toBeLessThan(raised);
    expect(army.stage).toBeGreaterThanOrEqual(STAGE.home);
    // It counts in the war, as a lost battle would.
    expect(war?.marks[4]).toBeLessThan(0);
    // Those who have left are people of the fields again.
    expect(s.battles.list).toHaveLength(0);
  });

  it('stays together when it is fed, paid, and near', () => {
    const { s, a, army, from } = march();
    carry(s, army, from.x + 20, from.y);
    chest(s, a, 5000);
    army.morale = 80;
    s.campaigns.tick(s);
    expect(sumOf(weighDesertion(s, a, army, lotOf(s, army)))).toBeLessThan(DESERT.from);
    expect(lotOf(s, army).left).toBe(0);
  });

  it('does not set out for far goals when snow lies', () => {
    const { s, a, b } = courts(HUMAN, ELF, 90, 60);
    for (const c of s.cities.list) c.stock.fill(900);
    s.wars.declare(s, a, b);
    s.tick = 460;
    expect(planOf(s, a)).toBeNull();
    s.tick = 160;
    expect(planOf(s, a)).not.toBeNull();
    expect(CAMPAIGN.close).toBeLessThan(90);
  });
});

describe('weapons', () => {
  it('follow the age: horses and lances, then pikes and guns', () => {
    const old = march(90, 0);
    expect(countArms(old.s, old.army.id)).toEqual({ riders: 0, pikes: 0, guns: 0, shots: 0 });
    const knights = march(90, 3);
    const middle = countArms(knights.s, knights.army.id);
    expect(middle.riders).toBeGreaterThan(0);
    expect(middle.guns).toBe(0);
    const late = march(90, 4);
    const all = countArms(late.s, late.army.id);
    expect(all.guns).toBeGreaterThan(0);
    expect(all.pikes).toBeGreaterThan(all.riders);
    expect(all.shots).toBe(WEAPONS.gun.shots);
    expect(campaignRows(late.s, late.army).length).toBeGreaterThan(0);
  });

  it('leave no horse behind: it comes home to the stable', () => {
    const { s, army, from } = march(90, 3);
    const riders = ranks(s, army).filter((i) => s.animals.pool.mount[i] !== 0);
    const left = from.stock[GOOD.horses];
    expect(riders.length).toBeGreaterThan(0);
    for (const i of ranks(s, army)) s.armies.dismiss(s, i);
    for (const i of riders) [s.animals.pool.x[i], s.animals.pool.y[i]] = [from.x, from.y + 1];
    s.transport.tick(s);
    expect(riders.every((i) => s.animals.pool.mount[i] === 0)).toBe(true);
    expect(from.stock[GOOD.horses]).toBeCloseTo(left + riders.length, 5);
  });

  it('decide who breaks whom: a charge, a hedge of pikes, wet powder', () => {
    const { s, army, b } = march(90, 4);
    const { pool } = s.animals;
    const [i] = ranks(s, army);
    const foe = s.animals.spawn(s, 8, pool.x[i] + 4, pool.y[i]);
    s.cities.join(s, foe, b.cities[0]);
    pool.arm[i] = ARM.horse;
    pool.mount[i] = 1;
    pool.breathAt[i] = -1e6;
    expect(clashOf(s, i, foe)).toBe(WEAPONS.charge.force);
    pool.arm[foe] = ARM.pike;
    expect(clashOf(s, i, foe)).toBe(WEAPONS.charge.hedge);
    expect(clashOf(s, foe, i)).toBe(WEAPONS.charge.stopped);
    pool.arm[i] = ARM.bow | ARM.gun;
    pool.powder[i] = 2;
    expect(loaded(s, i)).toBe(true);
    expect(reachOf(s, i)).toBe(WEAPONS.gun.range);
    pool.breathAt[i] = 0;
    fight(s, i, foe);
    expect(s.projectiles.kind[s.projectiles.count - 1]).toBe(SHOT.ball);
    expect(pool.powder[i]).toBe(1);
    const dry = vi.spyOn(s.weather, 'rainAt').mockReturnValue(1);
    expect(loaded(s, i)).toBe(false);
    expect(reachOf(s, i)).toBe(0);
    dry.mockRestore();
    expect(ARMORY.length).toBeGreaterThan(4);
  });

  it('break walls: the best engine that an age knows', () => {
    const { s, army } = march(90, 2);
    const siege = { id: 1 } as unknown as Siege;
    const kinds = (era: number): Set<number> => new Set(assemble(s, siege, army, era).map(({ kind }) => kind));
    expect(kinds(2)).toEqual(new Set([ENGINE.ram, ENGINE.catapult]));
    expect(kinds(3).has(ENGINE.trebuchet)).toBe(true);
    expect(kinds(4).has(ENGINE.cannon)).toBe(true);
    expect(kinds(4).has(ENGINE.catapult)).toBe(false);
  });
});

describe('captives', () => {
  /** An army that has just been beaten, with the winner at its heels. */
  function beaten(): ReturnType<typeof march> & { foe: Army } {
    const world = march(90);
    const { s, b, army } = world;
    s.families.tick(s);
    const plan = planOf(s, b);
    const foe = plan && s.armies.raise(s, b, plan);
    if (!foe) throw new Error('nobody meets them');
    carry(s, army, 120, 100);
    carry(s, foe, 121, 100);
    s.captives.take(s, army, { sides: [[army.id], [foe.id]], place: 'the ford', x: 120, y: 100 } as never);
    s.events.flush();
    return { ...world, foe };
  }

  it('are led away, work for the winner, and are no longer called up or married', { timeout: 60_000 }, () => {
    const { s, a, b, to, news } = beaten();
    const { list } = s.captives;
    expect(list.length).toBeGreaterThan(1);
    expect(news.at(-1)?.type).toBe('captives.taken');
    const i = s.animals.pool.resolve(list[0].handle);
    expect(s.animals.pool.army[i]).toBe(0);
    expect(captiveSection(s, i)).toHaveLength(1);
    expect(captiveRows(s, a)).toHaveLength(1);
    expect(captiveRows(s, b)).toHaveLength(1);
    const far = Math.hypot(s.animals.pool.x[i] - to.x, s.animals.pool.y[i] - to.y);
    run(s, 500);
    if (s.animals.pool.captive[i] === 1) expect(Math.hypot(s.animals.pool.x[i] - to.x, s.animals.pool.y[i] - to.y)).toBeLessThan(far);
    expect(s.animals.pool.job[i] === 0 || s.animals.pool.captive[i] === 0).toBe(true);
  });

  it('are bought free by those who can pay, and all go home when peace comes', () => {
    const { s, a, b, news } = beaten();
    const { list } = s.captives;
    const homeOf = (handle: number) => s.families.of(s.folk.of(s, s.animals.pool.resolve(handle)));
    const first = list.find(({ handle }) => homeOf(handle) !== null) ?? list[0];
    const i = s.animals.pool.resolve(first.handle);
    const family = homeOf(first.handle);
    for (const one of list) {
      const f = s.families.of(s.folk.of(s, s.animals.pool.resolve(one.handle)));
      if (f) f.purse = 0;
    }
    if (family) family.purse = 1000;
    chest(s, a, 0);
    const gets = chest(s, b, 0);
    s.tick = 500;
    const before = list.length;
    s.captives.tick(s);
    s.events.flush();
    expect(list.length).toBeLessThan(before);
    expect(s.animals.pool.captive[i]).toBe(0);
    expect(gets.chest).toBeGreaterThanOrEqual(CAPTIVE.price * 0.5);
    expect(news.some(({ type }) => type === 'captive.ransomed')).toBe(true);
    const war = s.wars.between(a.id, b.id);
    if (war) s.wars.list.splice(s.wars.list.indexOf(war), 1);
    s.captives.tick(s);
    expect(list).toHaveLength(0);
  });
});

describe('houses of war', () => {
  it('stand where they are needed: an arsenal by the barracks, a fortress on the border, a castle where the crown lives', () => {
    const { s, a, from } = courts(HUMAN, ELF, 30, 40);
    from.era = 3;
    from.stock.fill(900);
    Object.assign(a, { era: 3 });
    const counts = new Uint16Array(BUILDING.tower + 1).fill(9);
    for (const key of ['arsenal', 'castle', 'fortress'] as const) counts[BUILDING[key]] = 0;
    expect(publicWork(s, from, counts)).toBe(BUILDING.arsenal);
    counts[BUILDING.arsenal] = 1;
    expect(publicWork(s, from, counts)).toBe(BUILDING.castle);
    Object.assign(a, { capital: 999 });
    expect(publicWork(s, from, counts)).toBe(BUILDING.fortress);
  });

  it('shorten the way of the carts', () => {
    const { s, army, from } = march();
    carry(s, army, from.x + 60, from.y);
    s.campaigns.tick(s);
    const { line } = lotOf(s, army);
    build(s, from, BUILDING.fortress, from.x + 6, from.y + 6);
    s.campaigns.tick(s);
    expect(lotOf(s, army).line).toBeGreaterThan(line);
  });
});

describe('guns at sea', () => {
  it('hole a hull: iron falls where a ship is, and nowhere else', { timeout: 60_000 }, () => {
    const w = harbors();
    const { s, from, to, pier } = w;
    const { fleet } = s.boats;
    const [one, two] = [moor(w, BOAT.warship), moor(w, BOAT.warship, to, pier)];
    fleet.state[two] = AFLOAT.sail;
    const health = fleet.health[two];
    expect(holed(s, -1, fleet.x[two], fleet.y[two], 0.1)).toBe(true);
    expect(fleet.health[two]).toBeLessThan(health);
    expect(holed(s, -1, fleet.x[two] + 40, fleet.y[two], 0.1)).toBe(false);
    from.era = 2;
    expect(armed(s, one)).toBe(false);
    from.era = 4;
    expect(armed(s, one)).toBe(true);
  });
});
