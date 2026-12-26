import { describe, expect, it, vi } from 'vitest';
import { courts, flat, run, town } from './worlds';
import { CALLINGS, CALLING_OF, ERAS, FEATS, FIRST_RACE, JOB, LEGENDS, PERSON, PORTRAIT, RACES, TICKS_PER_YEAR } from '../src/engine/config';
import type { Game } from '../src/engine/Game';
import { Reader } from '../src/engine/Reader';
import type { Sim } from '../src/engine/Sim';
import { honor } from '../src/folk/Deeds';
import { GOLDEN, guiseOf, likenessOf, type Likeness } from '../src/folk/Guise';
import { slotOf, type Person } from '../src/folk/Person';
import { callingOf, greatest, legendRow, notable, relativesOf } from '../src/inspect/legends';
import { storyOf } from '../src/inspect/story';
import { bakePerson, paletteOf, personAnchor, personFrames } from '../src/render/art/people';
import { FRAME } from '../src/render/art/poses';
import { kingdomRamp } from '../src/render/Palette';
import { paintPortrait } from '../src/render/Portraits';
import { rulerOf } from '../src/realm/Rulers';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const [HUMAN, ELF] = [0, 1];
const plain: Likeness = { race: HUMAN, female: false, looks: 0, age: 0, banner: 1, job: JOB.none, bow: false, helmet: false, metal: 0, sick: false, gone: false, legend: false };
const painted = (of: Partial<Likeness>): string => paintPortrait({ ...plain, ...of }).pixels.join();

describe('a portrait', () => {
  it('shows the same figure that walks through the world', () => {
    for (const [race, { key }] of RACES.entries()) {
      for (const age of [0, 1, 2]) {
        for (const female of [false, true]) {
          const { pixels, w, h } = paintPortrait({ ...plain, race, age, female, looks: 5, banner: 3 });
          expect([w, h]).toEqual([PORTRAIT.size, PORTRAIT.size]);
          expect(pixels.every((color) => color >>> 24 === 255)).toBe(true);
          const body = bakePerson(personFrames(key, age, female)[FRAME.idle], paletteOf(FIRST_RACE + race, 5, age, 3, false));
          const [left, top] = [(PORTRAIT.size >> 1) - Math.floor(personAnchor(key)), PORTRAIT.feet - body.h + 1];
          for (let y = 0; y < body.h; y++) {
            for (let x = 0; x < body.w; x++) {
              const color = body.pixels[y * body.w + x];
              if (color !== 0) expect(pixels[(top + y) * w + left + x]).toBe(color);
            }
          }
        }
      }
    }
  });

  it('changes with everything that changes a person', () => {
    const all = [
      {}, { female: true }, { looks: 1 }, { race: ELF }, { age: 1 }, { age: 2 }, { banner: 2 }, { banner: 0 }, { sick: true }, { gone: true }, { legend: true }, { job: JOB.ruler }, { job: JOB.smith }, { job: JOB.priest },
      { job: JOB.soldier }, { job: JOB.soldier, helmet: true }, { job: JOB.soldier, helmet: true, metal: 2 }, { job: JOB.soldier, helmet: true, metal: GOLDEN }, { job: JOB.soldier, bow: true },
    ].map(painted);
    expect(new Set(all).size).toBe(all.length);
    expect(GOLDEN).toBe(ERAS.length);
    // Children hold no tools.
    expect(painted({ age: 1, job: JOB.smith })).toBe(painted({ age: 1 }));
  });
});

describe('how somebody looked', () => {
  it('is remembered beyond their death: crown, colors and grey hair', () => {
    const { s, a, b, from } = courts(HUMAN, ELF);
    const i = rulerOf(s, a);
    const ruler = s.folk.of(s, i);
    s.animals.pool.age[i] = s.animals.pool.life[i] * 0.9;
    const before = guiseOf(s, i);
    expect(before).toMatchObject({ job: JOB.ruler, age: 2, banner: from.color, helmet: false });
    expect(ruler.guise).toBeNull();
    s.animals.kill(s, i, 'age');
    expect(ruler.guise).toEqual(before);
    s.kingdoms.move(s, from, b);
    run(s, TICKS_PER_YEAR * 2);
    expect(slotOf(s, ruler)).toBe(-1);
    expect(likenessOf(s, ruler)).toMatchObject({ ...before, gone: true, race: HUMAN, female: ruler.female, looks: ruler.looks });
    expect(paintPortrait(likenessOf(s, ruler)).pixels).toContain(kingdomRamp(before.banner - 1).pixels[2]);
  });
});

const people = (s: Sim): Person[] => s.folk.all.filter((p): p is Person => p !== null);

