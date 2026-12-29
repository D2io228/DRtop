import { ENVOY, ERRANDS, GOOD, PACTS, RELATION, RELATIONS, TICKS_PER_SEASON, WAR, yearsToTicks, type ErrandKey } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { SoundId } from '../engine/Effects';
import type { Sim } from '../engine/Sim';
import { foodOf } from '../civ/City';
import { atOdds } from '../civ/Grudges';
import type { Kingdom } from '../civ/Kingdoms';
import { meet } from '../civ/Knowledge';
import { because } from './Because';
import { fadeDeeds, recall, remember } from './Memory';
import { mightOf } from './Might';
import { opinionOf, opinions, sumOf } from './Opinions';
import { rulerOf, swayOf } from './Rulers';
import { unite } from './Secession';
import { joinHouses, matchFor, passOn, sell, wantedTown, weighSale } from './Crowns';
import { agrees, weigh, type PactKey } from './Terms';

/** What binds two kingdoms. Whoever has none lives in peace. */
export interface Bond {
  readonly a: number;
  readonly b: number;
  readonly kind: number;
  readonly since: number;
  /** Tick at which it ends by itself; 0 = never. */
  readonly until: number;
  /** Of a vassal: number of the kingdom that protects the other one. Of a truce: of the one tribute is paid to, or 0. */
  readonly lord: number;
  /** Tick at which the next tribute is due. */
  due: number;
}

interface Move {
  readonly kind: ErrandKey;
  readonly to: Kingdom;
  readonly worth: number;
}

const PACT_KEYS: readonly PactKey[] = ['union', 'alliance', 'vassal', 'defense', 'guarantee', 'trade', 'pact'];
/** Pacts somebody asks for, and is not asked about again for a while. */
const ASKED: ReadonlySet<ErrandKey> = new Set<ErrandKey>([...PACT_KEYS, 'buy', 'match', 'embargo']);
const keyOf = (a: number, b: number): number => (a < b ? a * 65536 + b : b * 65536 + a);
/** Every kingdom has its own day in the season. */
const EVERY = 10;
const TURN = TICKS_PER_SEASON / EVERY;
const PATIENCE = yearsToTicks(PACTS.patience);
const HOLDS = yearsToTicks(PACTS.holds);
const TRIBUTE = yearsToTicks(WAR.tribute + 0.5);
const FRIENDLY: ReadonlySet<number> = new Set([RELATION.trade, RELATION.alliance, RELATION.vassal, RELATION.truce, RELATION.pact, RELATION.defense, RELATION.guarantee, RELATION.crowns]);
/** Bonds in which one side stands above the other. */
const UNEQUAL: ReadonlySet<number> = new Set([RELATION.vassal, RELATION.guarantee, RELATION.crowns]);
/** What a bond may grow into. */
const LADDER: Partial<Record<PactKey, ReadonlySet<number>>> = {
  pact: new Set([RELATION.peace]),
  trade: new Set([RELATION.peace, RELATION.pact]),
  defense: new Set([RELATION.peace, RELATION.pact, RELATION.trade]),
  guarantee: new Set([RELATION.peace, RELATION.pact, RELATION.trade]),
  alliance: new Set([RELATION.peace, RELATION.pact, RELATION.trade, RELATION.defense, RELATION.guarantee]),
  vassal: new Set([RELATION.peace, RELATION.pact, RELATION.trade, RELATION.guarantee]),
};

/** How kingdoms stand to each other, and what their rulers do about it. One move per kingdom and season. */
export class Diplomacy implements System {
  readonly id = 'diplomacy';
  readonly every = EVERY;
  readonly bonds = new Map<number, Bond>();
  /** Goes up whenever a bond is tied or cut. */
  version = 0;

  init(): void {
    this.bonds.clear();
    this.version++;
  }

  tick(s: Sim): void {
    for (const [key, bond] of this.bonds) {
      if (!s.kingdoms.get(bond.a) || !s.kingdoms.get(bond.b) || (bond.until > 0 && s.tick >= bond.until)) {
        this.bonds.delete(key);
        this.version++;
      }
    }
    if (Math.floor(s.tick / this.every) % TURN === 0) passOn(s);
    // A war for a throne can end in here, and with it a kingdom.
    for (const k of s.kingdoms.list.slice()) {
      if ((Math.floor(s.tick / this.every) + k.id * 4) % TURN !== 0) continue;
      fadeDeeds(k);
      this.hearsay(s, k);
      this.consider(s, k);
    }
  }

  bond(a: number, b: number): Bond | null {
    return this.bonds.get(keyOf(a, b)) ?? null;
  }

  /** Number of the relation between two kingdoms. */
  relation(a: number, b: number): number {
    return this.bonds.get(keyOf(a, b))?.kind ?? RELATION.peace;
  }

