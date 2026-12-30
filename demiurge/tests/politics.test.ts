import { describe, expect, it, vi } from 'vitest';
import { BUILDING, choiceOf, CHOICES, CLASS, ESTATE, FORM_DEFS, FORMS, JOB, ORGAN, PLOTS, STATUTE, STATUTES, TEMPER, TICKS_PER_YEAR, type FormKey, type StatuteKey } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { slotOf, type Person } from '../src/folk/Person';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { governmentView } from '../src/inspect/politics';
import { convene, governorOf } from '../src/politics/Bodies';
import { settleMoods, weighPower } from '../src/politics/Estates';
import { bestForm, factsOf, type Facts } from '../src/politics/Forms';
import { askForWar, enact, propose, wanted } from '../src/politics/Laws';
import { bodyOf, knob, tune, type State } from '../src/politics/State';
import { divide, regency, scheme } from '../src/politics/Thrones';
import { keepBooks, owes } from '../src/politics/Treasury';
import { weighLoyalty } from '../src/realm/Loyalty';
import { crown } from '../src/realm/Rulers';
import { claimants } from '../src/realm/Succession';
import { aged, build, courts, flat, realmOf, run, town } from './worlds';

const formAt = (key: FormKey): number => FORMS.findIndex((form) => form.key === key);

/** A kingdom of one town, looked at once. */
function realm(people = 40, era = 7): { s: Sim; c: City; k: Kingdom; st: State; who: Person[]; ruler: Person } {
  const s = flat();
  const c = town(s, people, 100, 100, 0, era);
  run(s, 320);
  const k = realmOf(s, c);
  const st = s.states.of(k.id);
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  if (!st || !ruler) throw new Error('nobody rules');
  aged(k, era);
  c.era = era;
  return { s, c, k, st, ruler, who: c.members.map((i) => s.folk.of(s, i)).filter((p) => p !== ruler) };
}

const become = (s: Sim, st: State, form: FormKey): void => {
  st.form = formAt(form);
  st.since = st.term = s.tick;
};
const give = (s: Sim, st: State, topic: StatuteKey, key: string): void => enact(s, st, STATUTE[topic], choiceOf(topic, key));
const rank = (s: Sim, p: Person, to: number): void => {
  const f = s.families.of(p);
  if (!f) throw new Error('no family');
  f.rank = to;
};

