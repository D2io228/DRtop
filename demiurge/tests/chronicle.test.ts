import { describe, expect, it, vi } from 'vitest';
import { courts, flat, live, realmOf, run, town } from './worlds';
import type { Entry } from '../src/chronicle/Chronicle';
import { Ages } from '../src/chronicle/Ages';
import { FACT_TYPES, factOf, type FactType } from '../src/chronicle/Subjects';
import { judge, survey, type Times } from '../src/chronicle/Times';
import { AGE, CHOICES, CHRONICLE, CUSTOMS, DANGERS, FALLS, FEASTS, FORMS, KINDS_OF_FAITH, LOST_WOODS, MANY, MISSIONS, SPARKS, STATUTES, TICKS_PER_YEAR, TIDINGS, TITLES } from '../src/engine/config';
import { WAVE_CAUSES } from '../src/physics/GreatWaves';
import { WATER_SOURCES } from '../src/physics/Origin';
import type { EventData } from '../src/engine/EventBus';
import type { Game } from '../src/engine/Game';
import { Reader } from '../src/engine/Reader';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { slotOf } from '../src/folk/Person';
import { wed } from '../src/folk/Couples';
import { realmStories, storyLines, storyOf, whyOf, worldStory } from '../src/inspect/story';
import { goneOf, inOrder, plain, tellEntry, TOPICS, type TopicId } from '../src/inspect/tales';
import { realmName } from '../src/inspect/names';
import { rulerOf } from '../src/realm/Rulers';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const [HUMAN, DWARF] = [0, 2];
const texts = (s: Sim, entries: readonly Entry[]): string[] => entries.map((entry) => plain(tellEntry(s, entry).spans));

