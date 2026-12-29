import { COALITION, RELATION, TICKS_PER_YEAR, WAR } from '../engine/config';
import type { EventData } from '../engine/EventBus';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { forgive } from '../civ/Grudges';
import { remember } from './Memory';
import { scoreOf } from './Peace';
import { unite } from './Secession';
import type { Side, War } from './Wars';
import { honorBody } from '../folk/Deeds';
import { rulerOf } from './Rulers';

/** One thing the loser has to do. */
export type Term =
  | { readonly kind: 'city'; readonly city: number; readonly name: string; readonly to: number; readonly price: number }
  | { readonly kind: 'tribute' | 'vassal' | 'throne' | 'creed'; readonly price: number };

/** What peace would look like today. */
export interface Treaty {
  /** The side that dictates it; null = both go home as they came. */
  readonly winner: Side | null;
  readonly terms: readonly Term[];
  /** All who had feared the loser sat at the table, and towns went back to whom they were taken from. */
  readonly congress?: true;
}

/** Swords are put away, and everybody goes home as they came. */
export const TRUCE: Treaty = { winner: null, terms: [] };

export const priceOf = ({ terms }: Treaty): number => terms.reduce((sum, { price }) => sum + price, 0);

/** Does a treaty give the attacker what the war is about? */
export const grants = ({ goal, prize }: War, { terms }: Treaty): boolean => terms.some((term) => (goal === 'land' ? term.kind === 'city' && term.city === prize : term.kind === goal));

/** Points of score a city costs. Whoever holds it already pays less for it. */
function priceOfCity(s: Sim, c: City, wanted: boolean): number {
  const { treaty } = WAR;
  const share = c.members.length / Math.max(1, s.kingdoms.get(c.realm)?.people ?? 1);
  return (treaty.city + treaty.people * share) * (c.held !== 0 ? treaty.held : 1) * (wanted ? treaty.wanted : 1);
}

/** The terms the score of a war is good for: first what it was about, then what is held, then tribute. */
export function treatyOf(s: Sim, war: War): Treaty {
  const score = scoreOf(s, war);
  const { treaty } = WAR;
  if (Math.abs(score) < treaty.least) return { winner: null, terms: [] };
  const winner: Side = score > 0 ? 0 : 1;
  const [first, loser] = [s.wars.leader(s, war, winner), s.wars.leader(s, war, winner === 0 ? 1 : 0)];
  const terms: Term[] = [];
  let left = Math.abs(score);
  if (!first || !loser) return { winner: null, terms };
  const buy = (term: Term): void => {
    if (term.price > left) return;
    left -= term.price;
    terms.push(term);
  };
  // Two crowns, one kingdom: whoever wins takes all of it.
  if (war.goal === 'throne') {
    buy({ kind: 'throne', price: treaty.throne });
    if (terms.length > 0) return { winner, terms };
  }
  const side = (id: number): Side | undefined => s.wars.party(war, id)?.side;
  const lands = s.cities.list.filter((c) => side(c.realm) === (winner === 0 ? 1 : 0));
  const prize = lands.find((c) => winner === 0 && c.id === war.prize);
  const take = (c: City): void => buy({ kind: 'city', city: c.id, name: c.name, to: side(c.held) === winner ? c.held : first.id, price: priceOfCity(s, c, c === prize) });
  if (prize) take(prize);
  // A crown that all the others feared gives back what it took by force.
  let congress = false;
  if (s.coalitions.of(loser.id)) {
    for (const c of lands) {
      const owner = s.kingdoms.get(c.before);
      if (c === prize || c.taken === 0 || s.tick - c.taken > COALITION.years * TICKS_PER_YEAR || !owner || side(owner.id) === side(loser.id)) continue;
      const had = terms.length;
      buy({ kind: 'city', city: c.id, name: c.name, to: owner.id, price: priceOfCity(s, c, false) * COALITION.back });
      if (terms.length > had) congress = true;
    }
  }
  if (winner === 0 && war.goal === 'vassal' && !s.diplomacy.lordOf(s, loser.id)) buy({ kind: 'vassal', price: treaty.vassal });
  if (winner === 0 && war.goal === 'creed') buy({ kind: 'creed', price: treaty.creed });
  const held = lands.filter((c) => c !== prize && side(c.held) === winner && !terms.some((term) => term.kind === 'city' && term.city === c.id)).sort((a, b) => priceOfCity(s, a, false) - priceOfCity(s, b, false));
  for (const c of held) take(c);
  // Whoever has lost everything has nothing left to send, and whoever is sworn in pays anyway.
  const remains = loser.cities.some((c) => !terms.some((term) => term.kind === 'city' && term.city === c.id));
  if (remains && !terms.some(({ kind }) => kind === 'vassal')) buy({ kind: 'tribute', price: treaty.tribute });
  return congress ? { winner, terms, congress } : { winner, terms };
}

