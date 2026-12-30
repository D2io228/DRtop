import { CHRONICLE } from '../engine/config';
import type { EventData, GameEvent, Importance } from '../engine/EventBus';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { slotOf } from '../folk/Person';
import { Ages } from './Ages';
import { Annals } from './Annals';
import { Atlas } from './Atlas';
import { Tally } from './Tally';
import { FACT_TYPES, factOf, subjectsOf, type FactType, type Subject, type SubjectKind } from './Subjects';

/** Something that has happened, as it is remembered. */
export interface Entry {
  readonly id: number;
  /** How many events of its kind were written down before it: the wording takes turns. */
  readonly nth: number;
  readonly type: FactType;
  readonly tick: number;
  /** 1 = a detail, 2 = notable, 3 = historic. */
  readonly weight: Exclude<Importance, 0>;
  /** Where it was; -1 = nowhere in particular. */
  readonly x: number;
  readonly y: number;
  readonly data: EventData;
  readonly subjects: readonly Subject[];
}

/** Everything that is remembered of one person, city, kingdom, faith … */
export interface Tale {
  readonly to: SubjectKind;
  readonly id: number;
  /** What it was called when it was last heard of. */
  name: string;
  entries: Entry[];
}

const keyOf = (to: SubjectKind, id: number): string => `${to} ${id}`;

/**
 * The memory of the world. It listens to the events, keeps those somebody will ask for one day, and
 * knows for everybody and everything what has been told of them, also when they are long gone.
 */
export class Chronicle implements System {
  readonly id = 'chronicle';
  readonly every = CHRONICLE.every;
  /** Oldest first. */
  entries: Entry[] = [];
  readonly annals = new Annals();
  readonly ages = new Ages();
  readonly tally = new Tally();
  readonly atlas = new Atlas();
  /** Grows with everything that is written down or forgotten. */
  version = 0;
  private count = 0;
  private readonly kinds = new Map<FactType, number>();
  private readonly tales = new Map<string, Tale>();
  /** City → tick of the last famine that was told. */
  private readonly hungry = new Map<number, number>();

  init(s: Sim): void {
    this.entries = [];
    this.tales.clear();
    this.hungry.clear();
    this.kinds.clear();
    this.annals.clear();
    this.version = this.count = 0;
    for (const type of FACT_TYPES) s.events.on(type, (event) => this.record(s, type, event));
    this.ages.begin(s);
    this.tally.init(s);
    this.atlas.init(s);
  }

  tick(s: Sim): void {
    this.annals.look(s);
    this.tally.look(s);
    this.atlas.look(s);
    this.ages.look(s, this.entries);
  }

  /** What is remembered of somebody or something, or null. */
  tale(to: SubjectKind, id: number): Tale | null {
    return this.tales.get(keyOf(to, id)) ?? null;
  }

  private record(s: Sim, type: FactType, event: GameEvent): void {
    const { refs, weight, ends } = factOf(type);
    let data = event.data ?? {};
    const worth = typeof weight === 'number' ? weight : weight(data, event.importance);
    if (worth === 0 || (type === 'city.famine' && this.again(event))) return;
    let { x = -1, y = -1 } = event;
    if ('place' in refs && data.place === undefined) data = { ...data, ...near(s, x, y) };
    const subjects = withRealms(s, subjectsOf(type, data));
    if (x < 0) {
      // A kingdom that is gone has no seat any more, but it had one.
      const last = this.annals.realms.get(subjects.find(({ to }) => to === 'realm')?.id ?? 0);
      if (last) ({ x, y } = last);
    }
    if (ends) this.drop(this.entries.findLast((e) => e.type === ends[0] && e.data[ends[1]] === data[ends[1]]));
    const nth = this.kinds.get(type) ?? 0;
    this.kinds.set(type, nth + 1);
    const entry: Entry = { id: ++this.count, nth, type, tick: event.tick, weight: worth, x, y, data, subjects };
    this.entries.push(entry);
    for (const [name, [to, id]] of Object.entries(refs)) this.file(entry, to, Number(data[id] ?? 0), String(data[name] ?? ''));
    for (const { to, id } of subjects) if (to === 'realm' || to === 'house') this.file(entry, to, id, (to === 'realm' ? s.kingdoms : s.houses).get(id)?.name ?? '');
    this.version++;
    if (this.entries.length > CHRONICLE.limit) this.forget();
  }

  /** Has the hunger of this city been told not long ago? */
  private again({ data, tick }: GameEvent): boolean {
    const city = Number(data?.city);
    const last = this.hungry.get(city) ?? -Infinity;
    this.hungry.set(city, tick);
    return tick - last < CHRONICLE.famine;
  }

  private file(entry: Entry, to: SubjectKind, id: number, name: string): void {
    if (id <= 0) return;
    const key = keyOf(to, id);
    let tale = this.tales.get(key);
    if (!tale) this.tales.set(key, (tale = { to, id, name, entries: [] }));
    if (name !== '') tale.name = name;
    if (tale.entries.at(-1) !== entry) tale.entries.push(entry);
  }

  private drop(entry: Entry | undefined): void {
    if (!entry) return;
    this.entries.splice(this.entries.lastIndexOf(entry), 1);
    for (const { to, id } of entry.subjects) {
      const tale = this.tale(to, id);
      if (tale) tale.entries.splice(tale.entries.lastIndexOf(entry), 1);
    }
  }

  /** Details go first, then what was notable; the oldest before the others. Historic things stay forever. */
  private forget(): void {
    const gone = new Set<Entry>();
    for (const weight of [1, 2]) {
      for (const entry of this.entries) {
        if (gone.size >= CHRONICLE.forgets) break;
        if (entry.weight === weight) gone.add(entry);
      }
    }
    this.entries = this.entries.filter((entry) => !gone.has(entry));
    for (const tale of this.tales.values()) tale.entries = tale.entries.filter((entry) => !gone.has(entry));
  }
}

/** What happens in a city, or to one of its people, belongs to the story of its kingdom as well. */
function withRealms(s: Sim, subjects: Subject[]): Subject[] {
  const cities = subjects.filter(({ to }) => to === 'city').map(({ id }) => id);
  if (subjects.length === 1 && subjects[0].to === 'person') cities.push(cityOf(s, subjects[0].id));
  for (const city of cities) {
    const realm = s.cities.get(city)?.realm ?? 0;
    if (realm > 0 && !subjects.some(({ to, id }) => to === 'realm' && id === realm)) subjects.push({ to: 'realm', id: realm });
  }
  return subjects;
}

function cityOf(s: Sim, person: number): number {
  const i = slotOf(s, s.folk.get(person));
  return i < 0 ? 0 : s.animals.pool.city[i];
}

/** The nearest city, if it is near enough to give a place its name. */
function near(s: Sim, x: number, y: number): EventData {
  let [place, placeId] = ['', 0];
  let least: number = CHRONICLE.near;
  for (const c of s.cities.list) {
    const far = Math.hypot(c.x - x, c.y - y);
    if (far < least) [place, placeId, least] = [c.name, c.id, far];
  }
  return { place, placeId };
}