/** Every word any sentence could ask for. */
const WORDS: EventData = {
  name: 'Oakford', from: 'Westmoor', to: 'Eastmoor', realm: 'Kingdom of Oakford', seat: 'Oakford', town: 'Oakford', place: 'Oakford', prophet: 'Alda', by: 'Horde of Gruk', after: 'Bertram', other: 'Westmoor', one: 'Eastmoor', side: 'Westmoor', foe: 'Eastmoor',
  winner: 'Westmoor', loser: 'Eastmoor', general: 'Alda', goal: 'Oakford', creed: '', spouse: 'Edda', first: 1, plague: 'Grey Cough', slayer: 'Alda', cities: 'Oakford', city: 'Oakford', person: 'Alda', why: 'time', cause: 0,
  tiles: 1300, species: 0, killed: 2, rank: 2, people: 60, fallen: 1, years: 12, age: 40, dead: 8, well: 9, risen: 7, felled: 6, kills: 5, rulers: 3, era: 1, title: 0, kind: 0, sworn: 1, claim: 'heir', coin: 'florin', ruler: 'Alda', sum: 40, at: 1, line: 1, relation: 'trade', prey: 0, tribute: 0, vassal: 0, throne: 0,
};
/** Where the same word means something else. */
const OWN: Partial<Record<FactType, readonly EventData[]>> = {
  'pact.signed': ['trade', 'alliance', 'vassal', 'pact', 'defense', 'guarantee', 'embargo'].map((kind) => ({ kind })),
  'pact.ended': ['trade', 'alliance', 'vassal', 'truce', 'pact', 'defense', 'guarantee', 'embargo', 'crowns'].map((relation) => ({ relation })),
  'captives.taken': [{ n: 1 }, { n: 7 }],
  'captives.exchanged': [{ a: 'Mira', b: 'Oren' }],
  'captive.ransomed': [{ price: 12 }],
  'discovery.made': [{ find: 'zero', who: 'Mira', first: 1 }, { find: 'zero', who: '', first: 1 }, { find: 'roundEarth', who: 'Mira', first: 0 }, { find: 'smelting', who: '', first: 0 }],
  'knowledge.lost': [...['plague', 'war', 'hunger', 'few'].map((why) => ({ find: 'dome', why, world: 0 })), { find: 'dome', why: 'few', world: 1 }],
  'army.melted': ['hunger', 'pay', 'winter', 'sick', 'desertion'].map((why) => ({ why, left: 4, dead: 3, people: 12 })),
  'news.heard': TIDINGS.flatMap((news) => ['rider', 'rumor', 'ship', 'letters'].map((by) => ({ news, by, late: 150, lost: by === 'rumor' ? 1 : 0 }))),
  'news.caught': TIDINGS.map((news) => ({ news, by: 'the host of Westmoor' })),
  'spy.caught': MISSIONS.flatMap((mission) => [{ mission, hangs: 1 }, { mission, hangs: 0 }]),
  'spy.done': [...MISSIONS, 'nothing'].map((what) => ({ what, town: 'Oakford' })),
  'coalition.formed': [{ names: 'Westmoor, Eastmoor', foe: 'Oakford', first: 'Westmoor' }],
  'coalition.ended': ['gone', 'few', 'old', 'calm'].map((why) => ({ why, foe: 'Oakford' })),
  'city.bought': [{ price: 120 }],
  'crown.inherited': [{ ruler: 'Alda' }],
  'league.founded': [{ league: 'League of Oakford', others: 'Westmoor, Eastmoor', count: 3 }],
  'league.joined': [{ league: 'League of Oakford', count: 3 }],
  'league.shuns': [{ league: 'League of Oakford' }],
  'league.ended': [{ league: 'League of Oakford' }],
  'company.founded': [{ company: 'Company of Oakford', count: 3 }],
  'company.post': [{ company: 'Company of Oakford' }],
  'company.ended': [{ company: 'Company of Oakford', why: 'broke' }, { company: 'Company of Oakford', why: 'gone' }],
  'ruler.died': [{ cause: 'age' }, { cause: 'slain', years: 0 }],
  'ruler.crowned': ['heir', 'founder', 'council', 'strongest', 'elected', 'rival', 'rebel', 'revolt'].map((claim) => ({ claim })),
  'war.ended': [{}, { congress: 1 }, { cities: 'Eastmoor' }, { cities: '' }, { cities: '', vassal: 1 }, { cities: '', tribute: 1 }, { throne: 1 }, { creed: 'Way of the Oak' }, { loser: '' }, { loser: '', winner: '' }],
  'army.marches': [{}, { own: 1 }, { prey: 4 }],
  'city.ceded': [{}, { from: '' }, { from: 'Oakford' }],
  'city.grown': [0, 1, 2, 3, 4, 5, 6].map((rank) => ({ rank })),
  'city.founded': [{}, { from: '' }],
  'city.revolted': [{ why: 'famine', cities: 1 }, { why: 'foreign', cities: 3 }, { why: 'habit', cities: 1, to: 'Oakford' }],
  'faith.founded': [{ why: 'voice' }, { why: 'war', place: '' }],
  'faith.split': [{ why: 'time' }, { why: 'revelation' }],
  'culture.born': [{ why: 'time' }],
  'culture.custom': CUSTOMS.flatMap(({ key: custom }, n) => MANY[n].map(({ key: choice }) => ({ custom, choice, was: MANY[n][0].key, why: 'trade', from: '' }))).concat([{ custom: 'dish', choice: 'fish', was: 'meat', why: 'others', from: 'Oakford' }]),
  'city.feast': FEASTS.map((feast) => ({ feast })),
  'city.rescued': DANGERS.map((danger) => ({ danger })),
  'faith.reformed': ['', ...KINDS_OF_FAITH].map((kind) => ({ was: 'word', now: 'mercy', kind })),
  'plague.begun': [{ why: 'crowd' }, { why: 'war', town: '' }, { why: 'grave', kind: 1 }, { why: 'grave', kind: 1, town: '' }],
  'plague.over': [{}, { kind: 1 }],
  'refugees.fled': [{ people: 1 }, { people: 12, to: '' }],
  'battle.ended': [{ people: 20 }, { people: 200, fallen: 30 }, { fallen: 0 }],
  'dragon.slain': [{}, { realm: '' }, { slayer: '' }],
  'kingdom.founded': [{}, { name: 'Oakford', seat: 'Oakford' }],
  'house.ended': [{}, { rulers: 1 }],
  'quake.struck': [{ dead: 0 }, { dead: 0, place: '' }, { dead: 3 }, { dead: 3, place: '' }],
  'city.quaked': [{ ruined: 5 }, { ruined: 0 }, { dead: 0, ruined: 2 }],
  'volcano.born': [{ island: '' }, { island: '', place: '' }, { island: 'Ashra' }],
  'volcano.woke': [{ years: 0 }, { years: 80 }],
  'volcano.ended': [{ ruined: 4 }, { dead: 0, ruined: 0 }],
  'city.scorched': [{ mount: 'Ashra', ruined: 4 }, { mount: 'Ashra', dead: 0, ruined: 1 }],
  'grudge.begun': [{ why: 'felling' }, { why: 'insult' }],
  'gale.over': [{ houses: 3, trees: 40, crops: 0 }, { houses: 1, trees: 1, crops: 30 }, { houses: 0, trees: 200, crops: 0 }, { houses: 0, trees: 0, crops: 40 }, { houses: 0, trees: 300, crops: 0, name: '' }],
  'river.flood': WATER_SOURCES.flatMap((source) => [{ source, houses: 0, fields: 4, story: '', year: 0 }, { source, houses: 3, fields: 0, story: 'felled', year: 9 }, { source, houses: 3, fields: 0, story: 'full', year: 1 }]),
  'water.watch': [{ year: 12 }],
  'age.passed': [{ years: 1000, cities: 0 }, { years: 10_000, cities: 1 }, { years: 1_000_000, cities: 7 }],
  'bridge.fell': [{ n: 5 }, { n: 1 }, { n: 8, name: '' }],
  'ice.broke': [{ n: 3 }],
  'shock.over': [{ houses: 0, trees: 90, killed: 0 }, { houses: 1, trees: 20, killed: 1 }, { houses: 12, trees: 300, killed: 40 }],
  'veil.began': [{ light: 67 }],
  'veil.over': [{ years: 3, cities: 0, lost: 0 }, { years: 5, cities: 4, lost: 0 }, { years: 1, cities: 1, lost: 1 }],
  'dike.closed': [{ year: 12, n: 60 }],
  'state.broke': [{ house: 'Verdant', sum: 300, ruler: 'Ada' }],
  'canal.opened': [{ kind: 'canal', n: 14, fields: 20 }, { kind: 'drain', n: 9, fields: 12 }],
  'canal.dry': [{ why: 'moved', years: 9 }, { why: 'drought', years: 9 }],
  'canal.back': [{ why: 'drought', years: 2 }],
  'wave.over': [...WAVE_CAUSES.map((cause) => ({ cause, houses: 4, people: 11, boats: 2 })), { cause: 'quake', houses: 0, people: 1, boats: 1, name: '' }, { cause: 'god', houses: 0, people: 0, boats: 0 }],
  'tempest.began': [{ storm: 'Agatha' }],
  'tempest.landed': [{ storm: 'Agatha' }],
  'tempest.over': [{ storm: 'Agatha', houses: 4, people: 11, boats: 2 }, { storm: 'Agatha', houses: 1, people: 0, boats: 0 }, { storm: 'Agatha', houses: 0, people: 1, boats: 1, name: '' }, { storm: 'Agatha', houses: 0, people: 0, boats: 0 }],
  'slide.fell': FALLS.flatMap((kind) => SPARKS.flatMap((spark) => LOST_WOODS.map((wood) => ({ kind, spark, wood, year: 12, dead: 0, ruined: 0, beasts: 0, dam: 0, roads: 0, fields: 0 })))).flatMap((row, k) => [
    { ...row, dead: k % 3, ruined: k % 2, city: k % 4 === 0 ? '' : 'Oakford' }, { ...row, dam: 1 }, { ...row, roads: 1 }, { ...row, fields: 1 }, { ...row, city: '', name: '', place: '' },
  ]),
  'state.formed': FORMS.flatMap(({ key: form }) => ['seized', 'granted', 'forced', 'grown'].map((how) => ({ form, how }))),
  'law.passed': STATUTES.flatMap(({ key: law }, n) => CHOICES[n].flatMap(({ key: choice }) => [0, 1].map((decree) => ({ law, choice, decree })))),
  'law.refused': [{ law: 'land', choice: 'private' }],
  'war.blocked': [{ body: 'senate', yes: 3, no: 5 }],
  'plot.found': [{ fate: 'death' }, { fate: 'mercy' }],
  'plot.failed': [{ fate: 'death' }, { fate: 'mercy' }],
  'clan.head': [{ head: 'Alda' }],
  'family.ennobled': [{ from: 1, why: 'land' }, { from: 4, why: 'bought' }, { from: 7, why: 'deeds' }],
  'clan.peace': ['wedding', 'gold', 'time'].map((how) => ({ how, years: 12 })),
  'person.titled': TITLES.map((_, title) => ({ title })),
  'route.opened': [{ sea: 0, first: 1, kin: 0 }, { sea: 1, first: 0, kin: 0 }, { sea: 0, first: 0, kin: 1 }, { sea: 1, first: 1, kin: 1 }],
  'route.closed': ['war', 'grudge', 'robbed', 'idle', 'gone', 'way', 'harbor', 'plague', 'siege', 'blockade'].flatMap((why) => [{ why, gone: 'Oakford', sea: 0, years: 12 }, { why, gone: 'Oakford', sea: 1, years: 1 }]),
  'caravan.robbed': [{ byId: 0 }, { byId: 4, worth: 30 }],
  'sea.taken': [{ race: 0, first: 1 }, { race: 2, first: 0 }],
  'boat.lost': [{ race: 1, boat: 0, people: 2, cause: 'fire' }, { race: 3, boat: 3, people: 20, cause: 'age' }, { race: 0, boat: 1, people: 1, cause: 'meteor' }, { race: 2, boat: 2, people: 9, cause: 'war' }],
  'army.landed': [{ goal: 'Eastmoor', people: 24 }],
  'sea.battle': [[1, 0, 4], [1, 0, 0], [0, 1, 1], [2, 1, 9], [2, 1, 0], [0, 0, 3], [3, 2, 60]].map(([sunk, own, fallen]) => ({ by: 'Oakford', from: 'Westmoor', place: 'Eastmoor', ships: 6, sunk, own, fallen })),
};