describe('forms of rule', () => {
  const plain: Facts = { people: 60, towns: 2, era: 3, far: 20, strangers: 0, hand: 0.5, routes: 0, blood: true, power: Float32Array.of(0.3, 0.1, 0.05, 0.05, 0.05, 0.45), lean: () => 0, law: (topic) => CHOICES[STATUTE[topic]][0].key };
  const laws = (of: Partial<Record<StatuteKey, string>>): Facts['law'] => (topic) => of[topic] ?? plain.law(topic);
  const lean = (of: Partial<Record<string, number>>): Facts['lean'] => (value) => of[value] ?? 0;
  const cases: Record<FormKey, Partial<Facts>> = {
    clans: { people: 20, towns: 1, era: 0 },
    tribes: { people: 60, towns: 3, era: 0, hand: 0.3 },
    chiefdom: { people: 50, towns: 1, era: 0, hand: 0.9, lean: lean({ martial: 0.5 }) },
    cityState: { people: 150, towns: 1, era: 4, hand: 0.3, routes: 1 },
    hereditary: { people: 140, towns: 4, era: 3, hand: 0.6 },
    elective: { people: 120, towns: 4, era: 4, blood: false, hand: 0.35, power: Float32Array.of(0.2, 0.3, 0.1, 0.05, 0.05, 0.3) },
    feudal: { people: 260, towns: 6, era: 4, far: 45, hand: 0.4, power: Float32Array.of(0.15, 0.35, 0.1, 0.05, 0.05, 0.3), law: laws({ land: 'private', labor: 'serfdom', power: 'regional' }) },
    aristocracy: { people: 200, towns: 3, era: 7, blood: false, hand: 0.15, power: Float32Array.of(0.08, 0.5, 0.05, 0.05, 0.07, 0.25) },
    merchantRepublic: { people: 200, towns: 3, era: 7, hand: 0.25, routes: 3, power: Float32Array.of(0.1, 0.1, 0.05, 0.05, 0.4, 0.3), lean: lean({ mercantile: 0.6 }) },
    theocracy: { people: 120, towns: 2, era: 4, hand: 0.3, power: Float32Array.of(0.15, 0.1, 0.05, 0.35, 0.05, 0.3), lean: lean({ spiritual: 0.7 }), law: laws({ faith: 'state' }) },
    empire: { people: 700, towns: 14, era: 4, far: 60, strangers: 0.4, hand: 0.75, lean: lean({ martial: 0.4 }) },
    estates: { people: 420, towns: 6, era: 7, hand: 0.35, power: Float32Array.of(0.15, 0.1, 0.05, 0.05, 0.25, 0.4), law: laws({ justice: 'written' }) },
    absolute: { people: 400, towns: 4, era: 7, hand: 0.95, power: Float32Array.of(0.45, 0.05, 0.1, 0.05, 0.05, 0.3), law: laws({ power: 'central', service: 'professionals' }) },
    confederation: { people: 200, towns: 7, era: 4, far: 60, strangers: 0.4, hand: 0.1, blood: false, power: Float32Array.of(0.08, 0.15, 0.05, 0.07, 0.15, 0.5), law: laws({ power: 'autonomous' }), lean: lean({ isolationist: 0.4 }) },
  };

  it('has a time and a place for each of them', () => {
    for (const { key } of FORMS) {
      const facts = { ...plain, ...cases[key] };
      expect(FORMS[bestForm(facts, facts.era === 0 ? formAt('clans') : formAt('tribes')).form].key).toBe(key);
    }
  });

  it('gives way when another one has long suited it better, and says how it came', () => {
    const { s, c, k, st } = realm(60, 7);
    become(s, st, 'clans');
    st.since -= 20 * TICKS_PER_YEAR;
    const heard: unknown[] = [];
    s.events.on('state.formed', ({ data }) => heard.push(data));
    for (let n = 0; n < 40 && st.past.length === 0; n++) run(s, 300);
    s.events.flush();
    expect(st.past[0]).toMatchObject({ form: formAt('clans') });
    expect(heard[0]).toMatchObject({ kingdom: k.id, from: 'clans', form: FORMS[st.form].key });
    expect(['seized', 'granted', 'forced', 'grown']).toContain(st.past[0].how);
    expect(c.realm).toBe(k.id);
  });
});

