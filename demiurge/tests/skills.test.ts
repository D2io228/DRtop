import { describe, expect, it } from 'vitest';
import { mightOf } from '../src/civ/Combat';
import { choose } from '../src/civ/Vocation';
import { work } from '../src/civ/Work';
import { paceOf, practise, pastOf, gradeOf, levelOf, tradesOf } from '../src/folk/Skill';
import { felled, honor, fameOf } from '../src/folk/Deeds';
import { EARNED } from '../src/folk/Titles';
import { countOf, type Person } from '../src/folk/Person';
import { FIRST_RACE, AIM, BUILDING, FAME, FEATS, FEATS_MOST, GRADES, JOB, JOBS, MASTER, RENOWN, STEP, TICKS_PER_YEAR, TITLES, TRAITS, yearsToTicks, type TitleKey } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { en } from '../src/engine/strings/en';
import { deedText } from '../src/inspect/deeds';
import { fullName } from '../src/inspect/names';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { claimants } from '../src/realm/Succession';
import { weighLoyalty } from '../src/realm/Loyalty';
import { flat, realmOf, run, town } from './worlds';

const TITLE = Object.fromEntries(TITLES.map(({ key }, n) => [key, n])) as Record<TitleKey, number>;
const person = (s: Sim, i: number): Person => s.folk.of(s, i);

/** Everybody in a town knows as much as the first one about everything, and has the same nature. */
function level(s: Sim, members: readonly number[], to: number): void {
  const { pool } = s.animals;
  for (const i of members) {
    person(s, i).skills.fill(to);
    pool.toil[i] = pool.wits[i] = pool.force[i] = pool.heart[i] = 0;
  }
}

describe('skills', () => {
  it('make a master visibly faster than a beginner', () => {
    // The same person at the same building site, with everything it takes: how much gets done?
    const built = [0, 1].map((to) => {
      const s = flat();
      const c = town(s, 8);
      const { pool } = s.animals;
      // Whoever works at the middle of the front.
      const i = c.members.find((j) => j % 5 === 1) ?? 0;
      const b = s.buildings.begin(s, { type: BUILDING.barracks, race: 0, look: 0, color: 0, x: 118, y: 100, city: c.id });
      b.wood = b.stone = 1000;
      pool.x[i] = b.x + b.w / 2;
      pool.y[i] = b.y + b.h + 0.3;
      pool.job[i] = pool.task[i] = JOB.builder;
      pool.spot[i] = b.id;
      pool.step[i] = STEP.labor;
      let done = 0;
      for (let n = 0; n < 400; n++) {
        level(s, [i], to);
        work(s, i, c);
        done += b.progress;
        b.progress = 0;
      }
      return done;
    });
    expect(built[0]).toBeGreaterThan(1);
    expect(built[1] / built[0]).toBeGreaterThan(1.35);
  });

  it('grow with use, slower the more is known, and faster where a master is at work', () => {
    const s = flat();
    const c = town(s, 10);
    const [a, b] = c.members;
    level(s, c.members, 0);
    for (let n = 0; n < 60; n++) practise(s, a, JOB.smith);
    const first = levelOf(s, a, JOB.smith);
    for (let n = 0; n < 60; n++) practise(s, a, JOB.smith);
    expect(first).toBeGreaterThan(0);
    expect(levelOf(s, a, JOB.smith) - first).toBeLessThan(first);
    expect(levelOf(s, a, JOB.miner)).toBe(0);
    c.masters[JOB.smith] = 1;
    for (let n = 0; n < 60; n++) practise(s, b, JOB.smith);
    expect(levelOf(s, b, JOB.smith) / first).toBeGreaterThan(1.3);
    expect(paceOf(s, a, JOB.smith)).toBeGreaterThan(paceOf(s, b, JOB.hunter));
  });

  it('are known to grown people of the first days, not to children, and draw people to their trade', () => {
    const s = flat();
    const c = town(s, 12);
    const child = new Float32Array(JOBS.length);
    pastOf(child, 77, 0, 3);
    expect(Math.max(...child)).toBe(0);
    const elder = s.animals.spawn(s, FIRST_RACE, c.x + 4, c.y + 4);
    s.animals.pool.age[elder] = 24;
    expect(tradesOf(person(s, elder)).length).toBeGreaterThan(0);
    level(s, c.members, 0);
    const [i] = c.members;
    person(s, i).skills[JOB.hunter] = 0.9;
    s.animals.pool.job[i] = JOB.none;
    person(s, i).temper.fill(0.5);
    person(s, i).aim = AIM.content;
    const family = s.families.of(person(s, i));
    if (family) family.trade = JOB.none;
    const left = new Int16Array(JOBS.length).fill(3);
    expect(JOBS[choose(s, c, i, left)]).toBe('hunter');
    left[JOB.hunter] = 0;
    expect(JOBS[choose(s, c, i, left)]).not.toBe('hunter');
  });

  it('count in a fight and on the throne', () => {
    const s = flat();
    const c = town(s, 20);
    const [i] = c.members;
    person(s, i).skills[JOB.soldier] = 0;
    const raw = mightOf(s, i);
    person(s, i).skills[JOB.soldier] = 1;
    expect(mightOf(s, i)).toBeGreaterThan(raw * 1.15);
    const k = realmOf(s, c);
    run(s, 80);
    const ruler = s.animals.pool.resolve(k.ruler?.handle ?? -1);
    const craft = (to: number): number => {
      person(s, ruler).skills[JOB.ruler] = to;
      return weighLoyalty(s, k, c).find(({ key }) => key === 'craft')?.points ?? 0;
    };
    expect(craft(1)).toBeGreaterThan(0);
    expect(craft(0)).toBeLessThan(0);
  });

  it('make masters: the town knows them, and hears of it', () => {
    const s = flat();
    const c = town(s, 14);
    const [i] = c.members;
    const p = person(s, i);
    const heard: number[] = [];
    s.events.on('person.mastered', ({ data }) => heard.push(Number(data?.person)));
    p.skills[JOB.scholar] = MASTER - 0.0001;
    practise(s, i, JOB.scholar);
    run(s, 1);
    expect(heard).toEqual([p.id]);
    expect(countOf(p, 'master', 'scholar')).toBe(1);
    expect(p.title).toBe(TITLE.learned);
    practise(s, i, JOB.scholar);
    expect(countOf(p, 'master')).toBe(1);
    s.animals.pool.job[i] = JOB.scholar;
    const rows = describeCity(s, c).sections.flatMap((section) => section.rows);
    expect(rows.find((row) => row.label === t('inspect.city.masters'))?.links?.map(({ id }) => id)).toContain(p.id);
  });
});

