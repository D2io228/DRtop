import { leanOf } from '../culture/Culture';
import { lawIn } from '../politics/State';
import { customIn, manner } from '../culture/Customs';
import { AMENITY_OF, BUILDING, GOOD, HABIT, INN, KEEP, LEARNING, POST, TICKS_PER_YEAR, TOWN } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { demandOf, knows } from '../civ/Supply';
import { wildNear } from '../transport/Herd';
import { STAND } from '../world/Building';

const clamp = (n: number): number => Math.max(0, Math.min(1, n));
/** What a town puts up for everybody, in the order in which people miss it. */
const PUBLIC = ['well', 'tavern', 'granary', 'shop'] as const;
/** And what comes by turns with houses of rule, of books and of prayer. */
const COMFORT = ['warehouse', 'bath', 'hospital', 'sewer', 'theatre', 'aqueduct'] as const;

const DISHES: Readonly<Record<string, readonly number[]>> = { bread: [GOOD.bread, GOOD.grain], fish: [GOOD.fish], meat: [GOOD.meat], garden: [GOOD.berries] };

/** Is there enough of what the people of a town love to eat? */
export function fondFood(s: Sim, c: City): boolean {
  let n = 0;
  for (const g of DISHES[customIn(s.cultures.get(c.culture), 'dish')]) n += c.stock[g];
  return n >= c.members.length * HABIT.plenty;
}

/** Counts what public buildings do for the people of a town. */
export function tend(s: Sim, c: City): void {
  const people = Math.max(1, c.members.length);
  let [clean, care, joy, pride] = [0, 0, 0, 0];
  for (const b of c.buildings) {
    const { [b.type]: does } = AMENITY_OF;
    if (!does || b.stand !== STAND.whole) continue;
    const share = Math.min(1, does.serves / people);
    clean += (does.clean ?? 0) * share;
    care += (does.care ?? 0) * share;
    joy += (does.joy ?? 0) * share;
    pride += (does.pride ?? 0) * share;
  }
  // What people love to eat, and the last feast, stay with them for a while.
  joy += (fondFood(s, c) ? HABIT.dish : 0) + (s.tick - c.feasted < TICKS_PER_YEAR ? TOWN.feast : 0);
  c.clean = clamp(1 - (people / 100) * TOWN.dirt * (2 - manner(s, c, 'clean')) + clean);
  c.care = clamp(care);
  c.joy = clamp(joy * manner(s, c, 'cheer'));
  c.pride = clamp(pride * manner(s, c, 'pride'));
}

/** Does somebody have to ride through here to a crown that is far away? */
function relays(s: Sim, c: City): boolean {
  const k = s.kingdoms.get(c.realm);
  const seat = k && s.cities.get(k.capital);
  if (!k || !seat || k.cities.length < 2) return false;
  return k.cities.some((o) => Math.hypot(o.x - seat.x, o.y - seat.y) > POST.far && (c === seat || c === o || s.routes.between(s, o, c) + s.routes.between(s, c, seat) < s.routes.between(s, o, seat) * 1.2));
}

/** What makes the ways shorter: horses, and a harbor worth its name. Or -1. */
export function wayWork(s: Sim, c: City, counts: Uint16Array): number {
  if (counts[BUILDING.stable] < demandOf(c, 'stable') && (c.stock[GOOD.horses] + c.foals >= 1 || wildNear(s, c) || counts[BUILDING.market] > 0)) return BUILDING.stable;
  if (counts[BUILDING.inn] < demandOf(c, 'inn') && c.visits >= INN.visits) return BUILDING.inn;
  if (counts[BUILDING.post] < demandOf(c, 'post') && c.stock[GOOD.horses] >= POST.horses && relays(s, c)) return BUILDING.post;
  if (counts[BUILDING.dock] === 0) return -1;
  if (counts[BUILDING.shipyard] < demandOf(c, 'shipyard')) return BUILDING.shipyard;
  return counts[BUILDING.lighthouse] < demandOf(c, 'lighthouse') ? BUILDING.lighthouse : -1;
}

/** Houses of rule: a court and a treasury where the ruler lives, and somebody who speaks for them in towns far away. */
function ruleWork(s: Sim, k: Kingdom, c: City, counts: Uint16Array): number {
  const { court, treasury, governor } = TOWN.rule;
  const may = (type: number): boolean => counts[type] === 0 && knows(c, type);
  if (k.capital === c.id) {
    if (k.people >= treasury && may(BUILDING.treasury)) return BUILDING.treasury;
    return k.people >= court && may(BUILDING.court) ? BUILDING.court : -1;
  }
  const seat = s.cities.get(k.capital);
  const far = seat ? Math.hypot(seat.x - c.x, seat.y - c.y) : 0;
  return far >= governor.far && c.members.length >= governor.people && may(BUILDING.governor) ? BUILDING.governor : -1;
}