describe('laws', () => {
  it('are made by those who sit in the senate', () => {
    const { s, k, st, who } = realm(40, 7);
    become(s, st, 'merchantRepublic');
    for (const p of who.slice(0, 6)) rank(s, p, CLASS.merchants);
    for (const f of s.families.living(k.cities[0].id)) f.purse = f.rank === CLASS.merchants ? 200 : 2;
    st.bodies.length = 0;
    convene(s, k, st);
    expect(bodyOf(st, ORGAN.senate)?.seats.length).toBeGreaterThan(2);
    weighPower(s, k, st);
    const facts = { ...factsOf(s, k, st), hand: 0.3 };
    give(s, st, 'trade', 'regulated');
    const free = propose(s, st, facts, STATUTE.trade, choiceOf('trade', 'free'));
    expect(free).toMatchObject({ passed: true, decree: false });
    const crowns = propose(s, st, facts, STATUTE.trade, choiceOf('trade', 'monopoly'));
    expect(crowns.passed).toBe(false);
    expect(crowns.no).toBeGreaterThan(crowns.yes);
    // Only somebody whose word is law gets it all the same, and it is not forgotten.
    const mood = st.mood[ESTATE.merchants];
    expect(propose(s, st, { ...facts, hand: 0.9 }, STATUTE.trade, choiceOf('trade', 'monopoly'))).toMatchObject({ passed: true, decree: true });
    expect(st.mood[ESTATE.merchants]).toBeLessThan(mood);
  });

  it('follow the ruler and the people who want them', () => {
    const { s, k, st, ruler } = realm(40, 7);
    become(s, st, 'absolute');
    st.power.fill(0);
    st.power[ESTATE.crown] = 1;
    st.passed.fill(-99_999);
    ruler.temper.fill(0);
    ruler.temper[TEMPER.empathy] = -1;
    ruler.temper[TEMPER.greed] = 1;
    const hard = Array.from({ length: 12 }, () => {
      const next = wanted(s, k, st, factsOf(s, k, st));
      if (next) enact(s, st, next.topic, next.choice);
      st.passed.fill(-99_999);
      return next;
    }).filter((next) => next !== null);
    expect(hard.length).toBeGreaterThan(3);
    expect(CHOICES[STATUTE.trade][st.laws[STATUTE.trade]].key).toBe('monopoly');
    const [cruel] = [st.laws[STATUTE.labor]];
    st.laws.fill(0);
    ruler.temper.fill(0);
    ruler.temper[TEMPER.empathy] = 1;
    ruler.temper[TEMPER.greed] = -1;
    for (let n = 0; n < 12; n++) {
      const next = wanted(s, k, st, factsOf(s, k, st));
      if (next) enact(s, st, next.topic, next.choice);
      st.passed.fill(-99_999);
    }
    expect(CHOICES[STATUTE.labor][st.laws[STATUTE.labor]].key).toBe('free');
    expect(CHOICES[STATUTE.labor][cruel].key).not.toBe('free');
  });

  it('change the life of a town', () => {
    const { s, c, st } = realm();
    const levy = knob(c, 'levy');
    give(s, st, 'service', 'draft');
    expect(knob(c, 'levy')).toBeGreaterThan(levy);
    give(s, st, 'land', 'private');
    expect(knob(c, 'harvest')).toBeCloseTo(1.06);
    give(s, st, 'justice', 'written');
    expect(knob(c, 'crime')).toBeCloseTo(0.65);
  });

  it('say who pays', () => {
    const { s, c, st, who } = realm();
    const [rich, poor] = who.map((p) => s.families.of(p)).filter((f, n, all) => f !== null && all.indexOf(f) === n);
    if (!rich || !poor) throw new Error('no family');
    rich.purse = 400;
    poor.purse = 12;
    const share = (key: string): number[] => {
      give(s, st, 'tax', key);
      return [rich, poor].map((f) => owes(s, f, c, 2, 1) / f.purse);
    };
    const [kindRich, kindPoor] = share('kind');
    expect(kindPoor).toBeGreaterThan(kindRich * 5);
    const [moneyRich, moneyPoor] = share('money');
    expect(moneyRich).toBeGreaterThan(moneyPoor);
  });
});

describe('the chest of the state', () => {
  it('pays soldiers and officials, and they do not forget when it cannot', () => {
    const { s, c, k, st } = realm(60);
    give(s, st, 'service', 'professionals');
    c.jobs[JOB.soldier] = 8;
    for (let n = 0; n < 8; n++) {
      c.coffer = c.taxed = 2000;
      keepBooks(s, k, st, 0.5);
    }
    expect(st.unpaid).toBeLessThan(0.01);
    expect(st.chest).toBeGreaterThan(0);
    expect(c.coffer).toBeLessThan(2000);
    for (let n = 0; n < 12; n++) settleMoods(s, k, st, 0.5);
    c.jobs[JOB.soldier] = 8;
    st.chest = c.coffer = c.taxed = 0;
    for (let n = 0; n < 3; n++) keepBooks(s, k, st, 0.5);
    expect(st.unpaid).toBeGreaterThan(0.5);
    const mood = st.mood[ESTATE.army];
    for (let n = 0; n < 12; n++) settleMoods(s, k, st, 0.5);
    expect(st.mood[ESTATE.army]).toBeLessThan(mood);
  });
});

