import { BUILDING, BUILDING_DEFS, BUILDINGS, CITY, CRAFT, ERAS, GOOD, LORE, RENEW, TRADE, VENTURE, WORKSHOPS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND, type Building } from '../world/Building';
import { foodOf, goodsOf, hungerOf, wayOf, type City } from './City';
import { dearness } from '../economy/Market';
import { buy, buyerFor, manorFor } from '../economy/Ventures';
import { publicWork, wayWork } from '../town/Amenities';
import { lookFor, quarterFor } from '../town/Quarters';
import { findPlot, layField } from './Layout';
import { demandOf, reapOf } from './Supply';

const counts = new Uint16Array(BUILDINGS.length);
/** What a rich family has to wait for. */
const URGENT: ReadonlySet<number> = new Set([BUILDING.hearth, BUILDING.house, BUILDING.farm, BUILDING.dock, BUILDING.store, BUILDING.hall, BUILDING.lumber]);
/** Beds kept free for the children to come. */
const SPARE_BEDS = 2;
/** People from which short stores are a reason for a pier. */
const HUNGRY = 7;

/** What a settlement would build next, or -1. Standing buildings and open sites both count. `fire`: is there room for the hearth? */
export function nextBuilding(s: Sim, c: City, fire: boolean): number {
  counts.fill(0);
  let beds = 0;
  for (const b of c.buildings) {
    counts[b.type]++;
    if (b.type !== BUILDING.hearth) beds += BUILDING_DEFS[b.type].beds;
  }
  const people = c.members.length;
  if (fire && counts[BUILDING.hearth] === 0) return BUILDING.hearth;
  const wanted = people + SPARE_BEDS + Math.floor(people * 0.12);
  if (beds < Math.min(people, 4)) return BUILDING.house;
  // Where a field brings far less than what grows wild, nobody clears one; better seed opens such land later.
  const reap = reapOf(c);
  const farmers = reap < TRADE.yields.gatherer / 2 ? 0 : Math.ceil((hungerOf(c) * 0.75) / reap);
  // Hungry people with a sea before their doors build a pier rather than another farm.
  if (people >= HUNGRY && c.shore >= 0 && counts[BUILDING.dock] === 0 && foodOf(c) < hungerOf(c) * CITY.reserve * 0.5) return BUILDING.dock;
  if (people >= 4 && counts[BUILDING.farm] * BUILDING_DEFS[BUILDING.farm].staff < farmers) return BUILDING.farm;
  // Nobody sleeps outside; beds for the children to come can wait a little.
  if (beds < Math.min(wanted, people + 1)) return BUILDING.house;
  if (people >= 8 && counts[BUILDING.lumber] === 0) return BUILDING.lumber;
  if (people >= 10 && counts[BUILDING.hall] === 0) return BUILDING.hall;
  const full = foodOf(c) > c.foodRoom * 0.85 || goodsOf(c) > c.goodsRoom * 0.85;
  if (people >= 8 && (counts[BUILDING.store] + 1) * 45 < people + (full ? 45 : 0)) return BUILDING.store;
  const craft = workshop(s, c);
  return craft >= 0 ? craft : beds < wanted ? BUILDING.house : -1;
}

/** What the land offers and the trades ask for, or -1. */
function workshop(s: Sim, c: City): number {
  const armed = counts[BUILDING.barracks] >= demandOf(c, 'barracks');
  if (c.shore >= 0 && counts[BUILDING.dock] < demandOf(c, 'dock')) return BUILDING.dock;
  if (counts[BUILDING.quarry] < demandOf(c, 'quarry')) return BUILDING.quarry;
  // Warlike peoples arm before they do anything else.
  if (!armed && wayOf(c).drill > 0) return BUILDING.barracks;
  if (counts[BUILDING.smithy] < demandOf(c, 'smithy')) return BUILDING.smithy;
  if ((c.ore >= 0 || c.gold >= 0) && counts[BUILDING.mine] < demandOf(c, 'mine')) return BUILDING.mine;
  if (!armed) return BUILDING.barracks;
  if (counts[BUILDING.market] < demandOf(c, 'market')) return BUILDING.market;
  if (counts[BUILDING.temple] < demandOf(c, 'temple')) return BUILDING.temple;
  if (c.faith !== 0 && counts[BUILDING.shrine] < demandOf(c, 'shrine')) return BUILDING.shrine;
  // First the bread, then what makes life better: by turns for the trades and for everybody.
  if (c.famine || foodOf(c) < hungerOf(c) * CITY.reserve * CRAFT.fed) return -1;
  const craft = craftHouse(c);
  const ways = wayWork(s, c, counts);
  const civic = ways >= 0 && c.buildings.length % 3 !== 0 ? ways : publicWork(s, c, counts);
  return civic >= 0 && (craft < 0 || c.buildings.length % 2 === 0) ? civic : craft;
}

