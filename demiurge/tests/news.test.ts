import { describe, expect, it } from 'vitest';
import { Ear } from '../src/audio/Ear';
import { strifeOf } from '../src/audio/WarDrums';
import { FIELD, MUSIC, TICKS_PER_YEAR, WAR } from '../src/engine/config';
import type { Game } from '../src/engine/Game';
import type { Sim } from '../src/engine/Sim';
import { Toasts, type ToastView } from '../src/engine/Toasts';
import { reportNews } from '../src/engine/WorldNews';
import { courseOf } from '../src/inspect/course';
import { fullName } from '../src/inspect/names';
import { describeTile } from '../src/inspect/tile';
import { pastWars, warView } from '../src/inspect/war';
import { CHAPTERS } from '../src/realm/Course';
import { ageOf } from '../src/war/Battlefield';
import { planOf } from '../src/war/Strategy';
import { wed } from '../src/folk/Couples';
import { rulerOf } from '../src/realm/Rulers';
import { FLAG } from '../src/sim/Creatures';
import { courts, flat, run } from './worlds';

/** Everything a player reads and sees called out while a world goes on. */
function reader(s: Sim): { read: string[]; told: string[]; called: string[]; go: (ticks: number) => void } {
  const read: string[] = [];
  /** Small news too, even if graver ones leave it no room. */
  const told: string[] = [];
  const called: string[] = [];
  const toasts = new Toasts((views: readonly ToastView[]) => {
    for (const { text, leaving } of views) if (!leaving && read.at(-1) !== text && !read.includes(text)) read.push(text);
  });
  const push = toasts.push.bind(toasts);
  toasts.push = (spec) => {
    told.push(spec.text(1));
    push(spec);
  };
  const g = { forward: { active: false }, sim: s, toasts, stage: { fx: { labels: { add: (text: string) => called.push(text) } } } };
  reportNews(g as unknown as Game, s);
  return {
    read, told, called,
    go: (ticks) => {
      for (let k = 0; k < ticks; k++) {
        s.step();
        toasts.update(50);
      }
    },
  };
}

/** Two armies on their way to each other, and what is told about them until peace is made. */
function campaign() {
  const world = courts(0, 3, 90, 60);
  const { s, a, b } = world;
  const news = reader(s);
  const war = s.wars.declare(s, a, b);
  for (const k of [a, b]) {
    const plan = planOf(s, k);
    if (plan) s.armies.raise(s, k, plan);
  }
  for (let n = 0; n < 400 && s.battles.fields.length === 0; n++) news.go(10);
  return { ...world, war, ...news };
}

describe('the news of a war', () => {
  const { s, a, b, war, read, told, called, go } = campaign();
  const [field] = s.battles.fields;
  const middle = field ? s.world.at(field.x, field.y) : -1;
  const during = courseOf(war);

  it('tells who began it and why, who marched, and who won the battle', () => {
    expect(read[0]).toMatch(new RegExp(`^${a.name} declares war on ${b.name} `));
    expect(read.some((text) => text.includes(`people of ${a.name} march on`))).toBe(true);
    expect(told.some((text) => /meet in battle near/.test(text))).toBe(true);
    expect(read.some((text) => /^.* (beats?|drives?) .* near /.test(text))).toBe(true);
    expect(called).toEqual(expect.arrayContaining(['War!', 'To the banner!', 'To battle!', 'They run!']));
    for (const text of [...read, ...called]) expect(text).not.toMatch(/[{}]|undefined|NaN/);
  });

  it('keeps the same story in the war itself, the latest first, and each battle once', () => {
    expect(during.at(-1)?.text).toBe(read[0]);
    expect(during.filter(({ text }) => /meet in battle/.test(text))).toEqual([]);
    expect(during.filter(({ text }) => /(beats?|drives?) .* near /.test(text))).toHaveLength(1);
    expect(during.every(({ when }) => /^(Spring|Summer|Autumn|Winter) \d+$/.test(when))).toBe(true);
    expect(warView(s, war).course).toBe(during);
  });

  it('shows where the battle was, and says so when somebody asks', () => {
    expect(field).toMatchObject({ war: war.id, people: expect.any(Number) as number });
    expect([field.winner, field.loser].sort()).toEqual([a.name, b.name].sort());
    const place = describeTile(s, middle).sections.find(({ label }) => label === 'What happened here');
    expect(place?.rows[0].label).toBe(`Battle of ${field.place}`);
    expect(place?.rows[0].why).toContain(field.winner);
  });

  it('ends with the peace, and goes on being remembered', () => {
    expect(pastWars(s)).toEqual([]);
    s.wars.end(s, war);
    go(160);
    expect(s.wars.list).toEqual([]);
    const [past] = pastWars(s);
    expect(past.names).toEqual([a.name, b.name]);
    // What else has happened may be told first.
    expect(read.slice(-4)).toContain(past.end);
    expect(past.course.length).toBeGreaterThan(during.length);
    expect(pastWars(s, a.id)).toHaveLength(1);
    expect(pastWars(s, 99)).toEqual([]);
  });
});

