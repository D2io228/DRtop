import { HOUSE, LAWS, TICKS_PER_YEAR } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { spouseOf } from '../folk/Kin';
import { lives, type Person } from '../folk/Person';

/** More houses than there will ever be. */
const PAIR = 1 << 20;

/** One ruler on one throne. */
export interface Reign {
  readonly person: number;
  readonly name: string;
  readonly female: boolean;
  readonly kingdom: number;
  readonly realm: string;
  /** Number of their house, tick of the crown, and of its end (-1 = it lasts); number of CLAIMS. */
  readonly house: number;
  readonly since: number;
  until: number;
  readonly claim: number;
  /** Whom, or what, they followed. */
  readonly after: string;
  /** Everything that spoke for them (`because`), and who came second, with how many points; 0 = nobody. */
  readonly because: string;
  readonly second: string;
  readonly secondId: number;
  readonly lead: number;
}

/** A family that has worn a crown. */
export interface House {
  readonly id: number;
  readonly race: number;
  readonly culture: number;
  readonly name: string;
  /** What its coat of arms is drawn from. */
  readonly arms: number;
  /** The first ruler, and where and when it was. */
  readonly founder: number;
  readonly since: number;
  readonly place: string;
  readonly x: number;
  readonly y: number;
  /** Everybody who ever belonged to it, in the order in which they came. */
  readonly members: number[];
  readonly reigns: Reign[];
  /** How many are alive, from the last look; tick at which nobody was left, or -1. */
  living: number;
  ended: number;
}

/** Ruling houses. Whoever is crowned without one begins one; children and grandchildren of rulers belong to it. */
export class Houses implements System {
  readonly id = 'houses';
  readonly every = HOUSE.every;
  /** By number; 0 is never used. */
  readonly all: Array<House | null> = [null];
  /** Pairs of houses with a marriage between them that lasts, from the last look. */
  private readonly bonds = new Set<number>();

  init(): void {
    this.all.length = 1;
    this.bonds.clear();
  }

  get(id: number): House | null {
    return this.all[id] ?? null;
  }

  /** Is there a marriage between two houses? */
  bound(a: number, b: number): boolean {
    return this.bonds.has(Math.min(a, b) * PAIR + Math.max(a, b));
  }

  /** Two houses are married from now on. */
  bind(a: number, b: number): void {
    this.bonds.add(Math.min(a, b) * PAIR + Math.max(a, b));
  }

  tick(s: Sim): void {
    this.bonds.clear();
    for (const house of this.all) if (house && house.ended < 0) this.look(s, house);
  }

  /** Who is left? */
  private look(s: Sim, house: House): void {
    house.living = 0;
    for (const id of house.members) {
      const p = s.folk.get(id);
      if (!p || !lives(p)) continue;
      house.living++;
      const other = spouseOf(s, p);
      if (other && other.house !== 0 && other.house !== house.id && lives(other)) this.bind(house.id, other.house);
    }
    if (house.living > 0) return;
    house.ended = s.tick;
    const years = Math.floor(house.reigns.reduce((sum, { since, until }) => sum + (until < 0 ? s.tick : until) - since, 0) / TICKS_PER_YEAR);
    const great = house.reigns.length >= HOUSE.notable.rulers || years >= HOUSE.notable.years;
    if (great) s.effects.sound('fading', house.x, house.y, 0.8, 0.75);
    s.events.emit('house.ended', great ? 2 : 1, { house: house.id, name: house.name, race: house.race, rulers: house.reigns.length, years }, house.x, house.y);
  }

  /** A child is born: whose name does it bear? The house that is closer to a crown; if both are, the law of their people decides. */
  born(s: Sim, p: Person, mother: Person | null, father: Person | null, seed: number): void {
    const near = (parent: Person | null): number => (parent && parent.house !== 0 ? parent.branch + 1 : Infinity);
    const [hers, his] = [near(mother), near(father)];
    if (Math.min(hers, his) > HOUSE.reach) return;
    const law = LAWS[s.cultures.get(p.culture)?.law ?? 0];
    const mothers = hers !== his ? hers < his : law === 'daughters' || (law !== 'sons' && (seed & 1) === 0);
    const parent = mothers ? mother : father;
    if (parent) this.enter(parent.house, p, Math.min(hers, his));
  }

  private enter(id: number, p: Person, branch: number): void {
    p.branch = branch;
    if (p.house === id) return;
    p.house = id;
    const house = this.get(id);
    house?.members.push(p.id);
    if (house) house.living++;
  }

  /** Somebody is crowned: a new house begins, or an old one goes on. */
  enthrone(s: Sim, k: Kingdom, p: Person, why: Pick<Reign, 'claim' | 'after' | 'because' | 'second' | 'secondId' | 'lead'>): Reign {
    const seat = s.cities.get(k.capital);
    if (p.house === 0) {
      const id = this.all.length;
      const place = seat?.name ?? '';
      const taken = this.all.some((house) => house?.name === p.name);
      this.all.push({
        id, race: p.race, culture: p.culture, name: taken ? `${p.name}-${place}` : p.name, arms: hash2(id, p.race, s.world.params.seed.value) & 0xffffff, founder: p.id, since: s.tick, place, x: seat?.x ?? 0, y: seat?.y ?? 0, members: [], reigns: [], living: 0, ended: -1,
      });
      this.enter(id, p, 0);
    }
    p.branch = 0;
    this.gather(s, p, 1);
    const reign: Reign = { person: p.id, name: p.name, female: p.female, kingdom: k.id, realm: k.name, house: p.house, since: s.tick, until: -1, ...why };
    this.get(p.house)?.reigns.push(reign);
    k.reigns.push(reign);
    return reign;
  }

  /** Children and grandchildren of a new ruler come closer to the crown. Whoever is as close to another one stays there. */
  private gather(s: Sim, p: Person, branch: number): void {
    if (branch > HOUSE.reach) return;
    for (const id of p.children) {
      const child = s.folk.get(id);
      if (!child || (child.house !== 0 && child.house !== p.house && child.branch <= branch)) continue;
      if (child.house === p.house && child.branch < branch) continue;
      this.enter(p.house, child, branch);
      this.gather(s, child, branch + 1);
    }
  }

  /** The house on a throne, or the last one. */
  on(k: Kingdom): House | null {
    return this.get(k.reigns.at(-1)?.house ?? 0);
  }
}

/** Ticks for which the same house has ruled a kingdom without a break. */
export function heldFor(s: Sim, k: Kingdom): number {
  const last = k.reigns.at(-1);
  if (!last) return 0;
  let { since } = last;
  for (let n = k.reigns.length - 2; n >= 0 && k.reigns[n].house === last.house; n--) ({ since } = k.reigns[n]);
  return s.tick - since;
}

/** Somebody of one ruling house is married to somebody of the other; the two people, or null. */
export function bondOf(s: Sim, a: House, b: House): [Person, Person] | null {
  if (a.living === 0 || b.living === 0) return null;
  for (const id of a.members) {
    const p = s.folk.get(id);
    if (!p || !lives(p)) continue;
    const other = spouseOf(s, p);
    if (other && lives(other) && other.house === b.id) return [p, other];
  }
  return null;
}
