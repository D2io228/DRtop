import { describe, expect, it } from 'vitest';
import { dealWith, partners } from '../src/civ/Commerce';
import { hostile } from '../src/civ/Foes';
import { wrong } from '../src/civ/Grudges';
import { bestTarget } from '../src/civ/Plunder';
import { DEEDS, ENVOY, GOOD, JOB, KINSHIP, OPINION, PACTS, RELATION, TICKS_PER_YEAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describePerson } from '../src/inspect/person';
import { COURT } from '../src/realm/Envoys';
import { fadeDeeds, recall, remember } from '../src/realm/Memory';
import { opinionOf, opinions, sumOf } from '../src/realm/Opinions';
import { rulerOf } from '../src/realm/Rulers';
import { agrees, weigh } from '../src/realm/Terms';
import { ACTION, STATE } from '../src/sim/Creatures';
import { courts, realmOf, run, temper, town } from './worlds';

const [HUMAN, ELF, DWARF, ORC] = [0, 1, 2, 3];
/** Lets time pass until an errand is over. */
function finish(s: Sim, kingdom: number, years = 4): void {
  for (let n = 0; n < years * TICKS_PER_YEAR && s.envoys.of(kingdom); n++) s.step();
}

describe('opinions', () => {
  it('are the sum of reasons, each of which can be named', () => {
    const { s, a, b } = courts(ELF, DWARF);
    const list = opinions(s, a, b);
    expect(list.find(({ key }) => key === 'kin')?.points).toBe(KINSHIP[ELF][DWARF]);
    expect(opinionOf(s, a, b)).toBeCloseTo(sumOf(list), 5);
    temper(b, 'cruel');
    expect(opinions(s, a, b).find(({ key }) => key === 'charm')?.points).toBeLessThan(0);
    s.diplomacy.bind(s, a, b, RELATION.alliance);
    expect(opinions(s, a, b).find(({ key }) => key === 'bond.alliance')?.points).toBe(OPINION.alliance);
  });

  it('remember deeds up to a limit, and forget them slowly, wrongs more slowly than kindness', () => {
    const { s, a, b } = courts(DWARF, HUMAN);
    for (let n = 0; n < 50; n++) remember(a, b, 'trade');
    expect(recall(a, b.id, 'trade')).toBe(DEEDS[0].most);
    remember(a, b, 'gift');
    remember(a, b, 'insult');
    const [gift, insult] = [recall(a, b.id, 'gift'), recall(a, b.id, 'insult')];
    for (let n = 0; n < 24; n++) fadeDeeds(a);
    expect(recall(a, b.id, 'gift') / gift).toBeLessThan(recall(a, b.id, 'insult') / insult);
    expect(recall(b, a.id, 'gift')).toBe(0);
    for (let n = 0; n < 400; n++) fadeDeeds(a);
    expect(a.deeds.size).toBe(0);
    expect(opinions(s, a, b).some(({ key }) => key === 'insult')).toBe(false);
  });

  it('turn against raiders and get better with the years', () => {
    const { s, a, b } = courts(HUMAN, ORC);
    const before = opinionOf(s, a, b);
    wrong(s, a, b, 'raid');
    const after = opinionOf(s, a, b);
    expect(after).toBeLessThan(before - 15);
    (s as { tick: number }).tick += 8 * TICKS_PER_YEAR;
    expect(opinionOf(s, a, b)).toBeGreaterThan(after);
  });
});