describe('deeds', () => {
  it('are remembered, counted together, and only so many of them', () => {
    const s = flat();
    const c = town(s, 10);
    const p = person(s, c.members[0]);
    honor(s, p, 'foe');
    const { tick } = s;
    run(s, 50);
    honor(s, p, 'foe');
    expect(p.deeds.filter(({ key }) => FEATS[key].key === 'foe')).toEqual([{ key: 2 + 1, about: '', n: 2, first: tick, last: tick + 50 }].map((deed) => ({ ...deed, key: p.deeds[0].key })));
    honor(s, p, 'dragon', 'Smolder');
    for (let n = 0; n < 40; n++) honor(s, p, 'pact', `Realm ${n}`);
    expect(p.deeds.length).toBeLessThanOrEqual(FEATS_MOST);
    expect(countOf(p, 'dragon', 'Smolder')).toBe(1);
    expect(fameOf(p)).toBe('legendary');
    expect(p.title).toBe(TITLE.dragonslayer);
  });

  it('give a name only to those who have done what it says', () => {
    const s = flat();
    town(s, 60);
    run(s, yearsToTicks(12));
    let named = 0;
    for (const p of s.folk.all) {
      if (!p || p.title < 0) continue;
      named++;
      expect(EARNED[TITLES[p.title].key](p), fullName(p)).toBe(true);
      expect(p.deeds.length).toBeGreaterThan(0);
    }
    expect(named).toBeGreaterThan(1);
  });

  it('tell the bold from the terrible, and a great name replaces a small one', () => {
    const s = flat();
    const c = town(s, 12);
    const trait = (key: string): number => TRAITS.findIndex((def) => def.key === key);
    const names = (['brave', 'cruel', 'lucky'] as const).map((key, n) => {
      const p = person(s, c.members[n]);
      (p.traits as number[]).splice(0, 9, trait(key));
      p.skills.fill(0);
      p.title = -1;
      for (let k = 0; k < RENOWN.foes; k++) honor(s, p, 'foe');
      return TITLES[p.title].key;
    });
    expect(names).toEqual(['bold', 'terrible', 'fierce']);
    const p = person(s, c.members[0]);
    honor(s, p, 'settler', 'Newtown');
    expect(TITLES[p.title].key).toBe('bold');
    honor(s, p, 'city', 'Oldtown');
    honor(s, p, 'city', 'Oldtown');
    expect(fullName(p)).toBe(`${p.name} the Conqueror`);
  });

  it('never call two neighbors the same, and tell a fight with somebody great from others', () => {
    const s = flat();
    const c = town(s, 12);
    run(s, 80);
    const { pool } = s.animals;
    const [a, b, foe] = c.members.filter((i) => pool.job[i] !== JOB.ruler);
    for (const i of [a, b, foe]) person(s, i).title = -1;
    for (const i of c.members) person(s, i).skills.fill(0);
    honor(s, person(s, a), 'settler', 'Here');
    honor(s, person(s, b), 'settler', 'Here');
    expect(person(s, a).title).toBe(TITLE.pathfinder);
    expect(person(s, b).title).toBe(-1);
    pool.hero[foe] = 1;
    felled(s, b, foe);
    expect(countOf(person(s, b), 'champion', person(s, foe).name)).toBe(1);
    expect(person(s, b).title).toBe(TITLE.kingslayer);
  });

  it('weigh when a crown is given away', () => {
    const s = flat();
    const c = town(s, 20);
    run(s, 80);
    const k = realmOf(s, c);
    const p = person(s, c.members.find((i) => s.animals.pool.job[i] !== JOB.ruler) ?? 0);
    const before = claimants(s, k).find(({ i }) => person(s, i) === p)?.points ?? 0;
    p.renown += 30;
    const after = claimants(s, k).find(({ i }) => person(s, i) === p)?.points ?? 0;
    expect(after - before).toBeCloseTo(30 * RENOWN.claim[0], 3);
  });
});

