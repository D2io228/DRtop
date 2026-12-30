import { describe, expect, it } from 'vitest';
import { BUILDING, BUILDING_DEFS, ERAS, GOOD, JOB, KNOWLEDGE, LESSON, STEP, TICKS_PER_SEASON, TICKS_PER_YEAR, WALLS } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { costOf, dueOf, inWork } from '../src/civ/Bill';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { fromContact, fromPeople, learn, meet, raise } from '../src/civ/Knowledge';
import { nextBuilding, renew } from '../src/civ/Planner';
import { isRover, reserved, within } from '../src/civ/Ring';
import { craftOf, demandOf, forceOf, harvestOf, metalOf } from '../src/civ/Supply';
import { STUDY } from '../src/civ/trades/scholar';
import { fortify, walllessOf, wallState } from '../src/civ/Walls';
import { describeBuilding } from '../src/inspect/building';
import { describeCity } from '../src/inspect/city';
import { DX, DY } from '../src/world/World';
import { PHASE, phaseOf, STAND } from '../src/world/Building';
import { passable } from '../src/sim/Ground';
import { drawBuilding } from '../src/render/art/buildings/plans';
import { kingdomRamp, ramp } from '../src/render/Palette';
import { aged, build, flat, run, town } from './worlds';

const realmOf = (s: Sim, c: City): Kingdom => {
  const k = s.kingdoms.get(c.realm);
  if (!k) throw new Error('no kingdom');
  return k;
};

/** Everybody has all they need. */
function feed(c: City): void {
  c.stock[GOOD.grain] = 200;
  c.stock[GOOD.wood] = 150;
  c.stock[GOOD.stone] = 100;
}

/** A town with a wall that is drawn and built at once. */
function walled(s: Sim, era: number, race = 0): City {
  const c = town(s, 30, 100, 100, race, era);
  c.rank = WALLS.rank;
  for (let n = 0; n < 200; n++) {
    fortify(s, c);
    for (const b of c.walls) if (inWork(b)) s.buildings.build(s, b, 1);
  }
  return c;
}

/** Can somebody walk from the plaza to the edge of the ring's square, and past the gates only? */
function leads(s: Sim, c: City, closed: boolean): boolean {
  const { world } = s;
  const { ring } = c;
  if (!ring) throw new Error('no ring');
  const gates = new Set(c.walls.filter((b) => b.type === BUILDING.gate).map((b) => b.y * world.w + b.x));
  const seen = new Set([world.at(c.x, c.y + 2)]);
  for (const i of seen) {
    const x = i % world.w;
    const y = (i / world.w) | 0;
    if (Math.abs(x - c.x) > 30 || Math.abs(y - c.y) > 30) return true;
    for (let d = 0; d < 8; d += 2) {
      const j = (y + DY[d]) * world.w + x + DX[d];
      if (passable(world, j, false) && !(closed && gates.has(j))) seen.add(j);
    }
  }
  return false;
}

describe('knowledge', () => {
  it('comes from people, scholars, trade and neighbors', () => {
    const s = flat();
    const [a, b] = [town(s, 20, 60, 60, 0, 0), town(s, 12, 160, 160, 3, 0)];
    const [k, o] = [realmOf(s, a), realmOf(s, b)];
    expect(fromPeople(k)).toBeGreaterThan(fromPeople(o));
    expect(fromContact(s, k)).toBe(0);
    meet(k, o);
    expect(fromContact(s, k)).toBeGreaterThan(0);
    const equal = fromContact(s, o);
    raise(s, k, 2);
    // Whoever lags behind learns most from the others.
    expect(fromContact(s, o)).toBeCloseTo(equal + 2 * KNOWLEDGE.ahead * KNOWLEDGE.wit.orc * b.way.wit);
    const before = o.knowledge;
    for (let n = 0; n < TICKS_PER_SEASON * 4; n++) s.step();
    expect(o.knowledge - before).toBeGreaterThan(1);
    expect(o.yearly[LESSON.people]).toBeGreaterThan(o.yearly[LESSON.scholars]);
  });

  it('opens the ages one after another, for every city of the kingdom', () => {
    const s = flat();
    const c = town(s, 20, 100, 100, 0, 0);
    const k = realmOf(s, c);
    const seen: number[] = [];
    s.events.on('era.reached', ({ data }) => seen.push(Number(data?.era)));
    // Whatever everybody thinks about, it takes enough of it, and somebody who finds it.
    learn(s, k, LESSON.trade, 2);
    s.science.reveal(s, k);
    expect(c.era).toBe(0);
    learn(s, k, LESSON.people, ERAS[4].knowledge * 1.6);
    for (let n = 0; n < 6 && k.era < 4; n++) s.science.reveal(s, k);
    expect(k.era).toBeGreaterThanOrEqual(4);
    expect([c.era, c.ages]).toEqual([k.era, k.ages]);
    run(s, 1);
    expect(seen).toEqual([...seen].sort());
    expect(seen.at(-1)).toBe(k.era);
  });

  it('is brought home by scholars who go out and look', { timeout: 30000 }, () => {
    const s = flat();
    const c = town(s, 32);
    build(s, c, BUILDING.temple, 106, 92);
    const { pool } = s.animals;
    const stages = new Set<number>();
    let written = false;
    for (let n = 0; n < TICKS_PER_YEAR * 3 && !written; n++) {
      if (n % 50 === 0) feed(c);
      s.step();
      for (const i of c.members) if (pool.job[i] === JOB.scholar && pool.step[i] === STEP.labor && pool.task[i] === JOB.scholar) stages.add(pool.strokes[i]);
      written = realmOf(s, c).yearly[LESSON.scholars] > 0;
    }
    expect(written).toBe(true);
    expect([...stages].sort()).toEqual(Object.values(STUDY));
  });
});