/** The workshop whose goods are missing most, or -1. Dear goods call for one more than usual. */
function craftHouse(c: City): number {
  let best = -1;
  let most = 0;
  for (const type of WORKSHOPS) {
    const wanted = demandOf(c, BUILDING_DEFS[type].key as 'mill');
    if (wanted === 0 || (type === BUILDING.vineyard && c.climate < CRAFT.vines) || (type === BUILDING.pottery && c.shore < 0)) continue;
    // Nobody builds carts where there is nobody to saw the boards.
    if (type === BUILDING.wainwright && counts[BUILDING.sawmill] === 0) continue;
    // Horses in the stable, and nothing for them to draw.
    const dear = dearness(c, type) + (type === BUILDING.wainwright && c.stock[GOOD.horses] >= 1 ? CRAFT.wheels : 0);
    const want = counts[type] < wanted ? 1 + dear : counts[type] === wanted && dear > VENTURE.dear ? dear - 1 : 0;
    // One after the other: a town builds what lacks most, not everything twice.
    if (want / (1 + counts[type]) <= most) continue;
    most = want / (1 + counts[type]);
    best = type;
  }
  return best < 0 && counts[BUILDING.bank] < demandOf(c, 'bank') ? BUILDING.bank : best;
}

/** Marks out the next building when there are hands for it. */
export function plan(s: Sim, c: City): void {
  let sites = 0;
  for (const b of c.buildings) if (b.stand === STAND.site) sites++;
  if (sites >= 1 + Math.floor(c.adults / 7)) return;
  const x = Math.floor(c.x) - 1;
  const y = Math.floor(c.y) - 1;
  // What the town needs comes first; then somebody with money may build for themselves.
  const mansion = manorFor(s, c);
  const need = nextBuilding(s, c, s.buildings.fits(s.world, BUILDING.hearth, x, y));
  const type = need < 0 || (mansion && !URGENT.has(need) && s.rng.float() < 0.3) ? mansion?.type ?? -1 : need;
  if (type < 0) return;
  const buyer = type === mansion?.type ? mansion.family : buyerFor(s, c, type);
  const quarter = quarterFor(c, type, buyer);
  const plot = type === BUILDING.hearth ? { x, y } : findPlot(s, c, type, quarter);
  if (!plot || !s.buildings.fits(s.world, type, plot.x, plot.y)) return;
  const b = s.buildings.begin(s, { type, race: c.race, look: lookFor(quarter, type, ERAS[c.ages[LORE.building]].look), color: c.color, ...plot, city: c.id });
  b.quarter = quarter;
  c.buildings.push(b);
  if (buyer) buy(s, c, b, buyer);
  if (type === BUILDING.farm) layField(s, c, b);
}

/** Brings old buildings to the look of the age, a few at a time: first the hall, then outward from the plaza. */
export function renew(s: Sim, c: City): void {
  const { look } = ERAS[c.ages[LORE.building]];
  let open = 0;
  for (const b of c.buildings) if (b.next >= 0) open++;
  for (let most = 1 + Math.floor(c.members.length / RENEW.each); open < most; open++) {
    let best: Building | null = null;
    let least = Infinity;
    for (const b of c.buildings) {
      if (b.stand !== STAND.whole || b.look >= lookFor(b.quarter, b.type, look) || b.next >= 0) continue;
      const away = b.type === BUILDING.hall ? -1 : Math.hypot(b.x + b.w / 2 - c.x, b.y + b.h / 2 - c.y);
      if (away >= least) continue;
      least = away;
      best = b;
    }
    if (!best) return;
    // A ring of stones around a fire looks the same in every age.
    if (best.type !== BUILDING.hearth) s.buildings.renew(s, best, lookFor(best.quarter, best.type, look));
    else {
      s.buildings.refit(s.world, best, look, best.color);
      open--;
    }
  }
}
