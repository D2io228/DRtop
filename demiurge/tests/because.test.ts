import { describe, expect, it, vi } from 'vitest';
import { build, city, courts, flat, realmOf, run, town } from './worlds';
import { take } from '../src/chronicle/Tally';
import { BUILDING, CAUSES, FEATS_MOST, GOOD, TICKS_PER_YEAR, TOAST_LEAST_MS, TOAST_LIFE_MS, TOAST_PACE_MS, TOAST_REST_MS } from '../src/engine/config';
import type { EventData, EventType } from '../src/engine/EventBus';
import { en } from '../src/engine/strings/en';
import { roomFor, Toasts, type ToastSpec, type ToastView } from '../src/engine/Toasts';
import { wed } from '../src/folk/Couples';
import { honor } from '../src/folk/Deeds';
import { describeSoul } from '../src/inspect/soul';
import { gistOf, groundsOf, groundsOfBelief, groundsOfWedding } from '../src/inspect/grounds';
import { claimOf } from '../src/inspect/house';
import { lifeOf } from '../src/inspect/life';
import { tellEntry } from '../src/inspect/tales';
import { because, reasonsIn } from '../src/realm/Because';
import { griefOf, settleLoyalty } from '../src/realm/Loyalty';
import { sumOf } from '../src/realm/Opinions';
import { rebel } from '../src/realm/Secession';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

describe('what a decision was weighed by', () => {
  it('is kept as a short text, the weightiest first, and can be read again', () => {
    const text = because([{ key: 'temper', points: -3.04 }, { key: 'cause.border', points: 30 }, { key: 'dust', points: 0.02 }, { key: 'altar.other', points: -12 }]);
    expect(text).toBe('cause.border 30|altar.other -12|temper -3');
    expect(reasonsIn(text)).toEqual([{ key: 'cause.border', points: 30 }, { key: 'altar.other', points: -12 }, { key: 'temper', points: -3 }]);
    expect(reasonsIn(because([]))).toEqual([]);
  });

  it('has words for every reason there is', () => {
    const words = {
      suit: ['spark', 'friend', 'alike', 'unlike', 'charm', 'age', 'fame', 'late', 'far', 'house'],
      plea: ['word', 'skill', 'charm', 'prophet', 'tenet', 'settled', 'waiting', 'faithful', 'doubting', 'family', 'town', 'crown', 'against', 'foreign', 'aloof', 'purity', 'duty'],
      call: ['duty', 'vassal', 'lord', 'opinion', 'foe', 'trust', 'temper', 'weary', 'hunger', 'attack', 'faith'],
      feud: ['peace', 'gap', 'unrest', 'pride', 'war', 'blood', 'older', 'custom'],
    };
    for (const [kind, keys] of Object.entries(words)) for (const key of keys) expect(en).toHaveProperty([`${kind}.${key}`]);
  });

  it('answers why, with a question over it, a sum and what no number says', () => {
    const s = flat();
    const war = groundsOf(s, 'war.declared', { cause: CAUSES.indexOf('border'), because: 'cause.border 30|weary -20|temper 5|pride 4|people 3' });
    expect(war).toMatchObject({ label: 'What spoke for war', sum: '+22', tone: 'good', note: '' });
    expect(war?.items.map(({ points }) => points)).toEqual(['+30', '\u221220', '+5', '+4', '+3']);
    expect(groundsOf(s, 'war.declared', { cause: 0 })).toBeNull();
    expect(groundsOf(s, 'city.founded', { because: 'x 1' })).toBeNull();
    expect(groundsOf(s, 'city.faith', { name: 'Oakford', n: 23, all: 40 })).toMatchObject({ items: [], note: '23 of 40 people in Oakford believed in it by then.' });
    // What happens slowly is told to the tenth of a point, and still adds up.
    const drift = groundsOf(s, 'culture.born', { place: 'Oakford', because: 'distance 2.5|crown -1.6|time 0.3' });
    expect([drift?.sum, ...(drift?.items ?? []).map(({ points }) => points)]).toEqual(['+1.2', '+2.5', '\u22121.6', '+0.3']);
  });

  it('is cut down to three reasons for a message: those that brought it about', () => {
    const of = (type: EventType, data: EventData): string[] => gistOf(type, data).map(({ points }) => points);
    expect(of('war.declared', { cause: 0, because: 'weary -40|cause.border 30|temper 12|pride 8|people 3' })).toEqual(['+30', '+12', '+8']);
    expect(of('city.revolted', { because: 'habit 48|famine -32|weary -14' })).toEqual(['\u221232', '\u221214']);
    expect(of('city.founded', {})).toEqual([]);
    expect(of('war.declared', { cause: 0 })).toEqual([]);
  });
});