describe('the Inspector', () => {
  const s = flat();
  const c = town(s, 20);
  run(s, 80);
  const { pool } = s.animals;
  const i = c.members.find((j) => pool.job[j] !== JOB.ruler && pool.job[j] !== JOB.none) ?? 0;

  it('shows trades with a grade, deeds with their years, and the name others use', () => {
    const p = person(s, i);
    p.skills.fill(0);
    p.skills[JOB.smith] = 0.7;
    p.title = -1;
    p.deeds.length = 0;
    honor(s, p, 'dragon', 'Smolder');
    const model = describePerson(s, i, false);
    expect(model.title).toBe(`${p.name} Dragonslayer`);
    const row = (label: string) => model.sections.flatMap(({ rows }) => rows).find((r) => r.label === label);
    expect(row('Smith')).toMatchObject({ value: 'Skilled', bar: expect.closeTo(0.7, 3) });
    expect(row('Slew Smolder, the dragon')?.why).toBe(`Year ${Math.floor(s.tick / TICKS_PER_YEAR) + 1}`);
    expect(row('Renown')?.why).toMatch(/Dragonslayer/);
  });

  it('has words for every deed, every title and every grade', () => {
    for (const { key } of FEATS) {
      const about = key === 'master' ? 'smith' : key === 'age' ? 'iron' : key === 'built' ? 'temple' : key === 'beast' ? 'bear' : key === 'discovery' || key === 'insight' ? 'tally' : 'Somewhere';
      for (const n of [1, 3]) {
        const text = deedText({ key: FEATS.findIndex((def) => def.key === key), about, n, first: 0, last: 0 });
        expect(text).not.toMatch(/[{}]|undefined|deed\./);
      }
    }
    for (const { key } of TITLES) expect([en[`epithet.${key}`], en[`epithet.${key}.why`]].every(Boolean)).toBe(true);
    for (const { key, from } of GRADES) expect(gradeOf(from)).toBe(key);
    for (const { key } of FAME) expect(en[`fame.${key}`]).toBeTruthy();
  });
});
