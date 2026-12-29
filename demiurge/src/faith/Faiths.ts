import { STAND } from '../world/Building';
import { kindFor, kindOf, reform, signsOf, tenetKey } from './Kinds';
import { AURA_KIND, BUILDING, FAITH, FAMINE, JOB, REFORM, SCHISM, SICKNESS, SIGNS_OF_FAITH, TICKS_PER_YEAR } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { FAITH_NAMES } from '../engine/strings/names';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { dropWork } from '../civ/Work';
import { honor } from '../folk/Deeds';
import { spouseOf } from '../folk/Kin';
import { slotOf, type Person } from '../folk/Person';
import { because } from '../realm/Because';
import { sumOf } from '../realm/Opinions';
import { rulerOf } from '../realm/Rulers';
import { tenetsFor, type Faith, type Turn } from './Faith';
import { chosenIn, PART_OF_YEAR, weighSchism, type SchismKey } from './Persuasion';
import { knob } from '../politics/State';

/** Looks per year. */
const LOOKS = Math.round(1 / PART_OF_YEAR);
/** What made somebody listen to a voice from above. */
export type CallKey = 'voice' | 'plague' | 'famine' | 'war' | 'sign' | 'revelation' | 'saved';

/** All faiths: who preached them first, who believes in them, and how they spread, break apart and end. */
export class Faiths implements System {
  readonly id = 'faiths';
  readonly every = FAITH.every;
  /** Every faith there has ever been, by number; 0 is never used. */
  readonly all: Array<Faith | null> = [null];
  /** Those who carry the word to other cities, by handle: the city they are on the way to. */
  readonly sent = new Map<number, number>();
  /** Changes with everything the map shows. */
  version = 0;
  /** What every crown believed at the last look. */
  private readonly crowns = new Map<number, number>();
  private readonly prophets = new Set<number>();

  init(): void {
    this.all.length = 1;
    this.sent.clear();
    this.crowns.clear();
    this.prophets.clear();
    this.version++;
  }

  get(id: number): Faith | null {
    return this.all[id] ?? null;
  }

  living(): number {
    let n = 0;
    for (const faith of this.all) if (faith && faith.lost < 0) n++;
    return n;
  }

  isProphet = (p: Person): boolean => this.prophets.has(p.id);

  /** What a crown kneels before: whatever the ruler believes, or the capital as long as there is none. */
  of(s: Sim, realm: number): Faith | null {
    const k = s.kingdoms.get(realm);
    if (!k) return null;
    const i = rulerOf(s, k);
    return this.get(i >= 0 ? s.folk.of(s, i).faith : (s.cities.get(k.capital)?.faith ?? 0));
  }

  /** What a child is taught at home: the faith of one of the parents. */
  taught(mother: Person | null, father: Person | null, seed: number): number {
    const [hers, his] = [mother?.faith ?? 0, father?.faith ?? 0];
    if (hers === 0 || his === 0) return hers || his;
    return hash01(seed, 7, 97) < 0.5 ? hers : his;
  }

  /** Somebody believes something else from now on. */
  convert(s: Sim, p: Person, faith: Faith, how: Turn, by = 0, why = '', all = ''): void {
    if (p.faith === faith.id) return;
    p.faith = faith.id;
    p.belief = { since: s.tick, how, by, why, because: all };
    if (how === 'sermon') faith.won++;
  }

  /** Somebody begins to speak of what nobody has heard before. `mother` = the faith they break with. */
  arise(s: Sim, i: number, why: CallKey | SchismKey, mother: Faith | null, all = '', what = -1): Faith {
    const { pool } = s.animals;
    const p = s.folk.of(s, i);
    const home = s.cities.get(pool.city[i]);
    const id = this.all.length;
    const seed = hash2(id, p.id, s.world.params.seed.value ^ 0x5e17);
    const kind = what >= 0 ? what : kindFor(s, home, mother, seed);
    const sign = mother?.sign ?? this.freeSign(seed, kind);
    const faith: Faith = {
      id, name: this.nameFor(sign, seed), sign, kind, reformed: -1, tenets: tenetsFor(p, s.cultures.get(p.culture), seed, mother), parent: mother?.id ?? 0, prophet: p.id, race: p.race, culture: p.culture,
      born: s.tick, x: pool.x[i], y: pool.y[i], place: home?.name ?? '', city: home?.id ?? 0, why, because: all, broke: s.tick, people: 0, cities: 0, won: 0, lost: -1,
    };
    this.all.push(faith);
    this.prophets.add(p.id);
    this.convert(s, p, faith, 'prophet');
    if (home) {
      dropWork(s, i);
      pool.job[i] = JOB.priest;
    }
    this.gather(s, i, p, faith, home);
    honor(s, p, 'faith', faith.name);
    this.version++;
    s.effects.sound(mother ? 'schism' : 'prophecy', pool.x[i], pool.y[i]);
    s.effects.burst('insight', pool.x[i], pool.y[i], 2.4, 1.4);
    s.events.emit(mother ? 'faith.split' : 'faith.founded', 3, { faith: id, name: faith.name, person: p.id, prophet: p.name, place: faith.place, race: p.race, why, from: mother?.name ?? '', fromId: mother?.id ?? 0, placeId: faith.city, because: all }, pool.x[i], pool.y[i]);
    return faith;
  }