describe('everybody can say why', () => {
  const { s, a, from } = courts(0, 0, 60, 24);
  const [one, two] = from.members.filter((i) => s.animals.pool.job[i] !== 0).map((i) => s.folk.of(s, i));
  const slot = new Map(from.members.map((i) => [s.folk.of(s, i).id, i]));

  it('they married', () => {
    for (const p of [one, two]) p.marriages.length = 0;
    wed(s, slot.get(one.id) ?? -1, slot.get(two.id) ?? -1, 'spark', [{ key: 'spark', points: 21 }, { key: 'age', points: -6 }]);
    const [mine, theirs] = [one.marriages[0], two.marriages[0]];
    expect([mine.because, theirs.because, mine.by, theirs.by]).toEqual(['spark 21|age -6', 'spark 21|age -6', one.id, one.id]);
    // Both sides tell the same story: it was the one who looked around who saw something in the other.
    const label = `What ${one.name} saw in ${two.name}`;
    expect(groundsOfWedding(s, one, mine)).toMatchObject({ label, sum: '+15' });
    expect(groundsOfWedding(s, two, theirs)).toMatchObject({ label, sum: '+15' });
    const rows = describeSoul(s, two).sections.flatMap(({ rows }) => rows);
    expect(rows.some(({ why }) => why?.includes(`What ${one.name} saw: A spark +21, the years between them \u22126.`))).toBe(true);
    expect(lifeOf(s, one, []).find(({ why }) => why?.label === label)).toBeDefined();
  });

  it('they believe', () => {
    const faith = s.faiths.arise(s, slot.get(two.id) ?? -1, 'voice', null);
    // Husband and wife have heard it first.
    one.faith = 0;
    s.faiths.convert(s, one, faith, 'sermon', two.id, 'charm', 'word 6|charm 4|settled -4');
    expect(groundsOfBelief(one)).toMatchObject({ label: `What opened the heart of ${one.name}, in percent`, sum: '+6' });
    const why = describeSoul(s, one).sections.flatMap(({ rows }) => rows).find(({ label }) => label === 'Faith')?.why;
    expect(why).toContain('The chance was 6 %: the word itself +6, a voice nobody resists +4, a faith of their own already \u22124.');
    expect(groundsOfBelief(two)).toBeNull();
  });

  it('they wear the crown, and who came second', () => {
    const [reign] = a.reigns;
    expect(reign.because).not.toBe('');
    const text = claimOf(s, reign);
    expect(text).toContain(`Next in line was ${reign.second} with ${sumOf(reasonsIn(reign.because)) >= reign.lead ? '+' : ''}`);
    expect(text).not.toMatch(/undefined|NaN|[{}]/);
    const [entry] = s.chronicle.entries.filter(({ type }) => type === 'ruler.crowned');
    expect(tellEntry(s, entry).why?.label).toContain(`The claim of ${reign.name}`);
  });

  it('they are known, deed by deed', () => {
    const before = one.renown;
    honor(s, one, 'battle', 'Oakford');
    for (let n = 0; n < FEATS_MOST; n++) honor(s, one, 'settler', `Place ${n}`);
    const deeds = describeSoul(s, one).sections.find(({ label }) => label === 'Deeds and renown')?.rows ?? [];
    const shown = deeds.slice(1).reduce((sum, { value }) => sum + Number(value.replace('\u2212', '-')), 0);
    expect(one.renown - before).toBe(16 + 10 * FEATS_MOST);
    expect(shown).toBeCloseTo(one.renown, 0);
    expect(deeds.at(-1)?.label).toBe('Many small things');
  });
});

