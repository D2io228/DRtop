import { describe, expect, it } from 'vitest';
import { hostile } from '../src/civ/Foes';
import { wrong } from '../src/civ/Grudges';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { CITY, GOOD, JOB, RELATION, TICKS_PER_YEAR, WAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { warView } from '../src/inspect/war';
import { causesOf, forcesOf, weighCall, weighWar } from '../src/realm/Causes';
import { recall, remember } from '../src/realm/Memory';
import { opinionOf, sumOf } from '../src/realm/Opinions';
import { scoreOf, weariness, weighPeace } from '../src/realm/Peace';
import { treatyOf } from '../src/realm/Treaty';
import type { War } from '../src/realm/Wars';
import { courts, realmOf, run, temper, town } from './worlds';

const [HUMAN, ELF, DWARF, ORC] = [0, 1, 2, 3];
const has = (s: Sim, type: string): Record<string, unknown> | undefined => s.events.history.find((e) => e.type === type)?.data;

/** Two kingdoms at war; the first one is strong. */
function atWar(one = ORC, two = HUMAN): { s: Sim; a: Kingdom; b: Kingdom; from: City; to: City; war: War } {
  const world = courts(one, two);
  return { ...world, war: world.s.wars.declare(world.s, world.a, world.b) };
}

describe('the way to war', () => {
  it('needs a cause, somebody who can fight, and more for it than against it', () => {
    const { s, a, b, from } = courts(HUMAN, DWARF);
    expect(causesOf(s, a, b)).toEqual([]);
    expect(weighWar(s, a, b).find(({ key }) => key === 'noCause')).toBeDefined();
    remember(a, b, 'insult');
    remember(a, b, 'insult');
    wrong(s, a, b, 'raid');
    expect(causesOf(s, a, b).map(({ key }) => key)).toEqual(['raid', 'insult']);
    const calm = sumOf(weighWar(s, a, b));
    temper(a, 'wrathful', 'brave');
    from.jobs[JOB.soldier] = 12;
    expect(sumOf(weighWar(s, a, b))).toBeGreaterThan(calm + 30);
    s.diplomacy.bind(s, a, b, RELATION.alliance);
    expect(sumOf(weighWar(s, a, b))).toBeLessThan(-500);
  });

  it('is harder for those who have sworn an oath, and closed against the friends of their overlord', () => {
    const { s, a, b } = courts(ORC, HUMAN);
    const lord = realmOf(s, town(s, 14, 80, 160, ORC));
    const free = sumOf(weighWar(s, a, b).filter(({ key }) => key !== 'stronger' && key !== 'weaker'));
    s.diplomacy.bind(s, a, lord, RELATION.vassal, { lord: lord.id });
    const sworn = weighWar(s, a, b);
    expect(sworn.find(({ key }) => key === 'leave')?.points).toBe(WAR.leave);
    expect(sumOf(sworn.filter(({ key }) => key !== 'stronger' && key !== 'weaker'))).toBeCloseTo(free + WAR.leave);
    expect(sworn.some(({ key }) => key === 'bound')).toBe(false);
    s.diplomacy.bind(s, lord, b, RELATION.trade);
    expect(weighWar(s, a, b).some(({ key }) => key === 'bound')).toBe(true);
  });

  it('is taken by angry rulers on their own, for a reason that is written down', () => {
    const { s, a, b, from } = courts(ORC, HUMAN);
    temper(a, 'wrathful', 'brave', 'cruel');
    for (let n = 0; n < 2; n++) remember(a, b, 'insult');
    wrong(s, a, b, 'raid');
    from.jobs[JOB.soldier] = 12;
    s.wars.consider(s, a);
    run(s, 1);
    expect(s.wars.list).toHaveLength(1);
    expect(s.diplomacy.relation(a.id, b.id)).toBe(RELATION.war);
    expect(has(s, 'war.declared')).toMatchObject({ from: a.name, to: b.name, cause: 0 });
    expect(recall(b, a.id, 'war')).toBeLessThan(0);
    const [i, j] = [from.members[0], s.cities.get(b.capital)?.members[0] ?? -1];
    s.animals.pool.job[i] = JOB.soldier;
    expect(hostile(s, i, j)).toBe(true);
  });

  it('calls friends to arms, and those who stay at home are remembered for it', () => {
    const { s, a, b } = courts(ORC, HUMAN);
    const [c, d] = [realmOf(s, town(s, 24, 80, 150, HUMAN)), realmOf(s, town(s, 24, 130, 150, ELF))];
    run(s, CITY.census * 3);
    for (const k of [c, d]) temper(k);
    temper(c, 'honest', 'brave');
    temper(d, 'sly', 'craven');
    for (const k of [c, d]) s.diplomacy.bind(s, b, k, RELATION.alliance);
    remember(d, b, 'insult');
    remember(d, b, 'insult');
    expect(forcesOf(s, b, a)).toBeGreaterThan(forcesOf(s, a, b));
    const war = s.wars.declare(s, a, b);
    expect(war.parties.map(({ kingdom, side }) => [kingdom, side])).toEqual([[a.id, 0], [b.id, 1], [c.id, 1]]);
    expect(s.diplomacy.relation(a.id, c.id)).toBe(RELATION.war);
    expect(s.diplomacy.relation(a.id, d.id)).toBe(RELATION.peace);
    expect(s.diplomacy.relation(b.id, d.id)).toBe(RELATION.peace);
    expect(recall(b, c.id, 'rescued')).toBeGreaterThan(0);
    expect(recall(b, d.id, 'deserted')).toBeLessThan(0);
    expect(sumOf(weighCall(s, d, b, a, false))).toBeLessThan(0);
  });
});

describe('the way to peace', () => {
  it('leads over battles, the fallen and weariness', () => {
    const { s, a, b, from, to, war } = atWar();
    const before = sumOf(weighPeace(s, war, b));
    s.wars.mark(a.id, b.id, 'battle');
    s.wars.mark(a.id, b.id, 'battle');
    expect(scoreOf(s, war)).toBeCloseTo(WAR.score.battle * 2, 5);
    const { pool } = s.animals;
    pool.job[to.members[0]] = JOB.soldier;
    s.wars.slain(s, from.members[0], to.members[0]);
    expect(scoreOf(s, war)).toBeCloseTo(WAR.score.battle * 2 + WAR.score.fallen, 5);
    expect(weariness(s, war, b).find(({ key }) => key === 'fallen')?.points).toBeGreaterThan(5);
    expect(sumOf(weighPeace(s, war, b))).toBeGreaterThan(before + 15);
    s.wars.mark(b.id, a.id, 'battle', 9);
    expect(scoreOf(s, war)).toBeLessThan(0);
  });

  it('is offered by an envoy, and a treaty hands over the city the war was about', () => {
    const { s, a, b, to, war } = atWar();
    const second = town(s, 20, 120, 135, HUMAN);
    s.kingdoms.cede(s, second, b);
    run(s, CITY.census * 2);
    const aim = { ...war, cause: 'border', goal: 'land', prize: second.id, prizeName: second.name } as War;
    s.wars.list[0] = aim;
    for (let n = 0; n < 4; n++) s.wars.mark(a.id, b.id, 'battle');
    const { winner, terms } = treatyOf(s, aim);
    expect(winner).toBe(0);
    expect(terms[0]).toMatchObject({ kind: 'city', city: second.id, to: a.id });
    for (const c of s.cities.list) c.alarm = 0;
    a.weary = b.weary = 60;
    for (let n = 0; n < 4 * TICKS_PER_YEAR && s.wars.list.length > 0; n++) s.step();
    expect(s.wars.list).toHaveLength(0);
    expect(second.realm).toBe(a.id);
    expect(second.color).toBe(a.color);
    expect(second.buildings.every((building) => building.color === a.color)).toBe(true);
    expect(to.realm).toBe(b.id);
    expect(s.diplomacy.relation(a.id, b.id)).toBe(RELATION.truce);
    expect(has(s, 'war.ended')).toMatchObject({ winner: a.name, loser: b.name, cities: second.name });
    run(s, 200);
    expect(realmOf(s, second).cities).toContain(second);
  }, 60000);

  it('is wanted by whoever has got what they came for, unless pride drives them on', () => {
    const { s, a, b, to, war } = atWar();
    const aim = { ...war, cause: 'border', goal: 'land', prize: to.id, prizeName: to.name } as War;
    s.wars.list[0] = aim;
    a.weary = 10;
    expect(sumOf(weighPeace(s, aim, a))).toBeLessThan(0);
    s.wars.hold(s, to, a.id);
    expect(weighPeace(s, aim, a).find(({ key }) => key === 'goal')?.points).toBeGreaterThan(60);
    for (let n = 0; n < 2; n++) s.wars.mark(a.id, b.id, 'battle');
    expect(sumOf(weighPeace(s, aim, a))).toBeGreaterThanOrEqual(0);
    temper(a, 'proud', 'wrathful', 'brave');
    expect(sumOf(weighPeace(s, aim, a))).toBeLessThan(0);
  }, 60000);

  it('brings tribute for some years, and nobody breaks the truce', () => {
    const { s, a, b, to, war } = atWar(DWARF, HUMAN);
    // Empty stores would excuse them.
    to.stock[GOOD.grain] = 600;
    for (let n = 0; n < 2; n++) s.wars.mark(a.id, b.id, 'battle');
    expect(treatyOf(s, war).terms.map(({ kind }) => kind)).toEqual(['tribute']);
    s.wars.end(s, war);
    const bond = s.diplomacy.bond(a.id, b.id);
    expect(bond?.lord).toBe(a.id);
    expect(b.weary).toBeGreaterThanOrEqual(0);
    expect(sumOf(weighWar(s, a, b))).toBeLessThan(-500);
    for (let n = 0; n < 2.5 * TICKS_PER_YEAR && !s.events.history.some((e) => e.type === 'court.gesture' && e.data?.kind === 'tribute'); n++) s.step();
    expect(s.events.history.some((e) => e.type === 'court.gesture' && e.data?.kind === 'tribute' && e.data.from === b.name)).toBe(true);
  }, 60000);

  it('brings an oath of fealty when that was the goal', () => {
    const { s, a, b, war } = atWar(HUMAN, HUMAN);
    s.wars.list[0] = { ...war, goal: 'vassal', prize: 0 };
    for (let n = 0; n < 5; n++) s.wars.mark(a.id, b.id, 'battle');
    s.wars.mark(a.id, b.id, 'raid', 3);
    s.wars.end(s, s.wars.list[0]);
    expect(s.diplomacy.lordOf(s, b.id)).toBe(a);
  });

  it('comes by itself when one side is no more, and a war without a winner changes nothing', () => {
    const { s, a, b, to, war } = atWar();
    expect(treatyOf(s, war)).toEqual({ winner: null, terms: [] });
    s.wars.end(s, war);
    expect([to.realm, s.diplomacy.relation(a.id, b.id)]).toEqual([b.id, RELATION.truce]);
    const other = s.wars.declare(s, a, b);
    s.wars.hold(s, to, a.id);
    expect(scoreOf(s, other)).toBeGreaterThan(30);
    s.kingdoms.cede(s, to, a);
    run(s, CITY.census * 3);
    expect(s.kingdoms.get(b.id)).toBeNull();
    expect(s.wars.list).toHaveLength(0);
    expect(to.held).toBe(0);
  });

  it('explains itself down to the last point', () => {
    const { s, a, b, from, war } = atWar();
    s.wars.mark(a.id, b.id, 'battle', 1.5);
    s.wars.hold(s, s.cities.get(b.capital) ?? from, a.id);
    const view = warView(s, war);
    expect(view.sides.map((side) => side[0].id)).toEqual([a.id, b.id]);
    expect(view.moods).toHaveLength(4);
    for (const { sum, items } of [view.standing, ...view.moods]) {
      expect(items.reduce((n, { points }) => n + Number(points.replace('−', '-')), 0)).toBe(Number.parseInt(sum.replace('−', '-'), 10));
    }
    expect(view.treaty.length).toBeGreaterThan(0);
    expect(opinionOf(s, b, a)).toBeLessThan(-30);
  });
});