/** Castles, arsenals and fortresses: where the crown lives, where soldiers are, and where a neighbor is not to be trusted. */
function warWork(s: Sim, k: Kingdom, c: City, counts: Uint16Array): number {
  if (c.held !== 0) return -1;
  if (counts[BUILDING.barracks] > 0 && counts[BUILDING.arsenal] < demandOf(c, 'arsenal')) return BUILDING.arsenal;
  if (counts[BUILDING.fortress] < demandOf(c, 'fortress') && k.capital !== c.id && s.cities.list.some((o) => o.realm !== k.id && o.realm !== 0 && Math.hypot(o.x - c.x, o.y - c.y) < KEEP.border && s.diplomacy.relation(k.id, o.realm) < KEEP.trusts)) return BUILDING.fortress;
  const lord = k.capital === c.id || s.clans.all.some((clan) => clan !== null && clan.seat === c.id && clan.noble);
  return lord && counts[BUILDING.castle] < demandOf(c, 'castle') ? BUILDING.castle : -1;
}

/** Houses of prayer and of books, by what the town believes and what its law says about learning. */
function higherWork(s: Sim, k: Kingdom | null, c: City, counts: Uint16Array): number {
  const faith = s.faiths.get(c.faith);
  const state = k ? s.states.of(k.id) : null;
  const law = state ? lawIn(state, 'schooling') : 'family';
  const lacks = (key: 'school' | 'library' | 'academy' | 'university' | 'monastery' | 'press'): boolean => counts[BUILDING[key]] < demandOf(c, key);
  if (faith && faith.cities > 1 && lacks('monastery')) return BUILDING.monastery;
  if (law !== 'family' && law !== 'religious' && lacks('school')) return BUILDING.school;
  // A people that thinks much of books opens a school whatever the law says.
  if (leanOf(s.cultures.get(c.culture), 'scholarly') > LEARNING.keen && lacks('school')) return BUILDING.school;
  if (c.letters >= LEARNING.readers && lacks('library')) return BUILDING.library;
  // Where many can read, printing pays for itself.
  if (c.letters >= LEARNING.readers * 1.5 && lacks('press') && knows(c, BUILDING.press)) return BUILDING.press;
  const seat = k !== null && k.capital === c.id;
  if ((seat || c.letters >= LEARNING.readers * 2) && counts[BUILDING.library] > 0 && lacks('academy')) return BUILDING.academy;
  if (seat && counts[BUILDING.academy] > 0 && lacks('university')) return BUILDING.university;
  const holy = faith !== null && (faith.city === c.id || (seat && s.faiths.of(s, c.realm) === faith));
  return holy && c.members.length >= TOWN.cathedral && knows(c, BUILDING.cathedral) && counts[BUILDING.cathedral] === 0 ? BUILDING.cathedral : -1;
}

function comfortWork(c: City, counts: Uint16Array): number {
  for (const key of COMFORT) if (counts[BUILDING[key]] < demandOf(c, key)) return BUILDING[key];
  return -1;
}

/** The first school does not wait until every street has its well and its tavern: not where the law wants one, nor where somebody is on to something. */
function firstSchool(s: Sim, k: Kingdom | null, c: City, counts: Uint16Array): boolean {
  if (!k || counts[BUILDING.school] > 0 || counts[BUILDING.well] === 0 || demandOf(c, 'school') === 0) return false;
  const state = s.states.of(k.id);
  const law = state ? lawIn(state, 'schooling') : 'family';
  return law === 'town' || law === 'state' || (k.capital === c.id && s.science.pupils.has(k.id));
}

/** The next public building, or -1. */
export function publicWork(s: Sim, c: City, counts: Uint16Array): number {
  const k = s.kingdoms.get(c.realm);
  if (firstSchool(s, k, c, counts)) return BUILDING.school;
  const higher = higherWork(s, k, c, counts);
  // Bread and water come first, but every third house may be one of books or prayer.
  if (higher >= 0 && counts[BUILDING.well] > 0 && c.buildings.length % 3 === 0) return higher;
  for (const key of PUBLIC) if (counts[BUILDING[key]] < demandOf(c, key)) return BUILDING[key];
  // A canal that has run dry once gets a basin that helps it over the next bad year.
  if (counts[BUILDING.reservoir] < demandOf(c, 'reservoir') && s.waterworks.failed(c.id)) return BUILDING.reservoir;
  const comfort = comfortWork(c, counts);
  if (comfort >= 0 && (higher < 0 || c.buildings.length % 2 === 0)) return comfort;
  if (higher >= 0) return higher;
  const rule = k && k.proclaimed ? ruleWork(s, k, c, counts) : -1;
  if (rule >= 0) return rule;
  const arms = k && k.proclaimed ? warWork(s, k, c, counts) : -1;
  if (arms >= 0) return arms;
  // Only the capital of a realm that is worth it gets a palace.
  if (k && k.proclaimed && k.capital === c.id && k.people >= TOWN.palace && knows(c, BUILDING.palace) && counts[BUILDING.palace] === 0) return BUILDING.palace;
  return -1;
}

/** Families whose shops and taverns people spend their money in: the owner of one of them, or 0. */
export function keeperOf(s: Sim, c: City): number {
  let owner = 0;
  let n = 0;
  for (const b of c.buildings) if (b.type === BUILDING.shop && b.owner !== 0 && b.stand === STAND.whole && s.rng.float() < 1 / ++n) owner = b.owner;
  return owner;
}
