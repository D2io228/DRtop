import { describe, expect, it } from 'vitest';
import type { City } from '../src/civ/City';
import { isAlive, MOOD, type Dragon } from '../src/dragon/Dragon';
import { hoardSize, lairNear } from '../src/dragon/Lair';
import { wound } from '../src/dragon/Wounds';
import { BUILDING, BIOME, DRAGON, GOOD, HIDES, SPECIE, STAGE, TICKS_PER_YEAR, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeDragon } from '../src/inspect/dragon';
import { describePerson } from '../src/inspect/person';
import { describeTile } from '../src/inspect/tile';
import { summon } from '../src/realm/Heroes';
import { ACTION, STATE } from '../src/sim/Creatures';
import { god } from './god';
import { build, flat, realmOf, run, town } from './worlds';

const until = (s: Sim, d: Dragon, mood: number, most = TICKS_PER_YEAR * 3): boolean => {
  for (let n = 0; n < most && d.mood !== mood; n++) run(s, 1);
  return d.mood === mood;
};
/** A dragon at home, east of a town. */
function den(s: Sim, x = 145, y = 100): Dragon {
  const d = s.dragons.call(s, x, y, { x: x + 0.5, y: y + 0.5 });
  expect(until(s, d, MOOD.rest)).toBe(true);
  return d;
}
/** It flies to the city now. */
function raid(s: Sim, d: Dragon): void {
  d.hunger = 1;
  d.until = s.tick;
  expect(until(s, d, MOOD.burn)).toBe(true);
}
const houses = (c: City): number => c.buildings.length;

describe('Lair', () => {
  it('lies far from people, on dry and high ground, and is always the same for the same place', () => {
    const s = flat();
    town(s, 20);
    const lair = lairNear(s, 104, 100);
    expect(lair).toEqual(lairNear(s, 104, 100));
    if (!lair) throw new Error('no lair');
    expect(Math.hypot(lair.x - 100, lair.y - 100)).toBeGreaterThan(DRAGON.lair.away);
    expect(s.world.water[s.world.at(lair.x, lair.y)]).toBe(0);
  });

  it('is dug when the dragon comes; the land around it dies, and heals after its death', () => {
    const s = flat();
    const heard: string[] = [];
    s.events.on('dragon.came', ({ data }) => heard.push(String(data?.name)));
    const d = den(s);
    expect(heard).toEqual([d.name]);
    const { world } = s;
    expect(world.biomeOverride[world.at(145, 100)]).toBe(BIOME.crater);
    expect(describeTile(s, world.at(145, 100)).subtitle).toMatch(/lair/);
    const ashes = (): number => world.biomeOverride.reduce((n, b) => n + (b === BIOME.ashland ? 1 : 0), 0);
    run(s, yearsToTicks(1));
    const first = ashes();
    expect(first).toBeGreaterThan(60);
    run(s, yearsToTicks(3));
    const later = ashes();
    expect(later).toBeGreaterThan(first * 1.3);
    for (let y = 90; y <= 110; y++) {
      for (let x = 135; x <= 155; x++) {
        const i = world.at(x, y);
        if (world.biomeOverride[i] === BIOME.ashland) expect([STAGE.none, STAGE.charred, STAGE.log, STAGE.snag]).toContain(world.treeStage[i]);
      }
    }
    wound(s, d, 2, -1);
    expect(until(s, d, MOOD.dead)).toBe(true);
    run(s, yearsToTicks(3));
    expect(ashes()).toBeLessThan(later);
  });

  it('holds a hoard that looks larger the more there is', () => {
    expect(hoardSize(0)).toBe(0);
    expect(hoardSize(1000)).toBe(5);
  });

  it('is home to three dragons at most, all of different kinds', () => {
    const s = flat();
    for (let n = 0; n < DRAGON.most; n++) {
      expect(s.dragons.full).toBe(false);
      s.dragons.call(s, 60 + n * 40, 60, { x: 60 + n * 40, y: 60 });
    }
    expect(s.dragons.full).toBe(true);
    expect(new Set(s.dragons.list.map(({ name }) => name)).size).toBe(DRAGON.most);
    for (const { hide } of s.dragons.list) expect(HIDES[hide]).toBeDefined();
  });
});