  /** The first who listen: the family, and whoever stands around. */
  private gather(s: Sim, i: number, p: Person, faith: Faith, home: City | null): void {
    const { pool } = s.animals;
    const other = spouseOf(s, p);
    for (const kin of [other, ...p.children.map((id) => s.folk.get(id))]) if (kin && slotOf(s, kin) >= 0) this.convert(s, kin, faith, 'first', p.id);
    for (const j of home?.members ?? []) {
      if (j === i || Math.hypot(pool.x[j] - pool.x[i], pool.y[j] - pool.y[i]) > FAITH.first.reach || s.rng.float() >= FAITH.first.share) continue;
      this.convert(s, s.folk.of(s, j), faith, 'first', p.id);
      s.effects.burst('insight', pool.x[j], pool.y[j], 0.4, 1.2);
    }
  }

  private freeSign(seed: number, kind: number): number {
    const taken = new Set(this.all.map((faith) => (faith && faith.lost < 0 ? faith.sign : -1)));
    const order = SIGNS_OF_FAITH.map((_, n) => n).sort((a, b) => hash01(a, seed, 41) - hash01(b, seed, 41));
    const own = signsOf(kind);
    return order.find((n) => own.includes(n) && !taken.has(n)) ?? order.find((n) => !taken.has(n)) ?? order[0];
  }

  private nameFor(sign: number, seed: number): string {
    const { forms, looks, words } = FAITH_NAMES;
    const own = words[SIGNS_OF_FAITH[sign]];
    let name = '';
    for (let n = 0; n < 24; n++) {
      const look = looks[hash2(n, 1, seed) % looks.length];
      name = forms[hash2(n, 2, seed) % forms.length].replace('{sign}', `${look}${look === '' ? '' : ' '}${own[hash2(n, 3, seed) % own.length]}`);
      if (!this.all.some((faith) => faith?.name === name)) break;
    }
    return name;
  }

  tick(s: Sim): void {
    for (const handle of this.sent.keys()) if (s.animals.pool.resolve(handle) < 0) this.sent.delete(handle);
    const look = Math.floor(s.tick / this.every);
    const old = this.all.length;
    if (old > 1) {
      this.count(s);
      for (const c of s.cities.list) this.mingle(s, c);
      for (const k of s.kingdoms.list) this.kneel(s, k);
      for (let id = 1; id < old; id++) {
        const faith = this.all[id];
        if (!faith || faith.lost >= 0) continue;
        if (faith.people === 0) this.fade(s, faith);
        else {
          this.rethink(s, faith);
          this.strain(s, faith);
        }
      }
    }
    if (this.living() < FAITH.grown) for (const c of [...s.cities.list]) if (c.id % LOOKS === look % LOOKS) this.listen(s, c);
  }

  /** Who believes what, city by city. */
  private count(s: Sim): void {
    for (const faith of this.all) if (faith) faith.people = faith.cities = 0;
    for (const c of s.cities.list) {
      c.creeds.clear();
      for (const i of c.members) {
        const { faith } = s.folk.of(s, i);
        if (faith !== 0) c.creeds.set(faith, (c.creeds.get(faith) ?? 0) + 1);
      }
      let [first, most] = [c.faith, c.creeds.get(c.faith) ?? 0];
      if (most < c.members.length * FAITH.prevail * 0.6) first = most = 0;
      for (const [id, n] of c.creeds) {
        const faith = this.get(id);
        if (!faith) continue;
        faith.people += n;
        if (id !== first && n >= c.members.length * FAITH.prevail && n >= most + FAITH.margin) [first, most] = [id, n];
      }
      if (first !== c.faith) this.turn(s, c, first);
      const faith = this.get(first);
      if (faith) faith.cities++;
    }
  }