describe('the story of a war', () => {
  it('forgets small things first, and never how it began', () => {
    const { s, a, b } = courts(0, 0, 60, 14);
    const war = s.wars.declare(s, a, b);
    run(s, 1);
    for (let n = 0; n < WAR.course; n++) s.events.emit('refugees.fled', 1, { war: war.id, from: 'X', people: n, to: '' }, 1, 1);
    s.events.emit('city.razed', 3, { war: war.id, city: 1, name: 'X', from: 'Y', by: 'Z', people: 3 }, 1, 1);
    s.events.flush();
    expect(war.course).toHaveLength(WAR.course);
    expect(war.course[0].type).toBe('war.declared');
    expect(war.course.at(-1)?.type).toBe('city.razed');
    expect(courseOf(war)).toBe(courseOf(war));
  });

  it('has words for everything that can happen in it', () => {
    const { s, a, b } = courts(0, 0, 60, 14);
    const war = s.wars.declare(s, a, b);
    const data = {
      war: war.id, from: 'A', to: 'B', cause: 0, name: 'C', side: 'D', vassal: 0, people: 3, raised: 5, goal: 'E', general: 'F', next: 'G', one: 'H', other: 'I', place: 'J',
      winner: 'K', loser: 'L', fallen: 2, by: 'M', cities: '', tribute: 0, throne: 0,
    };
    for (const type of CHAPTERS) s.events.emit(type, 2, data, 1, 1);
    s.events.flush();
    expect(war.course.length).toBeGreaterThan(CHAPTERS.length - 2);
    for (const { text } of courseOf(war)) expect(text).toMatch(/^[^{}]{8,}$/);
  });
});

describe('an old battlefield', () => {
  it('is overgrown after some years, and the eraser clears it at once', () => {
    const s = flat();
    const field = { id: 1, war: 1, x: 100, y: 100, tick: 0, place: 'X', winner: 'A', loser: 'B', colors: [1, 2], people: 20, fallen: 4, radius: 4 } as const;
    s.battles.fields.push(field, { ...field, id: 2, x: 200, tick: TICKS_PER_YEAR });
    expect(ageOf(field, (FIELD.years * TICKS_PER_YEAR) / 2)).toBeCloseTo(0.5);
    s.tick = FIELD.years * TICKS_PER_YEAR;
    s.battles.tick(s);
    expect(s.battles.fields.map(({ id }) => id)).toEqual([2]);
    expect(s.battles.clear(s, (x) => x < 150)).toBe(0);
    expect(s.battles.clear(s, (x) => x > 150)).toBe(1);
    expect(s.battles.fields).toEqual([]);
  });
});

describe('the drums of war', () => {
  it('are loud over a battle, faint far away, and silent in peace', () => {
    const { s, a, b } = courts(0, 3, 90, 60);
    const ear = Object.assign(new Ear(), { x: 0, y: 0, halfW: 5, halfH: 5, zoom: 10 });
    expect(strifeOf(s, ear)).toBe(0);
    s.wars.declare(s, a, b);
    for (const k of [a, b]) {
      const plan = planOf(s, k);
      if (plan) s.armies.raise(s, k, plan);
    }
    for (let n = 0; n < 3000 && s.battles.list.length === 0; n++) run(s, 1);
    const [battle] = s.battles.list;
    expect(strifeOf(s, ear)).toBeCloseTo(MUSIC.afar);
    ear.x = battle.x;
    ear.y = battle.y;
    expect(strifeOf(s, ear)).toBe(1);
  });
});

describe('the news from a court', () => {
  it('tell whom a ruler marries, and nothing about the weddings of others', () => {
    const { s, a } = courts(0, 3, 90, 60);
    const { read, go } = reader(s);
    const { pool } = s.animals;
    const ruler = rulerOf(s, a);
    const woman = (i: number): number => pool.flags[i] & FLAG.female;
    const members = s.cities.list.flatMap((c) => (c.realm === a.id ? c.members : [])).filter((i) => i !== ruler);
    const bride = members.find((i) => woman(i) !== woman(ruler)) ?? -1;
    const [one, two] = [members.find((i) => i !== bride && woman(i)) ?? -1, members.find((i) => i !== bride && !woman(i)) ?? -1];
    for (const i of [ruler, bride, one, two]) {
      pool.mate[i] = 0xffffffff | 0;
      s.folk.of(s, i).marriages.length = 0;
    }
    wed(s, one, two, 'only');
    wed(s, bride, ruler, 'fame');
    go(4);
    expect(read.filter((text) => text.includes(' marries '))).toHaveLength(1);
    expect(read.some((text) => text.endsWith(`${fullName(s.folk.of(s, ruler))} of ${a.name} marries ${s.folk.of(s, bride).name}`))).toBe(true);
  });
});