describe('war', () => {
  it('needs the consent of those who pay for it', () => {
    const { s, a, b } = courts(0, 3, 40, 40);
    const st = s.states.of(a.id);
    const ruler = s.folk.get(a.ruler?.person ?? 0);
    if (!st || !ruler) throw new Error('no state');
    aged(a, 7);
    become(s, st, 'merchantRepublic');
    for (const i of a.cities[0].members.slice(0, 12)) rank(s, s.folk.of(s, i), CLASS.merchants);
    st.bodies.length = 0;
    convene(s, a, st);
    a.weary = 60;
    const vote = askForWar(s, a, b, 0.2);
    expect(vote).toMatchObject({ passed: false, war: b.name });
    st.votes.length = 0;
    ruler.temper.fill(-0.6);
    const heard: unknown[] = [];
    s.events.on('war.blocked', ({ data }) => heard.push(data));
    expect(s.states.allows(s, a, b)).toBe(false);
    // Nobody wants to hear of it again for a while.
    expect(s.states.allows(s, a, b)).toBe(false);
    s.events.flush();
    expect(heard).toHaveLength(1);
    expect(askForWar(s, a, b, 0.95)).toMatchObject({ passed: true, decree: true });
  });
});

describe('thrones', () => {
  /** Somebody who has every reason to reach for the crown. */
  function rival(): ReturnType<typeof realm> & { p: Person } {
    const all = realm(40, 7);
    const { s, k, st, ruler, who } = all;
    const p = who.find((one) => one.line !== ruler.line && s.families.of(one)?.head === one.id) ?? who[0];
    p.temper.fill(0);
    p.temper[TEMPER.ambition] = p.temper[TEMPER.courage] = 1;
    p.temper[TEMPER.loyalty] = -1;
    ruler.temper.fill(-0.5);
    rank(s, p, CLASS.nobles);
    st.bodies.length = 0;
    st.bodies.push({ kind: ORGAN.council, since: 0, seats: [p.id], towns: [] });
    st.mood.fill(-60);
    Object.assign(k.ruler ?? {}, { since: s.tick });
    return { ...all, p };
  }

  it('are taken by those who hate and hope enough', () => {
    const { s, k, st, p } = rival();
    vi.spyOn(s.rng, 'chance').mockReturnValue(true);
    scheme(s, k, st);
    expect(st.plot).toMatchObject({ head: p.id });
    st.plot!.strength = PLOTS.ready;
    // Nobody finds them, and the guard looks away.
    vi.spyOn(s.rng, 'float').mockReturnValueOnce(0.99).mockReturnValueOnce(0).mockReturnValue(0.99);
    scheme(s, k, st);
    expect(k.ruler?.person).toBe(p.id);
    expect(st.plot).toBeNull();
    expect(s.states.count.coups).toBe(1);
  });

  it('are guarded: a plot that is found out ends before a judge', () => {
    const { s, k, st, p } = rival();
    vi.spyOn(s.rng, 'chance').mockReturnValue(true);
    scheme(s, k, st);
    const f = s.families.of(p);
    if (!f) throw new Error('no family');
    f.purse = 100;
    f.noble = 0;
    vi.spyOn(s.rng, 'float').mockReturnValueOnce(0).mockReturnValue(0.999);
    scheme(s, k, st);
    expect(st.plot).toBeNull();
    expect(f.noble).toBe(-1);
    expect(f.purse).toBeCloseTo(40);
    expect(k.ruler?.person).not.toBe(p.id);
  });

  it('are kept for a child by somebody else', () => {
    const { s, k, st, who } = realm(40, 4);
    const child = who[3];
    Object.assign(child, { born: s.tick - 6 * TICKS_PER_YEAR, mother: who[5].id });
    crown(s, k, slotOf(s, child), 'child');
    regency(s, k, st);
    expect(st.regent).toBe(who[5].id);
    Object.assign(child, { born: s.tick - 30 * TICKS_PER_YEAR });
    regency(s, k, st);
    expect(st.regent).toBe(0);
  });

  it('can be divided between two heirs where all children inherit alike', () => {
    const { s, k, st, c, ruler, who } = realm(40, 4);
    for (const [n, [x, y]] of ([[130, 100], [100, 130], [135, 130]] as const).entries()) {
      const other = town(s, 12, x, y, 0, 4);
      const old = s.kingdoms.get(other.realm);
      if (old && old !== k) s.kingdoms.cede(s, other, k);
      expect(k.cities).toHaveLength(n + 2);
    }
    for (const p of who.slice(0, 2)) {
      ruler.children.push(p.id);
      Object.assign(p, { father: ruler.id, line: ruler.line, born: s.tick - 25 * TICKS_PER_YEAR });
    }
    become(s, st, 'hereditary');
    give(s, st, 'heirs', 'equal');
    const heirs = claimants(s, k, 'council').filter(({ i }) => who.slice(0, 2).some((p) => p.id === s.folk.of(s, i).id)).map((one) => ({ ...one, heir: true }));
    expect(heirs).toHaveLength(2);
    vi.spyOn(s.rng, 'chance').mockReturnValue(true);
    const o = divide(s, k, heirs);
    expect(o?.ruler?.person).toBe(s.folk.of(s, heirs[1].i).id);
    expect(k.cities).toContain(c);
    expect(k.cities.length + (o?.cities.length ?? 0)).toBe(4);
  });
});