  /** A city takes up another faith, or gives up the one it had. */
  private turn(s: Sim, c: City, to: number): void {
    const [from, faith] = [this.get(c.faith), this.get(to)];
    c.faith = to;
    c.strain = 0;
    s.cultures.refresh(s, c);
    this.version++;
    if (faith) s.effects.sound('hymn', c.x, c.y, 0.7);
    if (faith) s.events.emit('city.faith', 1, { city: c.id, name: c.name, faith: to, to: faith.name, from: from?.name ?? '', fromId: from?.id ?? 0, n: c.creeds.get(to) ?? 0, all: c.members.length }, c.x, c.y);
  }

  /** People come to believe what everybody around them believes. */
  private mingle(s: Sim, c: City): void {
    const faith = this.get(c.faith);
    if (!faith || c.members.length === 0) return;
    const share = (c.creeds.get(faith.id) ?? 0) / c.members.length;
    const chance = FAITH.mingle * PART_OF_YEAR * share;
    // Where the state has a faith of its own, its officials see to it that people come to that one.
    const altar = this.of(s, c.realm);
    const push = altar ? (knob(c, 'spread') - 1) * FAITH.mingle * PART_OF_YEAR * 0.5 : 0;
    let changed = false;
    for (const i of c.members) {
      const p = s.folk.of(s, i);
      if (altar && push > 0 && p.faith !== altar.id && s.rng.float() < push && !this.isProphet(p)) {
        this.convert(s, p, altar, 'neighbors');
        changed = true;
        continue;
      }
      if (p.faith === faith.id || s.rng.float() >= chance * (p.faith === 0 ? 1.5 : 0.7) || this.isProphet(p)) continue;
      this.convert(s, p, faith, 'neighbors');
      changed = true;
    }
    if (changed) this.version++;
  }

  /** Has a ruler taken up another faith? The court follows. */
  private kneel(s: Sim, k: Kingdom): void {
    const now = this.of(s, k.id);
    const before = this.crowns.get(k.id);
    this.crowns.set(k.id, now?.id ?? 0);
    if (!k.proclaimed || !now || before === undefined || before === now.id) return;
    const i = rulerOf(s, k);
    if (i < 0) return;
    const p = s.folk.of(s, i);
    for (const id of s.houses.get(p.house)?.members ?? []) {
      const kin = s.folk.get(id);
      const slot = slotOf(s, kin);
      if (kin && slot >= 0 && kin !== p && s.cities.get(s.animals.pool.city[slot])?.realm === k.id && s.rng.float() < FAITH.court) this.convert(s, kin, now, 'court', p.id);
    }
    const seat = s.cities.get(k.capital);
    if (seat) s.effects.sound('hymn', seat.x, seat.y, 1, 0.84);
    s.events.emit('crown.faith', 2, { realm: k.name, kingdom: k.id, person: p.id, name: p.name, race: p.race, female: p.female ? 1 : 0, faith: now.id, to: now.name, from: this.get(before)?.name ?? '', fromId: before, how: p.belief?.how ?? '', by: p.belief?.by ?? 0, since: p.belief?.since ?? s.tick, because: p.belief?.because ?? '' }, seat?.x, seat?.y);
  }

  /** The believers of every city grow away from the holy one, or closer to it, until some of them go their own way. */
  private strain(s: Sim, faith: Faith): void {
    let ripe: City | null = null;
    for (const c of s.cities.list) {
      if (c.faith !== faith.id || c.id === faith.city) continue;
      c.strain = Math.max(0, Math.min(100, c.strain + sumOf(weighSchism(s, faith, c)) * PART_OF_YEAR));
      if (c.strain >= 100 && c.members.length >= SCHISM.least && (!ripe || c.members.length > ripe.members.length)) ripe = c;
    }
    const [age, rest] = [s.tick - faith.born, s.tick - faith.broke];
    if (ripe && age >= SCHISM.age * TICKS_PER_YEAR && rest >= SCHISM.rest * TICKS_PER_YEAR && this.living() < FAITH.most) this.part(s, faith, ripe);
  }

  private part(s: Sim, from: Faith, leader: City): void {
    const i = chosenIn(s, leader, [FAITH.prophet.ages[0], 0.8], from.id);
    if (i < 0) return;
    const reasons = weighSchism(s, from, leader).sort((a, b) => b.points - a.points);
    const faith = this.arise(s, i, reasons[0].key, from, because(reasons));
    from.broke = s.tick;
    for (const c of s.cities.list) {
      if (c.faith !== from.id || c.id === from.city || (c !== leader && (c.strain < SCHISM.along * 100 || Math.hypot(c.x - leader.x, c.y - leader.y) > Math.hypot(c.x - from.x, c.y - from.y)))) continue;
      this.sway(s, c, from.id, faith, SCHISM.follow, 'schism', faith.prophet);
      c.strain = 0;
    }
    this.count(s);
  }