describe('every kind of event', () => {
  it('has whole sentences, whatever the form', () => {
    const s = flat();
    for (const type of FACT_TYPES) {
      for (const own of OWN[type] ?? [{}]) {
        for (let id = 1; id <= 24; id++) {
          const entry: Entry = { id, nth: id, type, tick: 900, weight: 2, x: 5, y: 5, data: { ...WORDS, ...own }, subjects: [] };
          const { spans, when, at } = tellEntry(s, entry);
          const text = plain(spans);
          expect(spans, `${type}: ${text}`).not.toContain('');
          expect(text).toMatch(/^[A-Z0-9“].*[.!?]$/);
          expect(text).not.toMatch(/undefined|NaN|[{}|]| {2}|\. [a-z]|\b1 people/);
          expect([when, at]).toEqual(['Autumn 2', { x: 5, y: 5 }]);
        }
      }
    }
  });

  it('is said in more than one way, never twice in a row, and always in the same way for the same event', () => {
    const { s, a, b } = courts(HUMAN, DWARF);
    const said = new Set<string>();
    let last = '';
    for (let id = 1; id <= 30; id++) {
      const entry: Entry = { id, nth: id, type: 'war.declared', tick: 0, weight: 3, x: -1, y: -1, data: { from: a.name, fromId: a.id, to: b.name, toId: b.id, cause: 0 }, subjects: [] };
      const [text, again] = texts(s, [entry, entry]);
      expect(text).toBe(again);
      expect(text).not.toBe(last);
      last = text;
      said.add(text);
    }
    expect(said.size).toBe(3);
    // Some kingdoms are many, others are one, and a reign is always one.
    const halls = (type: FactType, data: EventData): string[] => texts(s, Array.from({ length: 12 }, (_, id) => ({ id, nth: id, type, tick: 0, weight: 3, x: -1, y: -1, data, subjects: [] })));
    expect(halls('kingdom.fallen', { name: 'Halls of Mordum', kingdom: 3, by: '' })).toContain('The Halls of Mordum were no more.');
    expect(halls('war.joined', { name: 'Halls of Mordum', nameId: 3, side: 'Oakford', sideId: 1, foe: 'Westmoor', foeId: 2 })).toContain('The Halls of Mordum kept their word to Oakford and took up arms against Westmoor.');
    expect(halls('war.joined', { name: 'Oakford', nameId: 1, side: 'Halls of Mordum', sideId: 3, foe: 'Westmoor', foeId: 2 })).toContain('Oakford kept its word to the Halls of Mordum and took up arms against Westmoor.');
    expect([t('toast.war.declared', { from: 'Riders of Suk', to: 'Oakford', why: '' }), t('toast.war.declared', { from: 'Oakford', to: 'Riders of Suk', why: '' })]).toEqual(['Riders of Suk declare war on Oakford ', 'Oakford declares war on Riders of Suk ']);
    expect(halls('kingdom.founded', { name: 'Oakford', kingdom: 1, seat: 'Oakford', city: 1 }).join(' ')).not.toMatch(/Oakford[^.]*Oakford/);
    expect(halls('ruler.died', { name: 'Zar', person: 0, realm: 'Halls of Mordum', kingdom: 3, years: 4, age: 50, cause: 'age' }).join(' ')).not.toMatch(/ were over/);
  });
});