  /** Bound by anything that forbids to harm each other. */
  friends(a: number, b: number): boolean {
    return a === b || FRIENDLY.has(this.relation(a, b));
  }

  /** Bonds of one kind a kingdom has; for vassals only those it protects. */
  count(id: number, kind: number): number {
    let n = 0;
    for (const bond of this.bonds.values()) if (bond.kind === kind && (UNEQUAL.has(kind) ? bond.lord === id : bond.a === id || bond.b === id)) n++;
    return n;
  }

  /** How many kingdoms this one is at war with. */
  wars(id: number): number {
    return this.count(id, RELATION.war);
  }

  /** The kingdom another one is sworn to, or shares its ruler with; or null. */
  lordOf(s: Sim, id: number): Kingdom | null {
    for (const { a, b, kind, lord } of this.bonds.values()) if ((kind === RELATION.vassal || kind === RELATION.crowns) && lord !== id && (a === id || b === id)) return s.kingdoms.get(lord);
    return null;
  }

  /** Is somebody at war with both of them? */
  shareFoe(a: number, b: number): boolean {
    for (const bond of this.bonds.values()) {
      if (bond.kind !== RELATION.war || (bond.a !== a && bond.b !== a)) continue;
      const foe = bond.a === a ? bond.b : bond.a;
      if (foe !== b && this.relation(foe, b) === RELATION.war) return true;
    }
    return false;
  }

  /** Two kingdoms are bound from now on. */
  bind(s: Sim, a: Kingdom, b: Kingdom, kind: number, more: { years?: number; lord?: number } = {}): void {
    const until = more.years === undefined ? 0 : s.tick + yearsToTicks(more.years);
    this.bonds.set(keyOf(a.id, b.id), { a: a.id, b: b.id, kind, since: s.tick, until, lord: more.lord ?? 0, due: s.tick + yearsToTicks(ENVOY.tribute.years) });
    this.version++;
  }

  /** Whatever bound them is over. */
  loosen(a: number, b: number): void {
    if (this.bonds.delete(keyOf(a, b))) this.version++;
  }

  /** Hunters see smoke behind the hills: kingdoms that live close to each other do not stay strangers. */
  private hearsay(s: Sim, k: Kingdom): void {
    for (const o of s.kingdoms.list) {
      if (o === k || !o.proclaimed || !k.proclaimed || k.met.has(o.id)) continue;
      for (const c of k.cities) {
        if (o.cities.some((d) => Math.hypot(c.x - d.x, c.y - d.y) < PACTS.hearsay && s.routes.between(s, c, d) < PACTS.hearsay)) meet(k, o);
      }
    }
  }

  /** The one thing a ruler does this season, if there is somebody to carry the word. */
  private consider(s: Sim, k: Kingdom): void {
    s.wars.consider(s, k);
    if (rulerOf(s, k) < 0 || s.envoys.busy(k.id)) return;
    let best: Move | null = null;
    for (const id of k.met) {
      const o = s.kingdoms.get(id);
      if (!o?.proclaimed || s.tidings.unaware(k.id, 'revolt', { about: id }) || s.envoys.way(s, k, o) === Infinity) continue;
      const move = this.moveFor(s, k, o);
      if (move && (!best || move.worth > best.worth)) best = move;
    }
    if (best) this.act(s, k, best);
  }

  private moveFor(s: Sim, k: Kingdom, o: Kingdom): Move | null {
    const bond = this.bond(k.id, o.id);
    const kind = bond?.kind ?? RELATION.peace;
    // After a lost war tribute is due for as long as it was agreed.
    if (kind === RELATION.truce && bond && bond.lord === o.id && s.tick >= bond.due && s.tick - bond.since < TRIBUTE) return { kind: 'tribute', to: o, worth: 200 };
    if (kind === RELATION.war || kind === RELATION.truce || kind === RELATION.crowns || kind === RELATION.embargo) return null;
    const opinion = opinionOf(s, k, o);
    const held = bond !== null && s.tick - bond.since >= HOLDS;
    if (bond && kind === RELATION.vassal) {
      if (bond.lord === k.id) return this.offer(s, k, o, 'union', kind);
      if (s.tick >= bond.due) return { kind: 'tribute', to: o, worth: 200 };
      return held && opinion < PACTS.vassal.end ? { kind: 'end', to: o, worth: 60 - opinion } : null;
    }
    if (kind === RELATION.alliance && held && opinion < PACTS.alliance.end) return { kind: 'end', to: o, worth: 60 - opinion };
    if (kind === RELATION.trade && held && opinion < PACTS.trade.end) return { kind: 'end', to: o, worth: 60 - opinion };
    if (kind === RELATION.defense && held && opinion < PACTS.defense.end) return { kind: 'end', to: o, worth: 60 - opinion };
    if (kind === RELATION.guarantee && held && bond?.lord === k.id && opinion < PACTS.guarantee.end) return { kind: 'end', to: o, worth: 60 - opinion };
    let best: Move | null = null;
    for (const pact of PACT_KEYS) {
      const move = this.offer(s, k, o, pact, kind);
      if (move && (!best || move.worth > best.worth)) best = move;
    }
    return best ?? this.favor(s, k, o, opinion) ?? this.gesture(s, k, o, opinion);
  }