  /** A town takes up a faith of its own accord. */
  win(s: Sim, c: City, faith: Faith, share: number): void {
    this.sway(s, c, -1, faith, share, 'first', faith.prophet);
    this.count(s);
  }

  /** Before it breaks, a faith may think its teachings over: at its holy place, and rather where books are read. */
  private rethink(s: Sim, faith: Faith): void {
    const holy = s.cities.get(faith.city);
    if (!holy || s.tick - Math.max(faith.born, faith.reformed) < REFORM.rest * TICKS_PER_YEAR) return;
    if (!s.cities.list.some((c) => c.faith === faith.id && c.strain >= REFORM.strain)) return;
    const books = holy.buildings.some((b) => (b.type === BUILDING.monastery || b.type === BUILDING.library) && b.stand === STAND.whole);
    if (s.rng.float() >= REFORM.chance * (books ? REFORM.books : 1)) return;
    const i = chosenIn(s, holy, [FAITH.prophet.ages[0], 0.9], faith.id);
    const before = faith.kind;
    const turned = i < 0 ? null : reform(s, faith, s.folk.of(s, i));
    if (!turned) return;
    const by = s.folk.of(s, i);
    faith.reformed = s.tick;
    for (const c of s.cities.list) {
      if (c.faith !== faith.id) continue;
      c.strain *= REFORM.eases;
      s.cultures.refresh(s, c);
    }
    this.version++;
    s.effects.sound('prophecy', holy.x, holy.y, 0.7);
    s.events.emit('faith.reformed', 2, { faith: faith.id, name: faith.name, person: by.id, prophet: by.name, place: holy.name, placeId: holy.id, was: tenetKey(turned[0]), now: tenetKey(turned[1]), kind: faith.kind === before ? '' : kindOf(faith) }, holy.x, holy.y);
  }

  /** A share of the people of a city believes something else at once. `from` = only those who believe this; -1 = whatever they believe. */
  private sway(s: Sim, c: City, from: number, to: Faith, share: number, how: Turn, by: number): void {
    for (const j of c.members) {
      const p = s.folk.of(s, j);
      if ((from >= 0 && p.faith !== from) || p.faith === to.id || this.isProphet(p) || s.rng.float() >= share) continue;
      this.convert(s, p, to, how, by);
    }
  }

  /** The price of a lost holy war: the crown kneels, and so do many of its people. */
  impose(s: Sim, k: Kingdom, faith: Faith): void {
    const i = rulerOf(s, k);
    if (i >= 0) this.convert(s, s.folk.of(s, i), faith, 'sword');
    for (const c of k.cities) this.sway(s, c, -1, faith, FAITH.forced, 'sword', 0);
    this.kneel(s, k);
    this.count(s);
    this.version++;
  }

  /** Once a year in every city: does somebody hear a voice? More faiths leave less to say. */
  private listen(s: Sim, c: City): void {
    const { prophet } = FAITH;
    if (c.faith !== 0 || c.members.length < prophet.people) return;
    const why = this.callOf(s, c);
    const living = this.living();
    const creed = Math.max(0.3, 1 + ((s.cultures.get(c.culture)?.values[3] ?? 50) - 50) / 50);
    const chance = (prophet.chance * creed * (why === 'sign' ? prophet.sign : why === 'voice' ? 1 : prophet.need)) / (1 + living) ** 1.5;
    if (s.rng.float() >= chance) return;
    const i = chosenIn(s, c, prophet.ages, 0);
    if (i >= 0) this.arise(s, i, why, null);
  }

  /** What makes the people of a city look up to the sky. */
  private callOf(s: Sim, c: City): CallKey {
    const over = s.auras.list.length === 0 ? 0 : s.auras.at(s.world, c.x, c.y);
    if (over & ((1 << AURA_KIND.bless) | (1 << AURA_KIND.curse))) return 'sign';
    if (c.sick >= SICKNESS.known) return 'plague';
    if (c.famine && c.members.length >= FAMINE.people) return 'famine';
    return s.diplomacy.wars(c.realm) > 0 ? 'war' : 'voice';
  }

  /** Nobody is left who knows the words. */
  private fade(s: Sim, faith: Faith): void {
    for (const p of s.folk.all) if (p && p.died < 0 && p.faith === faith.id) return;
    faith.lost = s.tick;
    this.prophets.delete(faith.prophet);
    this.version++;
    s.effects.sound('fading', faith.x, faith.y);
    s.events.emit('faith.lost', 2, { faith: faith.id, name: faith.name }, faith.x, faith.y);
  }
}