describe('the Chronicle', () => {
  it('tells a founding, a prophet and a wedding of two houses once', () => {
    const { s, a, b, from, to } = courts(HUMAN, HUMAN);
    const told = (id: number): string[] => (s.chronicle.tale('realm', id)?.entries ?? []).map(({ type }) => type);
    expect(told(a.id)).toContain('ruler.crowned');
    expect(s.folk.get(a.reigns[0].person)?.title).toBeGreaterThanOrEqual(0);
    expect(told(a.id)).not.toContain('person.titled');
    const [one, other, before] = [rulerOf(s, a), rulerOf(s, b), told(a.id).length];
    wed(s, one, other, 'only');
    run(s, 1);
    expect(told(a.id).slice(before)).toEqual(['house.wed']);
    expect([from.realm, to.realm]).toEqual([a.id, b.id]);
  });

  it('writes down what happens, to whom and where, and leaves out what is too small', () => {
    const { s, a, b, from } = courts(HUMAN, DWARF);
    const founded = s.chronicle.entries.filter(({ type }) => type === 'kingdom.founded');
    expect(founded.map(({ data }) => data.name)).toEqual([a.name, b.name]);
    expect(founded[0].subjects).toEqual(expect.arrayContaining([{ to: 'realm', id: a.id }, { to: 'city', id: from.id }]));
    const before = s.chronicle.entries.length;
    s.events.emit('fire.ended', 0, { tiles: CHRONICLE.blaze[0] - 1 }, from.x, from.y);
    s.events.emit('fire.ended', 0, { tiles: CHRONICLE.blaze[1] }, from.x, from.y);
    run(s, 1);
    expect(s.chronicle.entries.length).toBe(before + 1);
    // A fire has no address of its own: the nearest city gives it one, and its kingdom remembers.
    const fire = s.chronicle.entries.at(-1);
    expect(fire?.data.place).toBe(from.name);
    expect(s.chronicle.tale('city', from.id)?.entries.at(-1)).toBe(fire);
    expect(s.chronicle.tale('realm', a.id)?.entries.at(-1)).toBe(fire);
    expect(s.chronicle.tale('realm', b.id)?.entries).not.toContain(fire);
  });

  it('tells a kingdom from its founding to its end, with everybody who ruled it', () => {
    const { s, a, b, from, to } = courts(HUMAN, DWARF);
    const first = rulerOf(s, b);
    const { id } = s.folk.of(s, first);
    s.wars.declare(s, a, b, { cause: 'border', goal: 'land', prize: to });
    s.kingdoms.move(s, to, a);
    run(s, CHRONICLE.every * 2);
    expect(s.kingdoms.get(b.id)).toBeNull();
    const view = storyOf(s, { to: 'realm', id: b.id });
    expect([view.name, view.gone, view.page]).toEqual([b.name, true, false]);
    expect(view.facts.map(({ label }) => label)).toEqual(['At its height', 'Rulers']);
    expect(view.facts[1].spans[0]).toMatchObject({ to: 'person', id });
    const kinds = s.chronicle.tale('realm', b.id)?.entries.map(({ type }) => type) ?? [];
    expect(kinds).toEqual(expect.arrayContaining(['kingdom.founded', 'ruler.crowned', 'war.declared', 'kingdom.fallen']));
    expect(kinds.indexOf('kingdom.founded')).toBeLessThan(kinds.indexOf('war.declared'));
    expect(kinds.indexOf('war.declared')).toBeLessThan(kinds.lastIndexOf('kingdom.fallen'));
    const row = realmStories(s).find((one) => one.id === b.id);
    expect(row).toMatchObject({ name: b.name, gone: true, color: b.color });
    expect(realmStories(s).map((one) => one.gone)).toEqual([false, true]);
    // The city lives on, under another banner.
    expect(goneOf(s, 'city', to.id)).toBe(false);
    expect(storyOf(s, { to: 'city', id: to.id }).facts.at(-1)?.spans[0]).toMatchObject({ to: 'realm', id: a.id });
    expect(goneOf(s, 'realm', b.id)).toBe(true);
    expect(goneOf(s, 'city', from.id)).toBe(false);
  });

  it('replaces the beginning of a battle by its end', () => {
    const { s, a, b, from } = courts(HUMAN, DWARF);
    const names = { one: a.name, oneId: a.id, other: b.name, otherId: b.id, place: from.name };
    s.events.emit('battle.begun', 1, { battle: 77, ...names }, from.x, from.y);
    run(s, 1);
    expect(s.chronicle.entries.at(-1)?.type).toBe('battle.begun');
    s.events.emit('battle.ended', 2, { battle: 77, winner: a.name, winnerId: a.id, loser: b.name, loserId: b.id, place: from.name, people: 90, fallen: 11 }, from.x, from.y);
    run(s, 1);
    expect(s.chronicle.entries.filter(({ data }) => data.battle === 77).map(({ type }) => type)).toEqual(['battle.ended']);
    expect(s.chronicle.tale('realm', b.id)?.entries.filter(({ data }) => data.battle === 77).length).toBe(1);
  });

  it('forgets details before anything else, and never what was historic', () => {
    const { s, a, b, from } = courts(HUMAN, DWARF);
    const war = { from: a.name, fromId: a.id, to: b.name, toId: b.id, cause: 0 };
    const old = s.chronicle.entries.filter(({ weight }) => weight === 3).length;
    s.events.emit('war.declared', 3, { war: 99, ...war });
    run(s, 1);
    for (let n = 0; n <= CHRONICLE.limit; n++) s.events.emit('raid.beaten', 1, { from: a.name, to: b.name, fromId: 0, toId: from.id }, 1, 1);
    run(s, 1);
    const { entries } = s.chronicle;
    expect(entries.length).toBeLessThanOrEqual(CHRONICLE.limit);
    expect(entries.filter(({ weight }) => weight === 3).length).toBeGreaterThanOrEqual(old + 1);
    expect(entries.some(({ data }) => data.war === 99)).toBe(true);
    // Nobody remembers in their own story what the world has forgotten.
    const all = new Set(entries);
    for (const entry of s.chronicle.tale('realm', a.id)?.entries ?? []) expect(all.has(entry)).toBe(true);
  });

  it('gives no name to two kingdoms, and knows how to speak of them', () => {
    expect(['Oakford', 'Realm of Oakford', 'Seven Gates of Durim'].map(realmName)).toEqual(['Oakford', 'the Realm of Oakford', 'the Seven Gates of Durim']);
    const s = flat();
    const cities = [town(s, 12, 60, 60), town(s, 12, 100, 60), town(s, 12, 60, 100), town(s, 12, 100, 100)];
    for (const c of cities.slice(1)) c.name = cities[0].name;
    for (const c of cities) s.kingdoms.found(s, c, realmOf(s, c));
    const names = s.kingdoms.list.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('the life of a person', () => {
  it('goes from birth to death, with family and without a link to itself', () => {
    const { s, a, from } = courts(HUMAN, DWARF);
    const ruler = rulerOf(s, a);
    const { female } = s.folk.of(s, ruler);
    const other = from.members.find((i) => i !== ruler && s.folk.of(s, i).female !== female) ?? -1;
    const one = s.folk.of(s, ruler);
    if (one.marriages.length === 0) wed(s, ruler, other, 'only');
    const spouse = s.folk.get(one.marriages[0].to);
    s.animals.kill(s, slotOf(s, spouse), 'hunger');
    run(s, 2);
    s.animals.kill(s, slotOf(s, one), 'age');
    run(s, 20);
    const lines = storyLines(s, { to: 'person', id: one.id });
    const text = lines.map(({ spans }) => plain(spans));
    expect(text[0]).toMatch(/world began|horizon|Born/);
    expect(text.some((line) => line.includes(spouse?.name ?? '?') && /arried|wedding/.test(line))).toBe(true);
    expect(text.some((line) => line.startsWith(`Lost ${spouse?.name}`))).toBe(true);
    expect(text.at(-1)).toContain('died of old age');
    expect(text.filter((line) => /died of old age/i.test(line)).length).toBe(1);
    expect(lines.flatMap(({ spans }) => spans).some((span) => typeof span !== 'string' && span.to === 'person' && span.id === one.id)).toBe(false);
    expect(storyOf(s, { to: 'person', id: one.id })).toMatchObject({ gone: true, page: true });
  });
});

describe('an age', () => {
  const calm: Times = { tick: 0, people: 400, kingdoms: 9, wars: 0, giant: { name: '', realm: 0, person: 0, share: 0.1, cities: 1 }, elder: { name: '', realm: 0, person: 0, share: 0, years: 0 }, plague: { name: '', realm: 0, person: 0, share: 0 }, undead: { name: '', realm: 0, person: 0, share: 0 }, cold: 0 };
  const event = (type: FactType, year: number, data: EventData = {}): Entry => ({ id: 0, nth: 0, type, tick: year * TICKS_PER_YEAR, weight: 3, x: -1, y: -1, data, subjects: [] });
  /** Lives through years of which only the headlines are known. */
  const through = (years: number, entries: Entry[], at: (year: number) => Partial<Times> = () => ({})): Ages => {
    const ages = new Ages();
    ages.begin(flat());
    entries.sort((a, b) => a.tick - b.tick);
    for (let year = 0; year < years; year++) ages.turn({ ...calm, ...at(year), tick: year * TICKS_PER_YEAR }, entries.filter(({ tick }) => tick <= year * TICKS_PER_YEAR));
    return ages;
  };

  it('is named after what has happened in it', () => {
    const captures = Array.from({ length: 8 }, (_, n) => event('city.captured', 30 + n, { by: 'Horde of Gruk', byId: 4 }));
    const { list } = through(200, [event('city.founded', 0), ...captures, event('dragon.came', 80, { name: 'Vormoth' }), event('dragon.raid', 81, { name: 'Vormoth' })], (year) => (year >= 120 && year < 130 ? { plague: { name: 'Grey Cough', realm: 0, person: 0, share: 0.2 } } : { wars: year < 25 ? 6 : 0 }));
    const themes = list.map(({ theme }) => theme);
    expect(themes.slice(0, 2)).toEqual(['silence', 'dawn']);
    expect(themes).toEqual(expect.arrayContaining(['war', 'peace', 'dragon', 'plague']));
    const war = list.find(({ theme }) => theme === 'war');
    expect(war?.star).toMatchObject({ name: 'Horde of Gruk', realm: 4 });
    expect(war && whyOf(war)).toMatch(/cities taken/);
    expect(new Set(list.map(({ name }) => name)).size).toBe(list.length);
  });

  it('lasts for some time, follows the last one without a gap, and does not last forever', () => {
    const { list } = through(400, [event('city.founded', 0)], (year) => ({ wars: year % 60 < 30 ? 9 : 0, elder: { name: 'Alda', realm: 1, person: 2, share: 0.9, years: 60 } }));
    expect(list.length).toBeGreaterThan(5);
    for (const [k, age] of list.entries()) {
      if (k > 0) expect(age.since).toBe(list[k - 1].until);
      if (k > 1 && age.until >= 0) expect(age.until - age.since).toBeGreaterThanOrEqual(AGE.least * TICKS_PER_YEAR);
      if (k > 0) expect(age.theme).not.toBe(list[k - 1].theme);
    }
  });

  it('is announced, and takes stock of the real world', () => {
    const { s, a } = courts(HUMAN, DWARF);
    run(s, CHRONICLE.every * 2);
    expect(s.chronicle.ages.now.theme).toBe('dawn');
    expect(s.events.history.some(({ type }) => type === 'age.begun')).toBe(true);
    const now = survey(s);
    expect(now).toMatchObject({ kingdoms: 2, wars: 0 });
    expect(now.giant.share).toBeCloseTo(Math.max(...s.kingdoms.list.map(({ people }) => people)) / s.kingdoms.list.reduce((sum, { people }) => sum + people, 0));
    expect(now.elder.realm === a.id || now.elder.realm > 0).toBe(true);
    const verdicts = judge(now, s.chronicle.entries);
    expect(verdicts.map(({ score }) => score)).toEqual(verdicts.map(({ score }) => score).sort((x, y) => y - x));
  });
});

/** The Reader with nothing but a world around it. */
function reader(s: Sim) {
  const shell = { chronicleOpen: false, kingdomsOpen: true };
  const opened: string[] = [];
  const g = { sim: s, store: { get: () => ({ shell }), patch: (_: string, change: object) => Object.assign(shell, change) }, publishSoon: () => undefined, cmd: { openLink: (id: number, to: string) => opened.push(`${to} ${id}`) } };
  return { r: new Reader(g as unknown as Game), shell, opened };
}

describe('the reader', () => {
  const world = (): ReturnType<typeof courts> => {
    const all = courts(HUMAN, DWARF);
    all.s.wars.declare(all.s, all.a, all.b);
    run(all.s, CHRONICLE.every);
    return all;
  };

  it('puts the world under its ages, by weight and by topic', () => {
    const { s } = world();
    const { r } = reader(s);
    const count = (): number => r.slice(s).groups.reduce((sum, { lines }) => sum + lines.length, 0);
    const notable = count();
    expect(notable).toBeGreaterThan(2);
    r.setWeight(1);
    expect(count()).toBeGreaterThan(notable);
    r.setWeight(3);
    expect(count()).toBeLessThan(notable);
    expect(r.slice(s).groups.flatMap(({ lines }) => lines).every(({ weight }) => weight === 3)).toBe(true);
    const hidden: TopicId[] = TOPICS.filter((topic) => topic !== 'war');
    for (const topic of hidden) r.toggleTopic(topic);
    expect(r.slice(s).groups.flatMap(({ lines }) => lines).map(({ icon }) => icon)).toEqual(['swords']);
    // Without any topic there would be nothing to read.
    r.toggleTopic('war');
    expect(r.slice(s).topics).toEqual(TOPICS);
    const [newest] = r.slice(s).groups;
    r.toggleOrder();
    expect(r.slice(s).groups[0].name === newest.name).toBe(s.chronicle.ages.list.length < 2);
  });

  it('opens stories out of stories and finds the way back', () => {
    const { s, a, b, to } = world();
    const { r, shell, opened } = reader(s);
    r.open({ to: 'realm', id: a.id });
    expect(shell).toEqual(expect.objectContaining({ chronicleOpen: true, kingdomsOpen: false }));
    r.open({ to: 'city', id: to.id });
    r.open({ to: 'city', id: to.id });
    r.open({ to: 'realm', id: b.id });
    expect(r.slice(s)).toMatchObject({ depth: 3, weight: 1, latest: false, story: { name: b.name, page: true } });
    expect(r.slice(s).lines.length).toBeGreaterThan(1);
    r.back();
    expect(r.slice(s).story?.name).toBe(to.name);
    r.visit();
    expect([shell.chronicleOpen, opened]).toEqual([false, [`city ${to.id}`]]);
    // Whoever opens another story from outside does not come back to the old one.
    r.open({ to: 'realm', id: a.id });
    r.back();
    expect(r.slice(s)).toMatchObject({ story: null, tab: 'world', depth: 0 });
    r.setTab('realms');
    expect(r.slice(s).realms.map(({ id }) => id).sort()).toEqual([a.id, b.id].sort());
    r.reset();
    expect(r.slice(s).depth).toBe(0);
  });

  it('reads the same page again without any work, until something happens', () => {
    const { s, a, b } = world();
    const { r } = reader(s);
    const page = r.slice(s);
    expect(r.slice(s)).toBe(page);
    s.events.emit('pact.signed', 1, { from: a.name, fromId: a.id, to: b.name, toId: b.id, kind: 'alliance' });
    run(s, 1);
    const next = r.slice(s);
    expect(next).not.toBe(page);
    expect(next.groups[0].lines[0].spans.length).toBeGreaterThan(2);
  });

  it('shows a page at a time', () => {
    const { s, a, b } = world();
    const { r } = reader(s);
    r.setWeight(1);
    for (let n = 0; n < CHRONICLE.page * 2; n++) s.events.emit('pact.signed', 1, { from: a.name, fromId: a.id, to: b.name, toId: b.id, kind: 'trade' });
    run(s, 1);
    const count = (): number => r.slice(s).groups.reduce((sum, { lines }) => sum + lines.length, 0);
    const { left } = r.slice(s);
    expect([count(), left > CHRONICLE.page]).toEqual([CHRONICLE.page, true]);
    r.more();
    expect([count(), r.slice(s).left]).toEqual([CHRONICLE.page * 2, left - CHRONICLE.page]);
  });
});

describe('a living world', () => {
  it('writes sentences without a gap, and knows everybody it names', () => {
    const s = live('chronicle');
    const { pool } = s.animals;
    for (const [race, fx, fy] of [[6, 0.3, 0.35], [8, 0.6, 0.6], [9, 0.7, 0.3]]) {
      const at = s.animals.place(s, race, s.world.w * fx, s.world.h * fy, 90);
      for (let n = 0; at && n < 20; n++) {
        const spot = s.animals.place(s, race, at.x, at.y, 8) ?? at;
        s.animals.spawn(s, race, spot.x, spot.y);
      }
    }
    run(s, TICKS_PER_YEAR * 6);
    expect(pool.count).toBeGreaterThan(20);
    const { entries } = s.chronicle;
    expect(entries.length).toBeGreaterThan(8);
    for (const entry of entries) {
      const { spans } = tellEntry(s, entry);
      expect(spans, entry.type).not.toContain('');
      expect(plain(spans)).not.toMatch(/undefined|NaN|[{}|]| {2}|\. [a-z]/);
      // Every name in a sentence has a number in the event.
      for (const [name, [, key]] of Object.entries(factOf(entry.type).refs)) if (String(entry.data[name] ?? '') !== '') expect(Number(entry.data[key]), `${entry.type} ${name}`).toBeGreaterThan(0);
      for (const { to, id } of entry.subjects) expect(s.chronicle.tale(to, id)?.entries).toContain(entry);
    }
    expect(inOrder(entries).map(({ tick }) => tick)).toEqual(entries.map(({ tick }) => tick));
    expect(worldStory(s, entries).reduce((sum, { lines }) => sum + lines.length, 0)).toBe(entries.length);
  });
});
