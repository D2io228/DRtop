import { CHRONICLE, LOADS, TITLES, TRADE_ROUTE } from '../engine/config';
import type { EventData, EventType, Importance } from '../engine/EventBus';

/** Whatever has a story of its own. */
export type SubjectKind = 'person' | 'city' | 'culture' | 'house' | 'realm' | 'faith' | 'plague' | 'dragon' | 'line';

export interface Subject {
  readonly to: SubjectKind;
  readonly id: number;
}

/** Placeholder of a sentence → what the name in it belongs to, and where its number is. */
export type Refs = Readonly<Record<string, readonly [to: SubjectKind, id: string]>>;

interface Fact {
  readonly refs: Refs;
  /** The number of a ruling house whose story it belongs to as well. */
  readonly house?: string;
  /** 1 = a detail, 2 = notable, 3 = historic, 0 = not worth telling. */
  readonly weight: Importance | ((d: EventData, importance: Importance) => Importance);
  /** It takes the place of what was said when the same thing began: type, and the number both carry. */
  readonly ends?: readonly [begun: EventType, id: string];
}

const REALMS = { from: ['realm', 'fromId'], to: ['realm', 'toId'] } as const satisfies Refs;
const TOWNS = { from: ['city', 'fromId'], to: ['city', 'toId'] } as const satisfies Refs;
const CITY = ['city', 'city'] as const;
const REALM = ['realm', 'kingdom'] as const;
const PERSON = ['person', 'person'] as const;
const CLANS = { name: ['line', 'line'], other: ['line', 'otherLine'], city: ['city', 'at'] } as const satisfies Refs;

const bySize = (key: string, [small, large]: readonly [number, number]) => (d: EventData): Importance => (Number(d[key]) >= large ? 3 : Number(d[key]) >= small ? 2 : 1);

const SPOKEN: ReadonlySet<string> = new Set(['founder', 'prophet'] satisfies Array<(typeof TITLES)[number]['key']>);

