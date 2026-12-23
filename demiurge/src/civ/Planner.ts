import { BUILDING, BUILDING_DEFS, BUILDINGS, TRADE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND } from '../world/Building';
import { foodOf, goodsOf, hungerOf, type City } from './City';
import { findPlot, layField } from './Layout';
import { demandOf } from './Supply';

const counts = new Uint16Array(BUILDINGS.length);
/** Beds kept free for the children to come. */
const SPARE_BEDS = 2;

/** What a settlement would build next, or -1. Standing buildings and open sites both count. `fire`: is there room for the hearth? */
export function nextBuilding(c: City, fire: boolean): number {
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
  const farmers = Math.ceil((hungerOf(c) * 0.75) / TRADE.yields.farmer);
  if (people >= 4 && counts[BUILDING.farm] * BUILDING_DEFS[BUILDING.farm].staff < farmers) return BUILDING.farm;
  // Nobody sleeps outside; beds for the children to come can wait a little.
  if (beds < Math.min(wanted, people + 1)) return BUILDING.house;
  if (people >= 8 && counts[BUILDING.lumber] === 0) return BUILDING.lumber;
  if (people >= 10 && counts[BUILDING.hall] === 0) return BUILDING.hall;
  const full = foodOf(c) > c.foodRoom * 0.85 || goodsOf(c) > c.goodsRoom * 0.85;
  if (people >= 8 && (counts[BUILDING.store] + 1) * 45 < people + (full ? 45 : 0)) return BUILDING.store;
  const craft = workshop(c);
  return craft >= 0 ? craft : beds < wanted ? BUILDING.house : -1;
}

/** What the land offers and the trades ask for, or -1. */
function workshop(c: City): number {
  if (counts[BUILDING.quarry] < demandOf(c, 'quarry')) return BUILDING.quarry;
  if (c.shore >= 0 && counts[BUILDING.dock] < demandOf(c, 'dock')) return BUILDING.dock;
  if (counts[BUILDING.smithy] < demandOf(c, 'smithy')) return BUILDING.smithy;
  if ((c.ore >= 0 || c.gold >= 0) && counts[BUILDING.mine] < demandOf(c, 'mine')) return BUILDING.mine;
  if (counts[BUILDING.market] < demandOf(c, 'market')) return BUILDING.market;
  return -1;
}

/** Marks out the next building when there are hands for it. */
export function plan(s: Sim, c: City): void {
  let sites = 0;
  for (const b of c.buildings) if (b.stand === STAND.site) sites++;
  if (sites >= 1 + Math.floor(c.adults / 7)) return;
  const x = Math.floor(c.x) - 1;
  const y = Math.floor(c.y) - 1;
  const type = nextBuilding(c, s.buildings.fits(s.world, BUILDING.hearth, x, y));
  if (type < 0) return;
  const plot = type === BUILDING.hearth ? { x, y } : findPlot(s, c, type);
  if (!plot || !s.buildings.fits(s.world, type, plot.x, plot.y)) return;
  const b = s.buildings.begin(s, { type, race: c.race, look: 0, color: c.color, ...plot, city: c.id });
  c.buildings.push(b);
  if (type === BUILDING.farm) layField(s, c, b);
}