describe('Raid', () => {
  it('goes to a city for itemized reasons, burns houses, and everything goes into its record', () => {
    const s = flat();
    const c = town(s, 40);
    c.stock[GOOD.gold] = 60;
    const d = den(s);
    const heard: string[] = [];
    for (const type of ['dragon.raid', 'dragon.left', 'dragon.beaten'] as const) s.events.on(type, () => heard.push(type));
    const before = houses(c);
    raid(s, d);
    expect(d.reasons.map(({ key }) => key)).toEqual(expect.arrayContaining(['people', 'gold', 'way']));
    const now = describeDragon(s, d, false).sections[0].rows[0];
    expect(now.value).toContain(c.name);
    expect(now.why).toMatch(/\+\d/);
    expect(until(s, d, MOOD.home)).toBe(true);
    run(s, 200);
    expect(heard[0]).toBe('dragon.raid');
    expect(heard).toHaveLength(2);
    expect(houses(c)).toBeLessThan(before);
    expect(d.houses).toBeGreaterThan(0);
    expect(d.raids[0].name).toBe(c.name);
    expect(d.raids[0].houses).toBe(d.houses);
    expect(d.anger.get(c.realm) ?? 0).toBeGreaterThan(DRAGON.anger.raid * 0.8);
    // It takes gold with it, and lays it down at home.
    expect(until(s, d, MOOD.rest)).toBe(true);
    expect(d.loot).toBe(0);
    expect(d.hoard).toBeGreaterThan(20);
    expect(c.stock[GOOD.gold]).toBeLessThan(60);
  });

  it('frightens everybody who has no weapon, animals too', () => {
    const s = flat();
    const c = town(s, 30);
    // It sets fire to one side of the town; somewhere near there a sheep is grazing.
    const flock = [[108, 104], [92, 104], [100, 110], [100, 92]].map(([x, y]) => s.animals.spawn(s, SPECIE.sheep, x, y, 0));
    const d = den(s);
    raid(s, d);
    let fled = 0;
    let bleated = false;
    let told = false;
    for (let n = 0; n < 200; n++) {
      run(s, 1);
      const { pool } = s.animals;
      const runners = c.members.filter((i) => pool.action[i] === ACTION.flee && pool.state[i] === STATE.flee);
      // Some run from the fire it has lit.
      if (runners.length > fled) told ||= runners.some((i) => /dragon/i.test(JSON.stringify(describePerson(s, i, false))));
      fled = Math.max(fled, runners.length);
      bleated ||= flock.some((i) => pool.alive[i] === 0 || pool.state[i] === STATE.flee || pool.state[i] === STATE.dead);
    }
    expect(fled).toBeGreaterThan(8);
    expect(told).toBe(true);
    expect(bleated).toBe(true);
  });

  it('is driven off by many wounds, and then leaves this city alone for a while', () => {
    const s = flat();
    const c = town(s, 30);
    const d = den(s);
    let beaten = 0;
    s.events.on('dragon.beaten', () => beaten++);
    raid(s, d);
    wound(s, d, DRAGON.enough + 0.02, -1);
    expect(until(s, d, MOOD.home, 400)).toBe(true);
    run(s, 1);
    expect(beaten).toBe(1);
    expect(d.health).toBeLessThan(1);
    expect(d.city === 0 || d.city === c.id).toBe(true);
    expect(until(s, d, MOOD.rest)).toBe(true);
    const hurt = d.health;
    run(s, 200);
    expect(d.health).toBeGreaterThan(hurt);
  });
});