describe('pacts', () => {
  it('are carried to the other court on foot, and bind both', () => {
    const { s, a, b, to } = courts(HUMAN, DWARF);
    const { pool } = s.animals;
    temper(a, 'generous');
    temper(b, 'generous');
    expect(agrees(s, 'trade', a, b, true)).toBeGreaterThan(0);
    expect(s.envoys.send(s, a, b, 'trade', null)).toBe(true);
    const errand = s.envoys.of(a.id);
    const i = pool.resolve(errand?.envoy ?? -1);
    expect(i).not.toBe(rulerOf(s, a));
    run(s, 20);
    expect(pool.action[i]).toBe(ACTION.errand);
    expect(JSON.stringify(describePerson(s, i, false))).toContain('trade pact');
    let heard = -1;
    s.events.on('pact.signed', () => (heard = Math.hypot(pool.x[i] - to.x, pool.y[i] - to.y)));
    finish(s, a.id);
    expect(heard).toBeGreaterThanOrEqual(0);
    expect(heard).toBeLessThan(ENVOY.court + 1);
    expect(s.diplomacy.relation(a.id, b.id)).toBe(RELATION.trade);
    expect(s.diplomacy.relation(b.id, a.id)).toBe(RELATION.trade);
    expect(pool.errand[i]).toBe(0);
  });

  it('are refused by those who do not want them, which is remembered', () => {
    const { s, a, b } = courts(ORC, ELF);
    temper(b, 'grim', 'greedy');
    expect(agrees(s, 'alliance', b, a, false)).toBeLessThan(0);
    s.envoys.send(s, a, b, 'alliance', null);
    finish(s, a.id);
    expect(s.diplomacy.relation(a.id, b.id)).not.toBe(RELATION.alliance);
    expect(recall(a, b.id, 'refused')).toBeLessThan(0);
  });

  it('come from the rulers themselves: friendly neighbors find together', () => {
    const { s, a, b } = courts(DWARF, DWARF);
    for (const k of [a, b]) temper(k, 'kind', 'honest', 'generous');
    const signed: string[] = [];
    s.events.on('pact.signed', ({ data }) => signed.push(String(data?.kind)));
    run(s, 8 * TICKS_PER_YEAR);
    expect(signed.length).toBeGreaterThan(0);
    expect(s.diplomacy.friends(a.id, b.id)).toBe(true);
  });

  it('end when opinion has turned, and the one left behind does not forget it', () => {
    const { s, a, b } = courts(HUMAN, ORC);
    s.diplomacy.bind(s, a, b, RELATION.alliance);
    (s as { tick: number }).tick += PACTS.holds * TICKS_PER_YEAR + 10;
    for (let n = 0; n < 3; n++) remember(a, b, 'insult');
    remember(a, b, 'broken');
    let ended = false;
    s.events.on('pact.ended', () => (ended = true));
    for (let n = 0; n < 4 * TICKS_PER_YEAR && !ended; n++) s.step();
    expect(ended).toBe(true);
    expect(s.diplomacy.friends(a.id, b.id)).toBe(false);
    expect(recall(b, a.id, 'broken')).toBeLessThan(0);
  });

  it('make the weak serve the strong, and bring tribute', () => {
    const { s, a, b, from, to } = courts(HUMAN, HUMAN);
    from.jobs[JOB.soldier] = 0;
    to.jobs[JOB.soldier] = 12;
    expect(weigh(s, 'vassal', a, b, true).some(({ key }) => key === 'awe')).toBe(true);
    expect(agrees(s, 'vassal', b, a, true)).toBeLessThan(-500);
    s.diplomacy.hear(s, a, b, 'vassal', 0);
    expect(s.diplomacy.lordOf(s, a.id)).toBe(b);
    expect(s.diplomacy.lordOf(s, b.id)).toBeNull();
    // Nobody makes another pact with somebody who serves them already.
    expect(s.diplomacy.hear(s, b, a, 'trade', 0)).toBe(false);
    expect(s.diplomacy.lordOf(s, a.id)).toBe(b);
    const bond = s.diplomacy.bond(a.id, b.id);
    if (bond) bond.due = s.tick;
    from.stock[GOOD.gold] = 30;
    const before = to.stock[GOOD.gold];
    for (let n = 0; n < 3 * TICKS_PER_YEAR && to.stock[GOOD.gold] === before; n++) s.step();
    expect(to.stock[GOOD.gold]).toBeGreaterThan(before);
  });

  it('protect from raids, and make trade worth more', () => {
    const { s, a, b, from, to } = courts(ORC, HUMAN);
    to.stock[GOOD.gold] = 60;
    expect(bestTarget(s, from, 12)).toBe(to);
    from.stock[GOOD.meat] = 0;
    to.stock[GOOD.wood] = 400;
    from.stock[GOOD.wood] = 0;
    from.stock[GOOD.gold] = 40;
    const plain = dealWith(s, from, to)?.worth ?? 0;
    s.diplomacy.bind(s, a, b, RELATION.trade);
    expect(bestTarget(s, from, 12)).toBeNull();
    expect(dealWith(s, from, to)?.worth ?? 0).toBeGreaterThan(plain);
    s.diplomacy.bind(s, a, b, RELATION.war);
    expect([...partners(s, from)]).toEqual([]);
  });
});