describe('offices', () => {
  it('send somebody to a town far away, and it matters who that is', () => {
    const { s, k, st } = realm(40, 7);
    const far = town(s, 24, 150, 100, 0, 7);
    if (far.realm !== k.id) s.kingdoms.cede(s, far, k);
    build(s, far, BUILDING.governor, 146, 92);
    run(s, 320);
    const p = governorOf(s, far);
    if (!p) throw new Error('no governor');
    expect(st.bodies.some(({ kind }) => kind === ORGAN.governors)).toBe(true);
    const points = (): number => weighLoyalty(s, k, far).find(({ key }) => key === 'governor')?.points ?? 0;
    p.temper.fill(0);
    p.temper[TEMPER.empathy] = p.temper[TEMPER.charisma] = 1;
    const loved = points();
    p.temper[TEMPER.empathy] = p.temper[TEMPER.charisma] = -1;
    p.temper[TEMPER.greed] = 1;
    expect(loved).toBeGreaterThan(points() + 4);
    const card = JSON.stringify(describeCity(s, far));
    expect(card).toContain(p.name);
    expect(JSON.stringify(describePerson(s, slotOf(s, p), false))).toContain(`Governor of ${far.name}`);
  });
});

describe('the panel', () => {
  it('has whole sentences for every form and every law', () => {
    const { s, k, st } = realm(60, 7);
    for (let form = 0; form < FORM_DEFS.length; form++) {
      st.form = form;
      for (let topic = 0; topic < STATUTES.length; topic++) st.laws[topic] = form % CHOICES[topic].length;
      tune(st);
      st.bodies.length = 0;
      convene(s, k, st);
      st.next = (form + 1) % FORM_DEFS.length;
      propose(s, st, factsOf(s, k, st), form % STATUTES.length, 1);
      const text = JSON.stringify(governmentView(s, k));
      expect(text).not.toMatch(/undefined|NaN|\{\w+\}/);
      expect(text.length).toBeGreaterThan(1500);
    }
  });
});