/** Peace is sworn, and everything that was agreed on happens. */
export function settle(s: Sim, war: War, treaty = treatyOf(s, war), why: EventData = {}): void {
  const { diplomacy } = s;
  const [first, second] = [s.wars.leader(s, war, 0), s.wars.leader(s, war, 1)];
  if (!first || !second) return;
  const [winner, loser] = treaty.winner === 1 ? [second, first] : [first, second];
  const has = (kind: Term['kind']): boolean => treaty.terms.some((term) => term.kind === kind);
  for (const a of war.parties) {
    for (const b of war.parties) {
      const [one, other] = [s.kingdoms.get(a.kingdom), s.kingdoms.get(b.kingdom)];
      if (a.side !== 0 || b.side !== 1 || !one || !other) continue;
      const pays = (one === loser && other === winner) || (one === winner && other === loser);
      if (pays && has('vassal')) diplomacy.bind(s, winner, loser, RELATION.vassal, { lord: winner.id });
      else diplomacy.bind(s, one, other, RELATION.truce, { years: WAR.truce, lord: pays && has('tribute') ? winner.id : 0 });
      remember(one, other, 'war', 0.5);
      remember(other, one, 'war', 0.5);
      // Old wrongs have been paid for in blood.
      forgive(one, other.id);
      forgive(other, one.id);
    }
  }
  const names: string[] = [];
  for (const term of treaty.terms) {
    const [c, to] = term.kind === 'city' ? [s.cities.get(term.city), s.kingdoms.get(term.to)] : [null, null];
    if (!c || !to) continue;
    names.push(c.name);
    s.kingdoms.cede(s, c, to);
  }
  for (const c of s.cities.list) if (c.held !== 0 && s.wars.party(war, c.held)) s.wars.hold(s, c, 0);
  const altar = has('creed') ? s.faiths.of(s, winner.id) : null;
  if (altar) s.faiths.impose(s, loser, altar);
  if (has('throne')) unite(s, loser, winner, false);
  const seat = s.cities.get(winner.capital);
  const victor = treaty.winner === null ? -1 : rulerOf(s, winner);
  if (victor >= 0) honorBody(s, victor, 'war', loser.name);
  const swords = treaty.winner === null ? { winner: '', winnerId: 0, loser: '', loserId: 0 } : { winner: winner.name, winnerId: winner.id, loser: loser.name, loserId: loser.id };
  s.effects.sound('accord', seat?.x ?? 0, seat?.y ?? 0);
  s.events.emit('war.ended', 3, { war: war.id, from: first.name, fromId: first.id, to: second.name, toId: second.id, ...swords, cities: names.join(', '), congress: treaty.congress && names.length > 0 ? 1 : 0, tribute: has('tribute') ? 1 : 0, vassal: has('vassal') ? 1 : 0, throne: has('throne') ? 1 : 0, creed: altar?.name ?? '', creedId: altar?.id ?? 0, ...why }, seat?.x, seat?.y);
}