describe('envoys', () => {
  it('are followed by others as soon as they have spoken', () => {
    const { s, a, b } = courts(HUMAN, DWARF);
    expect(s.envoys.send(s, a, b, 'gift', { good: GOOD.grain, amount: 5 })).toBe(true);
    const first = s.envoys.of(a.id);
    expect([s.envoys.busy(a.id), s.envoys.send(s, a, b, 'gift', { good: GOOD.grain, amount: 5 })]).toEqual([true, false]);
    for (let n = 0; n < 2400 && first?.stage !== COURT.home; n++) s.step();
    expect(first?.stage).toBe(COURT.home);
    expect([s.envoys.busy(a.id), s.envoys.of(a.id)]).toEqual([false, first]);
    expect(s.envoys.send(s, a, b, 'insult', null)).toBe(true);
    // The one who has yet to speak is the one the others hear of.
    expect(s.envoys.of(a.id)?.kind).toBe('insult');
  });

  it('are left alone even by angry guards', () => {
    const { s, a, b, from, to } = courts(HUMAN, ORC);
    const { pool } = s.animals;
    wrong(s, b, a, 'raid');
    s.world.owner.fill(to.id);
    s.envoys.send(s, a, b, 'gift', { good: GOOD.grain, amount: 10 });
    const i = pool.resolve(s.envoys.of(a.id)?.envoy ?? -1);
    const guard = to.members.find((j) => j !== rulerOf(s, b)) ?? -1;
    pool.job[guard] = JOB.soldier;
    expect(hostile(s, guard, i)).toBe(false);
    const other = from.members.find((j) => j !== i && j !== rulerOf(s, a)) ?? -1;
    expect(hostile(s, guard, other)).toBe(true);
  });

  it('wait for a new ruler, bring gifts into the stores, and are forgotten when they die', () => {
    const { s, a, b, to } = courts(HUMAN, DWARF);
    const { pool } = s.animals;
    s.envoys.send(s, a, b, 'gift', { good: GOOD.gold, amount: 0 });
    const errand = s.envoys.of(a.id);
    const i = pool.resolve(errand?.envoy ?? -1);
    pool.carry[i] = GOOD.gold;
    pool.load[i] = 8;
    b.vacant = s.tick + 2000;
    for (let n = 0; n < 1200 && errand?.stage !== COURT.waits; n++) s.step();
    expect(errand?.stage).toBe(COURT.waits);
    b.vacant = 0;
    const before = to.stock[GOOD.gold];
    for (let n = 0; n < 400 && errand?.stage !== COURT.home; n++) s.step();
    expect(to.stock[GOOD.gold]).toBeGreaterThan(before + 7);
    expect(recall(b, a.id, 'gift')).toBeGreaterThan(0);
    s.animals.kill(s, i, 'hunted');
    expect(pool.state[i]).toBe(STATE.dead);
    run(s, 40);
    expect(s.envoys.of(a.id)).not.toBe(errand);
  });

  it('come from kingdoms that have heard of each other', () => {
    const { s, a } = courts(HUMAN, DWARF);
    const third = realmOf(s, town(s, 14, 80, 150, DWARF));
    for (const [k, o] of [[a, third], [third, a]]) k.met.delete(o.id);
    run(s, TICKS_PER_YEAR);
    expect(third.proclaimed).toBe(true);
    expect(a.met.has(third.id)).toBe(true);
  });
});