  /** A pact a ruler would like to have, if it is not too early to ask. */
  private offer(s: Sim, k: Kingdom, o: Kingdom, pact: PactKey, kind: number): Move | null {
    if (!this.open(s, k, o, pact, kind) || this.asked(s, k, o, pact)) return null;
    const worth = agrees(s, pact, k, o, true);
    return worth >= 0 ? { kind: pact, to: o, worth: worth + PACTS[pact].weight } : null;
  }

  /** What is done with gold, with children, or by closing a border. */
  private favor(s: Sim, k: Kingdom, o: Kingdom, opinion: number): Move | null {
    const kind = this.relation(k.id, o.id);
    const { embargo, match } = PACTS;
    const ire = 0.4 + swayOf(k, 'pride') + Math.max(0, swayOf(k, 'war'));
    if (opinion < embargo.below && (kind === RELATION.peace || kind === RELATION.pact) && !this.asked(s, k, o, 'embargo') && s.rng.float() < ire * embargo.chance) return { kind: 'embargo', to: o, worth: 5 };
    if (!this.asked(s, k, o, 'buy') && wantedTown(s, k, o)) return { kind: 'buy', to: o, worth: 12 };
    if (opinion >= match.least && kind !== RELATION.embargo && !this.asked(s, k, o, 'match') && s.rng.float() < match.chance && matchFor(s, k, o)) return { kind: 'match', to: o, worth: 8 };
    return null;
  }

  /** Is there room for such a pact between them? */
  private open(s: Sim, k: Kingdom, o: Kingdom, pact: PactKey, kind: number): boolean {
    if (pact === 'union') {
      const bond = this.bond(k.id, o.id);
      return bond !== null && (kind === RELATION.alliance || bond.lord === k.id) && this.wars(k.id) + this.wars(o.id) === 0;
    }
    if (!LADDER[pact]?.has(kind) || (pact === 'trade' && atOdds(s, k.id, o.id))) return false;
    if (pact === 'guarantee') return this.lordOf(s, o.id) === null && this.count(o.id, RELATION.guarantee) === 0;
    return pact !== 'vassal' || (this.lordOf(s, k.id) === null && this.lordOf(s, o.id) === null && this.count(k.id, RELATION.vassal) === 0);
  }

  /** Neither friend nor enemy: a kind word or a rude one. */
  private gesture(s: Sim, k: Kingdom, o: Kingdom, opinion: number): Move | null {
    const { insult, gift } = PACTS;
    const temper = swayOf(k, 'pride') + Math.max(0, swayOf(k, 'war'));
    if (opinion < insult.below && temper > 0 && recall(o, k.id, 'insult') > -12) {
      return s.rng.float() < temper * insult.chance ? { kind: 'insult', to: o, worth: 0 } : null;
    }
    // Good will is worth something with those who are strong, and to those who like to give.
    const theirs = opinionOf(s, o, k);
    if (theirs >= gift.below || opinion < insult.below || recall(o, k.id, 'gift') > 10) return null;
    const need = Math.min(1.5, mightOf(o) / mightOf(k)) - 0.8 + swayOf(k, 'trade') + swayOf(k, 'charm') * 0.03;
    if (need <= 0 || s.rng.float() > need * gift.chance || this.spare(s, k) === null) return null;
    return { kind: 'gift', to: o, worth: 1 };
  }

  private asked(s: Sim, k: Kingdom, o: Kingdom, pact: ErrandKey): boolean {
    return s.tick < (k.asked.get(o.id * ERRANDS.length + ERRANDS.indexOf(pact)) ?? 0);
  }

  /** What a kingdom can send away without hurting itself: gold before food; null = nothing. */
  spare(s: Sim, k: Kingdom, share: number = PACTS.gift.share, most: number = PACTS.gift.most): { good: number; amount: number } | null {
    const seat = s.cities.get(k.capital);
    if (!seat) return null;
    const { least } = PACTS.gift;
    const gold = Math.min(most, seat.stock[GOOD.gold] * share * 2);
    if (gold >= least / 2) return { good: GOOD.gold, amount: gold };
    if (seat.famine || foodOf(seat) < 30) return null;
    let good = 0;
    for (let g = 1; g < GOOD.wood; g++) if (seat.stock[g] > seat.stock[good]) good = g;
    const amount = Math.min(most, seat.stock[good] * share);
    return amount >= least ? { good, amount } : null;
  }