/** Everything the Chronicle writes down. What is missing here happens too often, or matters to nobody later. */
export const FACTS = {
  'age.begun': { refs: { of: ['realm', 'realmId'], who: ['person', 'person'] }, weight: 3 },
  'fire.ended': { refs: { place: ['city', 'placeId'] }, weight: (d) => (Number(d.tiles) >= CHRONICLE.blaze[1] ? 2 : Number(d.tiles) >= CHRONICLE.blaze[0] ? 1 : 0) },
  'species.extinct': { refs: {}, weight: 2 },
  'species.returned': { refs: {}, weight: 1 },
  'species.arrived': { refs: {}, weight: 1 },
  firewhirl: { refs: {}, weight: 2 },
  'shock.over': { refs: {}, weight: (d) => (Number(d.houses) + Number(d.killed) > 0 || Number(d.trees) >= 60 ? 2 : 0) },
  'veil.began': { refs: {}, weight: 3 },
  'age.passed': { refs: {}, weight: 3 },
  'veil.over': { refs: {}, weight: 3 },
  'bridge.fell': { refs: { name: CITY }, weight: (d) => (Number(d.n) >= LOADS.told ? 2 : 0) },
  'ice.broke': { refs: { name: CITY }, weight: 2 },
  'hail.fell': { refs: { name: CITY }, weight: (d) => (Number(d.roofs) >= 3 || Number(d.crops) >= 20 ? 2 : 1) },
  'dust.over': { refs: { name: CITY }, weight: (d) => (Number(d.crops) >= 12 ? 1 : 0) },
  'sea.risen': { refs: {}, weight: 2 },
  'sea.fallen': { refs: {}, weight: 2 },
  'river.cutoff': { refs: { place: ['city', 'placeId'] }, weight: (d) => (Number(d.tiles) >= 14 ? 1 : 0) },
  'river.captured': { refs: { place: ['city', 'placeId'] }, weight: 2 },
  'lake.formed': { refs: { place: ['city', 'placeId'] }, weight: 1 },
  'meteor.impact': { refs: { place: ['city', 'placeId'] }, weight: (d) => (Number(d.killed) >= CHRONICLE.impact ? 3 : 2) },
  'storm.hit': { refs: { name: CITY }, weight: (d) => (d.burns === 1 ? 2 : 1) },

  'climate.turned': { refs: {}, weight: 3 },
  'climate.over': { refs: {}, weight: 2 },
  'drought.began': { refs: { name: CITY }, weight: (d) => (d.city === 0 ? 0 : 1) },
  'blizzard.began': { refs: {}, weight: 0 },
  'blizzard.over': { refs: { name: CITY }, weight: (d) => (Number(d.people) >= 8 ? 3 : Number(d.people) > 0 || (d.name !== '' && Number(d.crops) >= 12) ? 2 : 0) },
  'water.watch': { refs: { name: CITY }, weight: 1 },
  'dike.closed': { refs: { name: CITY }, weight: 1 },
  'canal.opened': { refs: { name: CITY }, weight: 1 },
  'canal.dry': { refs: { name: CITY }, weight: 1 },
  'canal.back': { refs: { name: CITY }, weight: 1 },
  'wave.rose': { refs: {}, weight: 0 },
  'wave.over': { refs: { name: CITY }, weight: (d) => (Number(d.houses) >= 6 || Number(d.people) >= 10 ? 3 : Number(d.houses) + Number(d.people) + Number(d.boats) > 0 ? 2 : 1) },
  'tempest.began': { refs: {}, weight: 1 },
  'tempest.landed': { refs: { name: CITY }, weight: 0 },
  'tempest.over': { refs: { name: CITY }, weight: (d) => (Number(d.houses) >= 6 || Number(d.people) >= 10 ? 3 : Number(d.houses) + Number(d.people) + Number(d.boats) > 0 ? 2 : 1) },
  'tornado.began': { refs: {}, weight: 0 },
  'tornado.over': { refs: { name: CITY }, weight: (d) => (Number(d.houses) >= 4 || Number(d.killed) >= 6 ? 3 : Number(d.houses) + Number(d.killed) > 0 ? 2 : 0) },
  'gale.over': { refs: { name: CITY }, weight: (d) => (Number(d.houses) >= 5 ? 3 : Number(d.houses) > 0 ? 2 : Number(d.trees) >= 150 || (d.name !== '' && Number(d.crops) >= 25) ? 1 : 0) },
  'river.flood': { refs: { name: CITY }, weight: (d) => (d.city === 0 || Number(d.houses) + Number(d.fields) === 0 ? 0 : Number(d.houses) > 0 ? 2 : 1) },

  'city.founded': { refs: { name: CITY, from: ['city', 'fromId'], realm: ['realm', 'realmId'] }, weight: 2 },
  'city.grown': { refs: { name: CITY }, weight: (d) => (Number(d.rank) >= 4 ? 3 : Number(d.rank) >= 3 ? 2 : 1) },
  'city.abandoned': { refs: { name: CITY }, weight: 2 },
  'city.famine': { refs: { name: CITY }, weight: 1 },
  'city.left': { refs: { name: CITY, to: ['city', 'toId'] }, weight: 2 },
  'raid.struck': { refs: TOWNS, weight: 1 },
  'raid.beaten': { refs: TOWNS, weight: 1 },
  'grudge.begun': { refs: { name: REALM, other: ['realm', 'otherId'] }, weight: (d) => (d.why === 'raid' ? 0 : 1) },

  'kingdom.founded': { refs: { name: REALM, seat: ['city', 'seatId'] }, weight: 3 },
  'kingdom.capital': { refs: { name: REALM, city: ['city', 'cityId'] }, weight: 2 },
  'kingdom.fallen': { refs: { name: REALM, by: ['realm', 'byId'] }, weight: 3 },
  'kingdom.split': { refs: REALMS, weight: 3 },
  'kingdom.united': { refs: REALMS, weight: 3 },
  'era.reached': { refs: { name: REALM }, weight: (d) => (d.first === 1 ? 3 : 1) },
  'ruler.crowned': { refs: { name: PERSON, realm: REALM }, house: 'house', weight: (_, importance) => (importance >= 2 ? 2 : 1) },
  'ruler.died': { refs: { name: PERSON, realm: REALM }, house: 'house', weight: 2 },
  'ruler.deposed': { refs: { name: PERSON, realm: REALM }, house: 'house', weight: 3 },
  'ruler.maddened': { refs: { name: PERSON, realm: REALM }, house: 'house', weight: 2 },
  'pact.signed': { refs: REALMS, weight: (d) => (d.kind === 'trade' ? 1 : 2) },
  'pact.ended': { refs: REALMS, weight: (d) => (d.relation === 'trade' ? 1 : 2) },

  'war.declared': { refs: REALMS, weight: 3 },
  'war.joined': { refs: { name: ['realm', 'nameId'], side: ['realm', 'sideId'], foe: ['realm', 'foeId'] }, weight: 2 },
  'war.refused': { refs: { name: ['realm', 'nameId'], side: ['realm', 'sideId'] }, weight: 1 },
  'war.ended': { refs: { ...REALMS, winner: ['realm', 'winnerId'], loser: ['realm', 'loserId'], creed: ['faith', 'creedId'] }, weight: (d) => (d.loser === '' ? 1 : 3) },
  'army.marches': { refs: { name: REALM, goal: ['city', 'goalId'], general: PERSON }, weight: 1 },
  'battle.begun': { refs: { one: ['realm', 'oneId'], other: ['realm', 'otherId'] }, weight: 2 },
  'battle.ended': { refs: { winner: ['realm', 'winnerId'], loser: ['realm', 'loserId'] }, weight: bySize('people', CHRONICLE.battle), ends: ['battle.begun', 'battle'] },
  'general.fell': { refs: { general: PERSON, name: REALM }, weight: 1 },
  'siege.begun': { refs: { name: CITY, by: ['realm', 'byId'] }, weight: 2 },
  'siege.lifted': { refs: { name: CITY, by: ['realm', 'byId'] }, weight: 2, ends: ['siege.begun', 'siege'] },
  'city.captured': { refs: { name: CITY, from: ['realm', 'fromId'], by: ['realm', 'byId'] }, weight: 3, ends: ['siege.begun', 'siege'] },
  'city.razed': { refs: { name: CITY, from: ['realm', 'fromId'], by: ['realm', 'byId'] }, weight: 3, ends: ['siege.begun', 'siege'] },
  'city.freed': { refs: { name: CITY, by: ['realm', 'byId'] }, weight: 2, ends: ['siege.begun', 'siege'] },
  'refugees.fled': { refs: TOWNS, weight: 1 },
  'army.landed': { refs: { name: REALM, goal: ['city', 'goalId'], general: PERSON }, weight: 2 },
  'sea.battle': { refs: { by: ['realm', 'byId'], from: ['realm', 'fromId'] }, weight: (_, importance) => importance },
  'city.ceded': { refs: { name: CITY, ...REALMS }, weight: (d) => (d.from === '' ? 2 : 1) },
  'city.revolted': { refs: { name: CITY, ...REALMS }, weight: 3 },
  'city.returned': { refs: { name: CITY, ...REALMS }, weight: 2 },

  'faith.founded': { refs: { name: ['faith', 'faith'], prophet: PERSON, place: ['city', 'placeId'] }, weight: 3 },
  'faith.split': { refs: { name: ['faith', 'faith'], prophet: PERSON, place: ['city', 'placeId'], from: ['faith', 'fromId'] }, weight: 3 },
  'faith.lost': { refs: { name: ['faith', 'faith'] }, weight: 2 },
  'city.faith': { refs: { name: CITY, to: ['faith', 'faith'], from: ['faith', 'fromId'] }, weight: 1 },
  'crown.faith': { refs: { name: PERSON, realm: REALM, to: ['faith', 'faith'], from: ['faith', 'fromId'] }, weight: 2 },
  'house.ended': { refs: { name: ['house', 'house'] }, weight: (d) => (Number(d.rulers) > 1 ? 2 : 1) },
  'house.wed': { refs: { one: ['person', 'oneId'], other: ['person', 'otherId'], from: ['house', 'fromId'], to: ['house', 'toId'], realm: REALM }, weight: 1 },
  // A wedding that binds two houses is told as such.
  'person.wed': { refs: { name: PERSON, spouse: ['person', 'other'], realm: REALM }, weight: (d) => (d.bound === 1 ? 0 : 1) },
  'person.slew': { refs: { name: PERSON, other: ['person', 'otherId'] }, weight: 1 },
  'realm.coined': { refs: { name: REALM }, weight: 2 },
  'realm.debased': { refs: { name: REALM, ruler: PERSON }, weight: 1 },
  'state.broke': { refs: { name: REALM }, weight: 2 },
  'city.defaulted': { refs: { name: CITY }, weight: 2 },
  'family.ruined': { refs: { city: ['city', 'at'] }, weight: 0 },
  'state.formed': { refs: { realm: REALM, ruler: PERSON }, weight: 3 },
  'law.passed': { refs: { realm: REALM, ruler: PERSON }, weight: 1 },
  'law.refused': { refs: { realm: REALM, ruler: PERSON }, weight: 0 },
  'war.blocked': { refs: { realm: REALM, foe: ['realm', 'foeId'], ruler: PERSON }, weight: 2 },
  'plot.found': { refs: { name: PERSON, ruler: ['person', 'rulerId'], realm: REALM }, weight: 2 },
  'plot.failed': { refs: { name: PERSON, ruler: ['person', 'rulerId'], realm: REALM }, weight: 2 },
  'crown.laid': { refs: { name: PERSON, heir: ['person', 'heirId'], realm: REALM }, weight: 2 },
  'regent.named': { refs: { name: PERSON, ruler: ['person', 'rulerId'], realm: REALM }, weight: (d) => (d.first === 0 ? 0 : 2) },
  'realm.divided': { refs: { realm: REALM, other: ['realm', 'otherId'], name: PERSON, heir: ['person', 'heirId'] }, weight: 3 },
  'family.ennobled': { refs: { name: ['line', 'line'], city: ['city', 'at'], ruler: ['person', 'crown'], head: PERSON }, weight: 1 },
  'family.disgraced': { refs: { name: ['line', 'line'], city: ['city', 'at'] }, weight: 1 },
  'clan.head': { refs: { name: ['line', 'line'], head: PERSON }, weight: 1 },
  'clan.ended': { refs: { name: ['line', 'line'], city: ['city', 'at'] }, weight: 1 },
  'clan.feud': { refs: CLANS, weight: 2 },
  'clan.peace': { refs: CLANS, weight: 1 },
  'person.divorced': { refs: { name: PERSON, spouse: ['person', 'other'] }, weight: 1 },
  // Who founds a kingdom or a faith earns a name by it, and is spoken of already.
  'person.titled': { refs: { name: PERSON }, weight: (d, importance) => (importance >= 2 && !SPOKEN.has(TITLES[Number(d.title)].key) ? 1 : 0) },
  'hero.fell': { refs: { name: PERSON, realm: ['realm', 'realmId'], place: ['city', 'placeId'] }, weight: 2 },
  'culture.born': { refs: { name: ['culture', 'culture'], from: ['culture', 'fromId'], place: ['city', 'placeId'] }, weight: 2 },
  'culture.mixed': { refs: { name: ['culture', 'culture'], from: ['culture', 'fromId'], other: ['culture', 'otherId'], place: ['city', 'placeId'] }, weight: 2 },
  'discovery.made': { refs: { name: REALM, who: ['person', 'person'] }, weight: (d) => (d.first === 1 ? (Number(d.level) >= 4 ? 3 : 2) : 1) },
  'knowledge.lost': { refs: { name: REALM }, weight: (d) => (d.world === 1 ? 3 : 2) },
  'army.melted': { refs: { name: ['realm', 'kingdom'], goal: ['city', 'goalId'] }, weight: 2 },
  'captives.taken': { refs: { ...REALMS, name: CITY }, weight: (d) => (Number(d.n) > 5 ? 2 : 1) },
  'captives.exchanged': { refs: REALMS, weight: 1 },
  'captive.ransomed': { refs: { ...REALMS, name: PERSON }, weight: 1 },
  'news.heard': { refs: { name: CITY, realm: ['realm', 'realmId'] }, weight: (d) => (d.news === 'revolt' || d.news === 'fallen' ? 2 : 1) },
  'news.caught': { refs: { name: CITY, realm: ['realm', 'realmId'] }, weight: 1 },
  'spy.caught': { refs: { ...REALMS, name: PERSON }, weight: 2 },
  'spy.done': { refs: { ...REALMS, name: PERSON }, weight: 1 },
  'coalition.formed': { refs: { foe: ['realm', 'foeId'], first: ['realm', 'firstId'] }, weight: 3 },
  'coalition.ended': { refs: { foe: ['realm', 'foeId'] }, weight: 1 },
  'city.bought': { refs: { ...REALMS, name: CITY }, weight: 2 },
  'crown.inherited': { refs: { ...REALMS, ruler: PERSON }, weight: 3 },
  'crown.fed': { refs: { name: CITY, realm: ['realm', 'realmId'] }, weight: 1 },
  'league.founded': { refs: { name: CITY }, weight: 3 },
  'league.joined': { refs: { name: CITY }, weight: 1 },
  'league.shuns': { refs: { name: CITY, realm: ['realm', 'realmId'] }, weight: 2 },
  'league.ended': { refs: {}, weight: 1 },
  'company.founded': { refs: { name: CITY }, weight: 2 },
  'company.post': { refs: { name: CITY }, weight: 1 },
  'company.ended': { refs: { name: CITY }, weight: 2 },
  'culture.custom': { refs: { name: ['culture', 'culture'], from: ['culture', 'fromId'] }, weight: 1 },
  'city.feast': { refs: { name: CITY }, weight: 1 },
  'city.rescued': { refs: { name: CITY }, weight: 2 },
  'faith.reformed': { refs: { name: ['faith', 'faith'], prophet: PERSON, place: ['city', 'placeId'] }, weight: 2 },
  'culture.lost': { refs: { name: ['culture', 'culture'] }, weight: 2 },
  'city.culture': { refs: { name: CITY, from: ['culture', 'fromId'], to: ['culture', 'culture'] }, weight: 1 },

  'plague.begun': { refs: { name: ['plague', 'plague'], town: CITY, first: PERSON }, weight: 2 },
  'plague.reached': { refs: { name: ['plague', 'plague'], town: CITY, person: ['person', 'by'] }, weight: 1 },
  'plague.over': { refs: { name: ['plague', 'plague'] }, weight: (d) => (Math.max(Number(d.dead), Number(d.risen)) >= CHRONICLE.impact * 2 ? 3 : 2) },
  'city.locked': { refs: { name: CITY, plague: ['plague', 'plagueId'], from: ['city', 'fromId'] }, weight: 1 },

  // A quake that hurt cities is told as their story.
  'quake.struck': { refs: { place: ['city', 'placeId'] }, weight: (d) => (Number(d.hit) > 0 ? 0 : 1) },
  'city.quaked': { refs: { name: CITY }, weight: (d) => (Number(d.dead) >= CHRONICLE.impact ? 3 : 2) },
  'volcano.born': { refs: { place: ['city', 'placeId'] }, weight: 3 },
  'volcano.stirs': { refs: { place: ['city', 'placeId'] }, weight: 1 },
  'volcano.woke': { refs: { place: ['city', 'placeId'] }, weight: (d) => (Number(d.years) >= 5 ? 3 : 2) },
  'volcano.ended': { refs: { place: ['city', 'placeId'] }, weight: (d) => (Number(d.dead) + Number(d.ruined) > 0 ? 2 : 1) },
  'city.scorched': { refs: { name: CITY }, weight: (d) => (Number(d.dead) >= CHRONICLE.impact ? 3 : 2) },
  'island.formed': { refs: { place: ['city', 'placeId'] }, weight: 2 },
  // Most slides hurt nobody, and nobody speaks of them.
  'slide.fell': { refs: { city: ['city', 'cityId'], place: ['city', 'placeId'] }, weight: (d) => (Number(d.dead) >= CHRONICLE.impact ? 3 : Number(d.dead) + Number(d.ruined) > 0 ? 2 : Number(d.dam) + Number(d.roads) + Number(d.fields) > 0 ? 1 : 0) },
  'sea.taken': { refs: { name: CITY, realm: ['realm', 'realm'] }, weight: 2 },
  // Whose boat it was nobody can say when the city is gone.
  'boat.lost': { refs: { name: CITY }, weight: (d) => (d.name === '' ? 0 : 1) },
  'dock.lost': { refs: { name: CITY, realm: ['realm', 'realm'] }, weight: 1 },
  // Between the towns of one realm, and for the third pair of the same two realms, it is everyday life.
  'route.opened': { refs: TOWNS, weight: (d) => (d.first === 1 ? (d.sea === 1 ? 2 : 1) : 0) },
  'route.closed': { refs: TOWNS, weight: (d) => (d.kin === 1 || Number(d.years) < TRADE_ROUTE.tale[0] ? 0 : Number(d.years) >= TRADE_ROUTE.tale[1] ? 2 : 1) },
  'caravan.robbed': { refs: { ...TOWNS, by: ['city', 'byId'] }, weight: 1 },

  'dragon.came': { refs: { name: ['dragon', 'dragon'], place: ['city', 'placeId'] }, weight: 3 },
  'dragon.raid': { refs: { name: ['dragon', 'dragon'], city: ['city', 'cityId'] }, weight: 2 },
  'dragon.beaten': { refs: { name: ['dragon', 'dragon'], city: ['city', 'cityId'] }, weight: 2 },
  'dragon.slain': { refs: { name: ['dragon', 'dragon'], slayer: PERSON, realm: ['realm', 'realmId'] }, weight: 3 },
} as const satisfies Partial<Record<EventType, Fact>>;

export type FactType = keyof typeof FACTS;
export const FACT_TYPES = Object.keys(FACTS) as FactType[];
export const factOf = (type: FactType): Fact => FACTS[type];

/** Everybody and everything an event is about. */
export function subjectsOf(type: FactType, data: EventData): Subject[] {
  const list: Subject[] = [];
  const { refs, house } = factOf(type);
  for (const [to, key] of [...Object.values(refs), ...(house ? [['house', house] as const] : [])]) {
    const id = Number(data[key] ?? 0);
    if (id > 0 && !list.some((one) => one.to === to && one.id === id)) list.push({ to, id });
  }
  return list;
}