describe('a new age', () => {
  it('unlocks buildings, better tools and richer fields', () => {
    const s = flat();
    const c = town(s, 40, 100, 100, 0, 0);
    expect(['mine', 'market', 'temple'].map((key) => demandOf(c, key as 'mine'))).toEqual([0, 0, 0]);
    aged(c, 3);
    expect(['mine', 'market', 'temple'].map((key) => demandOf(c, key as 'mine'))).toEqual([1, 1, 1]);
    c.equipped = c.armed = 0.8;
    const [craft, force, harvest] = [craftOf(c), forceOf(c), harvestOf(c)];
    aged(c, 8);
    expect(craftOf(c)).toBeGreaterThan(craft * 1.4);
    expect(forceOf(c)).toBeGreaterThan(force * 1.4);
    expect(harvestOf(c)).toBeGreaterThan(harvest);
    expect(metalOf(c)).toBe(8);
    c.equipped = 0;
    expect(metalOf(c)).toBe(7);
  });

  it('changes the look of old houses, with people living in them', { timeout: 30000 }, () => {
    const s = flat();
    const c = town(s, 24);
    const k = realmOf(s, c);
    raise(s, k, 4);
    feed(c);
    renew(s, c);
    const site = c.buildings.find((b) => b.next >= 0);
    if (!site) throw new Error('nothing is renewed');
    expect(phaseOf(site)).toBe(PHASE.renewed);
    expect(site.stand).toBe(STAND.whole);
    expect(dueOf(site, GOOD.stone)).toBeGreaterThan(0);
    expect(describeBuilding(s, site).sections[0].rows.some(({ label }) => label === 'New look')).toBe(true);
    for (let n = 0; n < TICKS_PER_YEAR * 4 && site.next >= 0; n++) {
      if (n % 50 === 0) feed(c);
      s.step();
    }
    expect([site.look, site.next, phaseOf(site)]).toEqual([1, -1, PHASE.whole]);
    const newer = s.buildings.begin(s, { type: BUILDING.house, race: 0, look: ERAS[c.era].look, color: 1, x: 120, y: 120, city: c.id });
    expect(newer.look).toBe(1);
  });

  it('is explained in the Inspector', () => {
    const s = flat();
    const c = town(s, 20);
    const rows = (): string[] => describeCity(s, c).sections.find(({ label }) => label === 'Knowledge')?.rows.map(({ value, why }) => `${value} ${why}`) ?? [];
    expect(rows()[0]).toContain('Bronze Age');
    expect(rows()[1]).toContain('Iron Age');
    expect(rows()[3]).toContain('Iron Age');
    raise(s, realmOf(s, c), 8);
    expect(rows()[1]).toContain('Nothing is hidden');
    expect(rows()[3]).toContain('town');
  });
});