describe('Slaying', () => {
  it('needs a host: the kingdom marches out of anger, fights at the lair, and carries the hoard home', () => {
    const s = flat();
    const c = town(s, 100);
    c.stock.fill(200);
    summon(s, c, c.x, c.y);
    summon(s, c, c.x, c.y);
    const d = den(s);
    d.hoard = 200;
    d.until = s.tick + yearsToTicks(20);
    const heard: Record<string, unknown>[] = [];
    for (const type of ['army.raised', 'dragon.slain', 'dragon.hoard'] as const) s.events.on(type, ({ data }) => heard.push({ type, ...data }));
    run(s, 200);
    expect(s.armies.list).toHaveLength(0);
    d.anger.set(realmOf(s, c).id, 100);
    for (let n = 0; n < yearsToTicks(4) && isAlive(d); n++) {
      run(s, 1);
      for (const army of s.armies.list) expect(army.prey).toBe(d.id);
    }
    expect(isAlive(d)).toBe(false);
    expect(d.slayerRealm).toBe(realmOf(s, c).name);
    c.stock[GOOD.gold] = 0;
    for (let n = 0; n < yearsToTicks(4) && (d.hoard > 0 || s.armies.list.length > 0); n++) run(s, 1);
    expect(heard.map(({ type }) => type)).toEqual(['army.raised', 'dragon.slain', 'dragon.hoard']);
    expect(d.hoard).toBe(0);
    expect(c.stock[GOOD.gold]).toBeGreaterThan(100);
  });

  it('is not tried by a handful of people, however angry they are', () => {
    const s = flat();
    const c = town(s, 24);
    const d = den(s);
    d.until = s.tick + yearsToTicks(20);
    d.anger.set(realmOf(s, c).id, 100);
    run(s, yearsToTicks(1));
    expect(s.armies.list).toHaveLength(0);
  });

  it('works out of the air too: it falls, dies, and leaves bones that vanish at last', () => {
    const s = flat();
    const d = den(s);
    raidless(s, d);
    wound(s, d, 2, -1);
    expect(d.mood).toBe(MOOD.fall);
    expect(until(s, d, MOOD.dead, 200)).toBe(true);
    expect(d.z).toBeLessThan(0.1);
    expect(describeDragon(s, d, false).subtitle).toMatch(/dead|bones|slain/i);
    run(s, yearsToTicks(DRAGON.lair.bones) + 2);
    expect(s.dragons.list).toHaveLength(0);
    expect(s.world.biomeOverride.some((b) => b === BIOME.crater || b === BIOME.ashland)).toBe(false);
  });
});

/** It takes off, wherever it wants to go. */
function raidless(s: Sim, d: Dragon): void {
  s.animals.spawn(s, SPECIE.sheep, 165, 100, 0);
  d.hunger = 1;
  d.until = s.tick;
  for (let n = 0; n < 400 && d.z < 2; n++) run(s, 1);
  expect(d.z).toBeGreaterThan(1.9);
}

describe('Gods and dragons', () => {
  it('a click calls one to the lair of the preview, and never a fourth', () => {
    const s = flat();
    const { powers, use, hover, stroke, labels } = god(s);
    use('dragon');
    for (let n = 0; n < DRAGON.most; n++) {
      hover(60 + n * 45, 70);
      const { toX, toY, valid } = powers.preview;
      expect(valid).toBe(true);
      stroke([[60 + n * 45, 70]]);
      run(s, 1);
      const d = s.dragons.list[n];
      expect([d.lairX, d.lairY]).toEqual([toX, toY]);
    }
    expect(labels.length).toBe(DRAGON.most);
    hover(100, 130);
    expect(powers.preview.valid).toBe(false);
    expect(powers.preview.toX).toBeNaN();
    stroke([[100, 130]]);
    run(s, 1);
    expect(s.dragons.list).toHaveLength(DRAGON.most);
  });

  it('a bolt and a falling star wound it, the eraser takes it away with its lair', () => {
    const s = flat();
    const { selection, use, stroke, frames } = god(s);
    const d = den(s);
    use('lightning');
    stroke([[d.x, d.y]]);
    frames(20, 1);
    const struck = d.health;
    expect(struck).toBeLessThan(1);
    use('meteor');
    stroke([[d.x, d.y]]);
    frames(200, 1);
    expect(d.health).toBeLessThan(struck);
    selection.behold(s, d);
    expect(selection.model(s)?.title).toBe(d.name);
    use('eraser', 12);
    stroke([[d.x, d.y - (d.z > 0.6 ? d.z : 0)]], 2);
    run(s, 1);
    expect(s.dragons.list).toHaveLength(0);
    expect(selection.model(s)).toBeNull();
  });

  it('towers shoot at it', () => {
    const s = flat();
    const c = town(s, 30);
    const d = den(s);
    raid(s, d);
    const before = d.health;
    for (const [x, y] of [[92, 100], [108, 100], [100, 92], [100, 112]]) {
      const b = build(s, c, BUILDING.tower, x, y);
      c.walls.push(b);
    }
    run(s, 220);
    expect(d.health).toBeLessThan(before);
  });
});