  private act(s: Sim, k: Kingdom, { kind, to }: Move): void {
    if (ASKED.has(kind)) k.asked.set(to.id * ERRANDS.length + ERRANDS.indexOf(kind), s.tick + PATIENCE);
    if (kind === 'tribute') {
      const bond = this.bond(k.id, to.id);
      if (bond) bond.due = s.tick + yearsToTicks(ENVOY.tribute.years);
    }
    const goods = kind === 'gift' ? this.spare(s, k) : kind === 'tribute' ? this.spare(s, k, ENVOY.tribute.share, ENVOY.tribute.most) : null;
    // Empty stores excuse a vassal for a year.
    if ((kind === 'gift' || kind === 'tribute') && !goods) return;
    s.envoys.send(s, k, to, kind, goods);
  }

  /** An envoy stands before the throne. Returns whether the answer is yes. */
  hear(s: Sim, from: Kingdom, to: Kingdom, kind: ErrandKey, amount: number): boolean {
    const seat = s.cities.get(to.capital);
    const say = (type: 'pact.signed' | 'pact.refused' | 'pact.ended' | 'court.gesture', importance: 1 | 2, sound: SoundId, more: Record<string, string | number> = {}): void => {
      s.events.emit(type, importance, { kind, from: from.name, fromId: from.id, to: to.name, toId: to.id, ...more }, seat?.x, seat?.y);
      if (seat) s.effects.sound(sound, seat.x, seat.y, importance === 1 ? 0.7 : 1);
    };
    switch (kind) {
      case 'trade':
      case 'alliance':
      case 'vassal':
      case 'pact':
      case 'defense':
      case 'guarantee':
        // Two envoys with the same idea met on the way.
        if (this.relation(from.id, to.id) === RELATION[kind]) return true;
        if (!this.open(s, from, to, kind, this.relation(from.id, to.id))) return false;
        const reasons = weigh(s, kind, to, from, false);
        if (sumOf(reasons) < 0) {
          remember(from, to, 'refused');
          say('pact.refused', 1, 'spurn');
          return false;
        }
        this.bind(s, from, to, RELATION[kind], kind === 'vassal' ? { lord: to.id } : kind === 'guarantee' ? { lord: from.id } : kind === 'pact' ? { years: PACTS.pact.years } : {});
        say('pact.signed', 2, 'accord', { because: because(reasons) });
        return true;
      case 'union':
        if (!this.open(s, from, to, kind, this.relation(from.id, to.id))) return false;
        const terms = weigh(s, kind, to, from, false);
        if (sumOf(terms) < 0) {
          say('pact.refused', 1, 'spurn');
          return false;
        }
        if (seat) s.effects.sound('accord', seat.x, seat.y);
        unite(s, to, from, true, because(terms));
        return true;
      case 'gift':
      case 'tribute':
        remember(to, from, 'gift', kind === 'gift' ? 0.4 + (amount / PACTS.gift.most) * 0.6 : 0.3);
        say('court.gesture', 1, 'coin');
        return true;
      case 'insult':
        remember(to, from, 'insult');
        say('court.gesture', 1, 'spurn');
        return true;
      case 'peace':
        return s.wars.answer(s, from, to);
      case 'embargo': {
        const before = this.relation(from.id, to.id);
        if (before !== RELATION.peace && before !== RELATION.pact) return false;
        this.bind(s, from, to, RELATION.embargo, { years: PACTS.embargo.years });
        remember(to, from, 'insult', 0.6);
        say('pact.signed', 2, 'spurn', { because: '' });
        return true;
      }
      case 'buy': {
        const town = wantedTown(s, from, to);
        if (!town || sumOf(weighSale(s, to, town, from)) < 0 || !sell(s, to, town, from)) {
          say('pact.refused', 1, 'spurn');
          return false;
        }
        remember(to, from, 'dealt');
        remember(from, to, 'dealt');
        return true;
      }
      case 'match':
        if (opinionOf(s, to, from) < PACTS.match.least || !joinHouses(s, from, to)) {
          say('pact.refused', 1, 'spurn');
          return false;
        }
        remember(to, from, 'dealt');
        remember(from, to, 'dealt');
        return true;
      case 'news':
      case 'spy':
      case 'aid':
        return true;
      case 'end': {
        const before = this.relation(from.id, to.id);
        if (before === RELATION.peace || before === RELATION.war) return true;
        const reasons = because(opinions(s, from, to));
        this.loosen(from.id, to.id);
        remember(to, from, 'broken', before === RELATION.trade ? 0.4 : 1);
        say('pact.ended', 2, 'spurn', { relation: RELATIONS[before], because: reasons });
        return true;
      }
    }
  }
}
