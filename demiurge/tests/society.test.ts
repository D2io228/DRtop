import { describe, expect, it, vi } from 'vitest';
import { BUILDING, CLANS, CLASS, FIRST_RACE, GOOD, JOB, PEERAGE, TEMPER, TICKS_PER_YEAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import type { Family } from '../src/family/Families';
import { slotOf, type Person } from '../src/folk/Person';
import { describeCity } from '../src/inspect/city';
import { describeLine } from '../src/inspect/line';
import { describePerson } from '../src/inspect/person';
import type { InspectorModel } from '../src/inspect/model';
import { strike } from '../src/mind/Dealings';
import { wed, weighMatch } from '../src/folk/Couples';
import type { Clan } from '../src/society/Clan';
import { act } from '../src/society/ClanAims';
import { place, rankOf } from '../src/society/Honor';
import { keepPeer, raisePeer } from '../src/society/Peerage';
import { build, flat, realmOf, run, town } from './worlds';

const texts = (model: InspectorModel | null): string => (model?.sections ?? []).flatMap(({ label, rows }) => [label, ...rows.map((r) => `${r.label}: ${r.value} ${(r.links ?? []).map((l) => l.name).join(', ')} ${r.why ?? ''}`)]).join('\n');

/** A town whose people have never met: everybody lives alone and has a name of their own. */
function folk(people = 24): { s: Sim; c: City; who: Person[] } {
  const s = flat();
  const c = town(s, people);
  const who = c.members.map((i) => s.folk.of(s, i)).filter((p) => p.id !== realmOf(s, c).ruler?.person);
  return { s, c, who };
}

const home = (s: Sim, p: Person): Family => {
  const f = s.families.of(p);
  if (!f) throw new Error('no family');
  return f;
};

/** So many families of one name in a town. */
function kin(s: Sim, who: Person[], families: number, each: number): Clan {
  const [{ line }] = who;
  for (let n = 0; n < families; n++) {
    const people = who.splice(0, each);
    const f = home(s, people[0]);
    for (const p of people) {
      p.line = line;
      s.families.enter(f, p);
    }
    f.line = line;
  }
  s.tick = Math.ceil(s.tick / (CLANS.every * CLANS.turns)) * CLANS.every * CLANS.turns;
  s.clans.tick(s);
  const clan = s.clans.of(line);
  if (!clan) throw new Error('no clan');
  return clan;
}

describe('classes', () => {
  it('follow from what somebody does, owns and is called', () => {
    const { s, c, who } = folk();
    const [p] = who;
    const f = home(s, p);
    const as = (job: number): number => {
      p.skills.fill(0);
      p.skills[job] = 0.6;
      f.trade = job;
      place(s, f, 0.5);
      return f.rank;
    };
    expect(as(JOB.farmer)).toBe(CLASS.peasants);
    expect(as(JOB.miner)).toBe(CLASS.workers);
    expect(as(JOB.smith)).toBe(CLASS.crafts);
    expect(as(JOB.priest)).toBe(CLASS.clergy);
    f.poor = 0.9;
    expect(as(JOB.farmer)).toBe(CLASS.destitute);
    f.poor = 0;
    // Two workshops make a merchant of a smith.
    for (const [type, x] of [[BUILDING.smithy, 110], [BUILDING.bakery, 116]] as const) s.families.own(f, build(s, c, type, x, 92).id, s);
    expect(as(JOB.smith)).toBe(CLASS.merchants);
    expect(f.past.length).toBeGreaterThan(4);
    const ruler = s.folk.get(realmOf(s, c).ruler?.person ?? 0);
    if (!ruler) throw new Error('no ruler');
    expect(rankOf(s, ruler)).toBe(CLASS.royal);
    expect(texts(describePerson(s, slotOf(s, p), false))).toMatch(/Class: Merchants .*until year/);
    expect(texts(describeCity(s, c))).toMatch(/Society/);
  });

  it('honor grows slowly, with money, buildings and deeds', () => {
    const { s, c, who } = folk();
    const f = home(s, who[0]);
    place(s, f, 0.5);
    const before = f.honor;
    f.purse = 4000;
    s.families.own(f, build(s, c, BUILDING.manor, 110, 92).id, s);
    who[0].renown = 100;
    place(s, f, 0.5);
    const soon = f.honor;
    for (let n = 0; n < 20; n++) place(s, f, 0.5);
    expect(soon).toBeGreaterThan(before);
    expect(f.honor).toBeGreaterThan(soon + 0.1);
  });
});

describe('nobility', () => {
  it('a family of peasants is raised by its ruler, and is forgotten when it has nothing left', () => {
    const { s, c, who } = folk();
    const k = realmOf(s, c);
    const f = home(s, who[0]);
    const seen: string[] = [];
    for (const type of ['family.ennobled', 'family.disgraced'] as const) s.events.on(type, ({ data }) => seen.push(`${type} ${String(data?.name)}`));
    f.trade = JOB.farmer;
    who[0].skills[JOB.farmer] = 0.9;
    place(s, f, 0.5);
    expect(f.rank).toBe(CLASS.peasants);
    s.tick += PEERAGE.every * TICKS_PER_YEAR + 1;
    expect(raisePeer(s, k)).toBeNull();
    f.purse = 2000;
    who[0].renown = 90;
    for (let n = 0; n < 3; n++) s.families.own(f, build(s, c, BUILDING.house, 108 + n * 4, 92).id, s);
    for (let n = 0; n < 12; n++) place(s, f, 0.5);
    expect(raisePeer(s, k)).toBe(f);
    expect(f.noble).toBeGreaterThan(0);
    place(s, f, 0.5);
    expect(f.rank).toBe(CLASS.nobles);
    // One letter at a time.
    expect(raisePeer(s, k)).toBeNull();
    f.estate.length = 0;
    f.purse = 0;
    f.poor = 0.8;
    for (let n = 0; n < PEERAGE.years * 2 + 2; n++) {
      s.tick += TICKS_PER_YEAR / 2;
      c.coffer = 0;
      keepPeer(s, f, 0.5);
    }
    expect(f.noble).toBe(-1);
    s.events.flush();
    expect(seen).toHaveLength(2);
  });
});

describe('clans', () => {
  it('begin when a name is borne by many, have a head, and help their poor', () => {
    const { s, who } = folk(30);
    const clan = kin(s, who, 3, 3);
    expect(clan.families).toBe(3);
    expect(clan.living).toBe(9);
    const first = s.folk.get(clan.head);
    expect(first?.line).toBe(clan.line);
    const [rich, poor] = s.clans.homesOf(clan);
    rich.purse = 3000;
    poor.purse = 0;
    poor.poor = 0.8;
    clan.chest = 0;
    act(s, clan, 0.5);
    expect(clan.chest).toBeGreaterThan(20);
    act(s, clan, 0.5);
    expect(poor.purse).toBeGreaterThan(0);
    // The head dies; somebody else speaks for them.
    s.animals.kill(s, slotOf(s, first), 'age');
    s.tick += CLANS.every * CLANS.turns;
    s.clans.tick(s);
    for (let n = 0; n < CLANS.turns; n++) {
      s.tick += CLANS.every;
      s.clans.tick(s);
    }
    expect(clan.head).not.toBe(first?.id);
    expect(clan.heads).toHaveLength(2);
    expect(texts(describeLine(s, s.families.line(clan.line) as never))).toMatch(/Head of the clan/);
  });

  function two(): { s: Sim; a: Clan; b: Clan; p: Person; o: Person } {
    const { s, who } = folk(30);
    const a = kin(s, who, 3, 3);
    const b = kin(s, who, 3, 3);
    const [p, o] = [a, b].map((clan) => s.folk.get(s.clans.homesOf(clan)[1].head) as Person);
    return { s, a, b, p, o };
  }
  const round = (s: Sim): void => {
    for (let n = 0; n < CLANS.turns; n++) {
      s.tick += CLANS.every;
      s.clans.tick(s);
    }
  };

  it('blood between them is a feud, and a wedding ends it', () => {
    const { s, a, b, p, o } = two();
    const seen: string[] = [];
    for (const type of ['clan.feud', 'clan.peace'] as const) s.events.on(type, ({ data }) => seen.push(`${type} ${String(data?.how ?? '')}`));
    const [i, j] = [slotOf(s, p), slotOf(s, o)];
    s.animals.pool.health[j] = 0.01;
    strike(s, i, j, p, o);
    expect(o.died).toBeGreaterThanOrEqual(0);
    round(s);
    const pact = s.clans.pact(a.id, b.id);
    expect(pact?.feud).toBeGreaterThanOrEqual(0);
    s.events.flush();
    expect(seen[0]).toBe('clan.feud ');
    // Now a match between the two names has to overcome a lot.
    const singles = (clan: Clan, female: boolean): Person[] => s.clans.homesOf(clan).flatMap((f) => f.members.map((id) => s.folk.get(id) as Person)).filter((q) => q.died < 0 && q.female === female);
    const [x, y] = [singles(a, true)[0], singles(b, false)[0]];
    expect(weighMatch(s, slotOf(s, x), slotOf(s, y)).some(({ key }) => key === 'feud')).toBe(true);
    wed(s, slotOf(s, x), slotOf(s, y), 'spark');
    expect(pact?.feud).toBe(-1);
    s.events.flush();
    expect(seen[1]).toBe('clan.peace wedding');
  });

  it('whoever is the hottest of them goes for the others, and strikes', { timeout: 40000 }, () => {
    const { s, a, b, p, o } = two();
    s.clans.between(s, p, o, 'blood');
    round(s);
    const pact = s.clans.pact(a.id, b.id);
    if (!pact) throw new Error('no pact');
    expect(pact.feud).toBeGreaterThanOrEqual(0);
    for (const { members } of s.clans.homesOf(a)) for (const id of members) {
      const one = s.folk.get(id);
      if (one) [one.temper[TEMPER.aggression], one.temper[TEMPER.courage], one.temper[TEMPER.empathy]] = [1, 1, 0];
    }
    const chance = vi.spyOn(s.rng, 'chance').mockReturnValue(true);
    act(s, a, 0.5);
    chance.mockRestore();
    expect(a.aim).toBe('revenge');
    expect(s.clans.hunts.length).toBeGreaterThan(0);
    const { by, prey } = s.clans.hunts[s.clans.hunts.length - 1];
    const roots = pact.roots.length;
    for (let t = 0; t < CLANS.hunt && s.clans.hunts.some((one) => one.by === by && one.prey === prey); t += 10) run(s, 10);
    expect(s.clans.hunts.some((one) => one.by === by && one.prey === prey)).toBe(false);
    // They have not simply given up: there is a new entry in the book of the two names.
    expect(pact.roots.slice(roots).some(({ key }) => key === 'blow' || key === 'blood')).toBe(true);
  });

  it('those who are tired of it pay gold for peace', () => {
    const { s, a, b, p, o } = two();
    s.clans.between(s, p, o, 'blood');
    round(s);
    const pact = s.clans.pact(a.id, b.id);
    if (!pact) throw new Error('no pact');
    expect(pact.feud).toBeGreaterThanOrEqual(0);
    pact.dead = 6;
    a.chest = 400;
    for (const clan of [a, b]) {
      const head = s.folk.get(clan.head);
      head?.temper.fill(0.5);
      if (head) head.temper[TEMPER.empathy] = 1;
      if (head) head.temper[TEMPER.aggression] = 0;
    }
    const gold = vi.spyOn(s.rng, 'float').mockReturnValue(0.99);
    act(s, a, 0.5);
    gold.mockRestore();
    expect(pact.feud).toBe(-1);
    expect(a.chest).toBeLessThan(300);
    expect(b.chest).toBeGreaterThan(100);
  });
});

it('the first race stays where it is', () => expect(FIRST_RACE + GOOD.grain).toBe(7));