describe('a city wall', () => {
  it('needs an age that knows how, and a town', () => {
    const s = flat();
    const c = town(s, 20);
    expect(walllessOf(c)).toBe('era');
    aged(c, 4);
    c.rank = 1;
    expect(walllessOf(c)).toBe('rank');
    c.rank = WALLS.rank;
    fortify(s, c);
    expect(walllessOf(c)).toBe(null);
    expect(c.walls.length).toBeGreaterThan(0);
  });

  it('closes around the houses, and the gates let people through', () => {
    const s = flat();
    const c = walled(s, 4);
    const { whole, all } = wallState(s, c);
    expect(whole).toBe(all);
    expect(all).toBeGreaterThan(40);
    expect(leads(s, c, false)).toBe(true);
    expect(leads(s, c, true)).toBe(false);
    for (const b of c.buildings) if (!isRover(b)) expect(c.ring && within(c.ring, b.x + b.w / 2, b.y + b.h / 2)).toBe(true);
    expect(c.walls.filter((b) => b.type === BUILDING.tower).length).toBeGreaterThan(3);
  });

  it('never stands on a doorstep, nor a house where the wall will run', { timeout: 30000 }, () => {
    const s = flat();
    const c = town(s, 60, 100, 100, 0, 4);
    c.rank = WALLS.rank;
    for (let n = 0; n < TICKS_PER_YEAR * 5; n++) {
      if (n % 50 === 0) feed(c);
      s.step();
    }
    expect(c.walls.length).toBeGreaterThan(10);
    for (const b of c.buildings) expect(passable(s.world, b.door, false)).toBe(true);
    for (const b of c.walls) expect(c.buildings.some((o) => o.door === b.y * s.world.w + b.x)).toBe(false);
    if (!c.ring) throw new Error('no ring');
    for (const i of c.ring.tiles) expect(reserved(c.ring, i % s.world.w, (i / s.world.w) | 0)).toBe(true);
  });

  it('joins its pieces, burns as a palisade and lasts in stone', () => {
    const s = flat();
    const c = walled(s, 4);
    const { world } = s;
    for (const b of c.walls) {
      if (b.type !== BUILDING.wall) continue;
      let joints = 0;
      for (let d = 0; d < 4; d++) {
        const o = s.buildings.at(world, (b.y + DY[d * 2]) * world.w + b.x + DX[d * 2]);
        if (o && o.type >= BUILDING.wall) joints++;
      }
      expect([1, 2, 4, 8].filter((bit) => (b.variant & bit) !== 0)).toHaveLength(joints);
    }
    const piece = c.walls.find((b) => b.type === BUILDING.wall);
    if (!piece) throw new Error('no wall');
    const tile = piece.y * world.w + piece.x;
    const wood = world.timber[tile];
    s.buildings.refit(world, piece, 1, piece.color);
    expect(world.timber[tile]).toBeLessThan(wood / 4);
  });

  it('is rebuilt in stone where it stands, and pulled down when the city outgrows it', () => {
    const s = flat();
    const c = walled(s, 4);
    const old = c.ring;
    aged(c, 6);
    expect(wallState(s, c)).toMatchObject({ done: 0 });
    fortify(s, c);
    expect(c.walls.some((b) => b.next === 1 && b.stand === STAND.whole)).toBe(true);
    expect(costOf(BUILDING.wall, 0).wood).toBeGreaterThan(costOf(BUILDING.wall, 1).wood);
    for (let n = 0; n < 10; n++) build(s, c, BUILDING.house, 76 + n * 4, 124);
    for (let n = 0; n < 400; n++) {
      fortify(s, c);
      for (const b of c.walls) if (inWork(b)) s.buildings.build(s, b, 1);
    }
    expect(c.ring).not.toBe(old);
    const line = new Set(c.ring?.tiles);
    expect(c.walls.every((b) => line.has(b.y * s.world.w + b.x))).toBe(true);
    expect(leads(s, c, false)).toBe(true);
    expect(leads(s, c, true)).toBe(false);
  });
});

describe('pictures of the ages', () => {
  it('show another wall for every people, look and joint', () => {
    const seen = new Set<string>();
    for (let race = 0; race < 4; race++) {
      for (let look = 0; look < 3; look++) {
        for (const type of [BUILDING.wall, BUILDING.gate, BUILDING.tower]) seen.add(String(drawBuilding(type, race, look, 10, kingdomRamp(0), PHASE.whole).pixels));
      }
    }
    expect(seen.size).toBe(36);
    // Nothing of a piece lies over the next one: no outline toward a joint.
    const image = drawBuilding(BUILDING.wall, 0, 1, 10, kingdomRamp(0), PHASE.whole);
    for (let y = 0; y < image.h; y++) for (let x = 0; x < image.w; x++) if (x < image.ax || x >= image.ax + 8) expect(image.pixels[y * image.w + x]).toBe(0);
  });

  it('know a metal for every age', () => {
    expect(new Set(ERAS.map(({ metal }) => ramp(metal).hex[2])).size).toBe(ERAS.length);
    expect(BUILDING_DEFS.filter(({ era }) => era > 0).length).toBeGreaterThan(4);
  });

  it('call for a temple once people know what one is', () => {
    const s = flat();
    const c = town(s, 30, 100, 100, 0, 3);
    for (const [k, type] of [BUILDING.hall, BUILDING.farm, BUILDING.lumber, BUILDING.quarry, BUILDING.smithy, BUILDING.mine, BUILDING.market].entries()) build(s, c, type, 84 + (k % 4) * 6, 80 + (k >> 2) * 5);
    const asked: number[] = [];
    for (let n = 0; n < 6; n++) {
      const type = nextBuilding(s, c, true);
      if (type < 0) break;
      asked.push(type);
      build(s, c, type, 70 + n * 5, 60);
    }
    expect(asked).toContain(BUILDING.temple);
  });
});