describe('the notable people', () => {
  it('are exactly those with a name, the most famous first', () => {
    const { s, a, b, from } = courts(HUMAN, ELF);
    const [one, two, three, four] = from.members.filter((i) => i !== rulerOf(s, a)).map((i) => s.folk.of(s, i));
    honor(s, one, 'dragon', 'Vormoth');
    for (let n = 0; n < 60; n++) honor(s, two, 'convert');
    for (let n = 0; n < 3; n++) honor(s, three, 'master', ['smith', 'miner', 'farmer'][n]);
    honor(s, four, 'journey');
    const list = notable(s, 'all', CALLINGS);
    expect(list).toEqual(people(s).filter(({ renown }) => renown >= LEGENDS.from).sort((x, y) => y.renown - x.renown || x.id - y.id));
    expect(list).toEqual(expect.arrayContaining([one, two, three]));
    expect(list).not.toContain(four);
    expect([one, two, three].map(callingOf)).toEqual(['sword', 'faith', 'craft']);
    expect(notable(s, 'all', ['sword'])).toContain(one);
    expect(notable(s, 'all', ['faith', 'craft'])).not.toContain(one);
    s.animals.kill(s, slotOf(s, one), 'slain');
    expect(notable(s, 'dead', CALLINGS)).toEqual([one]);
    expect(notable(s, 'living', CALLINGS)).not.toContain(one);
    const ruler = s.folk.of(s, rulerOf(s, b));
    for (let n = 0; n < 3; n++) honor(s, ruler, 'reign', b.name);
    // What is already said of a ruler is not said twice.
    expect(legendRow(s, ruler)).toMatchObject({ gone: false, deed: expect.stringContaining('for 30 years') });
    expect(legendRow(s, ruler).who).toMatch(/^Elven ruler of .*, (one of the first|born in year \d+)$/);
    expect(legendRow(s, one)).toMatchObject({ gone: true, fame: 'Famous', deed: 'Slew Vormoth, the dragon' });
    expect(legendRow(s, one).who).toMatch(/^Human .* of .*, (died in year|years) /);
  });

  it('have deeds in the order of their weight, each of which belongs to one calling', () => {
    const { s, from } = courts(HUMAN, ELF);
    const p = s.folk.of(s, from.members[3]);
    p.deeds.length = 0;
    honor(s, p, 'defeat', 'Oakford');
    honor(s, p, 'foe');
    honor(s, p, 'city', 'Oakford');
    for (let n = 0; n < 12; n++) honor(s, p, 'foe');
    expect(greatest(p).map(({ key }) => FEATS[key].key)).toEqual(['foe', 'city']);
    for (const { key } of FEATS) expect(CALLINGS).toContain(CALLING_OF[key]);
  });

  it('are never forgotten', () => {
    const s = flat();
    const c = town(s, 4, 90, 90);
    const hero = s.folk.of(s, c.members[0]);
    honor(s, hero, 'dragon', 'Vormoth');
    const other = s.folk.of(s, c.members[1]);
    for (const p of [hero, other]) p.house = 0;
    for (const p of [hero, other]) s.animals.kill(s, slotOf(s, p), 'slain');
    // Many others die after them.
    const list = Reflect.get(s.folk, 'dead') as number[];
    for (let n = 0; n < PERSON.remember; n++) list.push(0);
    run(s, 3);
    expect([s.folk.get(hero.id), s.folk.get(other.id)]).toEqual([hero, null]);
  });
});

describe('the family of a story', () => {
  it('has a face, a name and a place for everybody', () => {
    const s = flat();
    const c = town(s, 6, 90, 90);
    const { pool } = s.animals;
    const mother = c.members.find((i) => s.folk.of(s, i).female) ?? -1;
    const father = c.members.find((i) => !s.folk.of(s, i).female) ?? -1;
    const born = [0, 1].map(() => {
      const i = s.animals.spawn(s, FIRST_RACE, 90, 90, 0);
      pool.mother[i] = pool.handle(mother);
      pool.father[i] = pool.handle(father);
      return s.folk.of(s, i);
    });
    const parent = s.folk.of(s, mother);
    expect(relativesOf(s, parent).faces.map(({ id }) => id)).toEqual(expect.arrayContaining(born.map(({ id }) => id)));
    const { faces, more } = relativesOf(s, born[0]);
    expect(more).toBe(0);
    // Whoever has one parent in common belongs to them too.
    const others = people(s).filter((p) => p !== born[0] && (p.mother === parent.id || p.father === s.folk.of(s, father).id));
    expect(others).toContain(born[1]);
    expect(faces.map(({ id }) => id)).toEqual([parent.id, s.folk.of(s, father).id, ...others.map(({ id }) => id)]);
    expect(faces.map(({ role }) => role)).toEqual(['Mother', 'Father', ...others.map(({ female }) => (female ? 'Sister' : 'Brother'))]);
    expect(faces[0]).toMatchObject({ id: parent.id, name: parent.name, likeness: likenessOf(s, parent) });
    const { card, facts } = storyOf(s, { to: 'person', id: parent.id });
    expect(card?.likeness).toEqual(likenessOf(s, parent));
    expect(facts.map(({ label }) => label)).toEqual(expect.arrayContaining(['Renown', 'Nature']));
    expect(storyOf(s, { to: 'city', id: c.id }).card).toBeNull();
  });
});

describe('the page of legends', () => {
  it('is read, filtered and turned like the rest of the Chronicle', () => {
    const { s, from, to } = courts(HUMAN, ELF, 40, 30);
    const crowd = [...from.members, ...to.members].map((i) => s.folk.of(s, i));
    for (const p of crowd) honor(s, p, 'dragon', 'Vormoth');
    const shell = { chronicleOpen: true };
    const r = new Reader({ sim: s, store: { get: () => ({ shell }), patch: () => undefined }, publishSoon: () => undefined } as unknown as Game);
    r.setTab('legends');
    const first = r.slice(s);
    expect([first.legends.length, first.left]).toEqual([LEGENDS.page, notable(s, 'all', CALLINGS).length - LEGENDS.page]);
    r.more();
    expect(r.slice(s).legends.length).toBe(Math.min(LEGENDS.page * 2, notable(s, 'all', CALLINGS).length));
    r.setLives('dead');
    expect(r.slice(s)).toMatchObject({ legends: [], left: 0, lives: 'dead' });
    r.setLives('living');
    for (const calling of CALLINGS) if (calling !== 'faith') r.toggleCalling(calling);
    expect(r.slice(s)).toMatchObject({ legends: [], callings: ['faith'] });
    r.toggleCalling('faith');
    expect(r.slice(s).callings).toEqual(CALLINGS);
    r.open({ to: 'person', id: crowd[0].id });
    expect(r.slice(s)).toMatchObject({ legends: [], story: { card: { likeness: { race: HUMAN } } } });
  });
});