describe('a city that breaks away', () => {
  it('says what drove it to it, not how things look on that very day', () => {
    const { s, a, from } = courts(0, 0, 60, 24);
    const other = town(s, 16, 80, 160);
    s.kingdoms.move(s, other, a);
    const heard: EventData[] = [];
    s.events.on('city.revolted', ({ data = {} }) => heard.push(data));
    other.famine = true;
    other.loyalty = 39;
    Object.assign(a, { weary: 100 });
    for (let n = 0; n < 40 && other.loyalty > 5; n++) settleLoyalty(s, a, other, TICKS_PER_YEAR / 4);
    expect(other.grief).toContain('famine');
    // Now there is bread again, and the war is forgotten: too late.
    other.famine = false;
    Object.assign(a, { weary: 0 });
    other.loyalty = 5;
    expect(sumOf(griefOf(s, a, other))).toBeLessThan(sumOf(reasonsIn('habit 48')));
    rebel(s, a, other);
    run(s, 1);
    expect(heard).toHaveLength(1);
    expect(String(heard[0].because)).toContain('famine');
    expect(groundsOf(s, 'city.revolted', heard[0])?.note).toBe('By that day its loyalty had sunk to 5 of 100.');
    expect(realmOf(s, other)).not.toBe(realmOf(s, from));
  });
});

describe('counting people', () => {
  it('gives nobody a name', () => {
    const s = flat();
    const c = city(s, 100, 100, 8);
    build(s, c, BUILDING.hearth, 99, 99);
    c.stock[GOOD.grain] = 200;
    s.animals.spawn(s, 6, 120, 120, 0);
    const { length } = s.folk.all;
    const { tick } = s;
    expect(take(s)).toMatchObject({ tick, people: 9 });
    expect(s.folk.all).toHaveLength(length);
  });
});

describe('small news', () => {
  const board = () => {
    let views: readonly ToastView[] = [];
    const toasts = new Toasts((next) => (views = next));
    const push = (key: string, more: Partial<ToastSpec> = {}): void => toasts.push({ key, icon: 'warning', tone: 'success', text: (n) => `${key} ${n}`, ...more });
    const wait = (ms: number): void => {
      for (let t = 0; t < ms; t += 100) toasts.update(100);
    };
    return { toasts, push, wait, shown: () => views.filter(({ leaving }) => !leaving).map(({ text }) => text), all: () => views };
  };

  it('do not come again and again: they rest, and then tell what has happened since', () => {
    const { toasts, push, wait, shown } = board();
    push('fire', { light: true });
    wait(100);
    expect(shown()).toEqual(['fire 1']);
    wait(TOAST_LIFE_MS + 400);
    expect(toasts.shows('fire')).toBe(false);
    for (let n = 0; n < 3; n++) push('fire', { light: true });
    expect(toasts.shows('fire')).toBe(true);
    wait(1000);
    expect(shown()).toEqual([]);
    wait(TOAST_REST_MS - TOAST_LIFE_MS - 1000);
    expect(shown()).toEqual(['fire 3']);
  });

  it('come one after the other, and never crowd out what matters', () => {
    const { push, wait, shown } = board();
    for (const key of ['a', 'b', 'c']) push(key, { light: true });
    push('war', { tone: 'danger' });
    wait(100);
    expect(shown()).toEqual(['a 1', 'war 1']);
    wait(TOAST_PACE_MS - 1000);
    expect(shown()).toEqual([]);
    wait(1000);
    expect(shown()).toEqual(['b 1']);
  });

  it('do not take the place of something grave before that could be read', () => {
    const { push, wait, shown } = board();
    push('front', { tone: 'danger', text: () => 'taken' });
    push('front', { light: true, text: () => 'the army is back' });
    wait(100);
    expect(shown()).toEqual(['taken']);
    wait(TOAST_LEAST_MS);
    expect(shown()).toEqual(['the army is back']);
    push('front', { tone: 'danger', text: () => 'burnt down' });
    wait(100);
    expect(shown()).toEqual(['burnt down']);
  });

  it('have less room in a low window, above a sheet, and while years rush by', () => {
    expect([roomFor(1440, 900, 1, false, false), roomFor(1280, 720, 1, false, false), roomFor(1440, 900, 25, false, false), roomFor(390, 667, 5, true, true), roomFor(844, 390, 1, false, false)]).toEqual([4, 3, 2, 1, 2]);
  });

  it('carry their reasons with them', () => {
    const { push, wait, all } = board();
    push('war', { why: gistOf('war.declared', { cause: 0, because: 'cause.border 30' }) });
    push('peace');
    wait(100);
    expect(all().map(({ why }) => why.length)).toEqual([1, 0]);
  });
});
