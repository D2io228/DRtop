import { CITY, FOODS, SPENDING, TOWN, WANTS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { appetite, foodOf, take, type City } from '../civ/City';
import type { Family } from '../family/Families';
import { slotOf } from '../folk/Person';
import { MATURITY } from '../sim/Kinds';
import { keeperOf } from '../town/Amenities';
import { costOfGood } from './Market';
import { owes } from '../politics/Treasury';

/** What one measure of food costs on average: people eat whatever there is most of. */
export function costOfFood(c: City): number {
  let sum = 0;
  let n = 0;
  for (let g = 0; g < FOODS; g++) {
    sum += costOfGood(c, g) * c.stock[g];
    n += c.stock[g];
  }
  return n < 1 ? costOfGood(c, 0) : sum / n;
}

/** Mouths of a household in the measure of grown people. */
function mouthsOf(s: Sim, f: Family): number {
  const { pool } = s.animals;
  let n = 0;
  for (const id of f.members) {
    const i = slotOf(s, s.folk.get(id));
    if (i >= 0) n += pool.age[i] < MATURITY[pool.species[i]] ? CITY.child : 1;
  }
  return n;
}

/** Half a year of life: bread first, then whatever makes it better. Everything paid goes to the chest of the town, which pays it out as wages again. */
export function spend(s: Sim, f: Family, years: number): void {
  const c = s.cities.get(f.city);
  f.income += (f.earned / years - f.income) * SPENDING.fade;
  f.earned = 0;
  if (!c) return;
  const mouths = mouthsOf(s, f);
  const meal = mouths * appetite(c.race) * years * (foodOf(c) > 0 ? 1 : 0) * costOfFood(c);
  const paid = Math.min(f.purse, meal);
  f.purse -= paid;
  c.coffer += paid;
  // Nobody is sent away hungry as long as the town has bread, but it is noticed.
  f.poor += ((meal > 0 ? 1 - paid / meal : 0) - f.poor) * 0.5;
  comforts(s, f, c, mouths, years);
  // Walls, wells and the watch are paid by those who have something.
  const dues = owes(s, f, c, mouths, years);
  f.purse -= dues;
  c.coffer += dues;
  c.taxed += dues;
}

function comforts(s: Sim, f: Family, c: City, mouths: number, years: number): void {
  const rich = f.purse / Math.max(1, mouths * c.level) > SPENDING.rich;
  // Shops tempt people to spend more, and their owners live on that.
  const keeper = s.families.get(keeperOf(s, c));
  let left = f.purse * SPENDING.share * (1 + (keeper ? TOWN.shop.sells : 0));
  let met = 0;
  for (const [good, perHead] of WANTS) {
    const want = mouths * perHead * years;
    const cost = costOfGood(c, good);
    const get = take(c, good, Math.min(want * (rich ? SPENDING.more : 1), left / cost));
    const sum = get * cost;
    left -= sum;
    f.purse -= sum;
    const cut = keeper && keeper !== f && keeper.ended < 0 ? sum * TOWN.shop.margin : 0;
    c.coffer += sum - cut;
    if (keeper) keeper.purse += cut;
    if (keeper) keeper.earned += cut;
    met += Math.min(1, get / want);
  }
  const share = met / WANTS.length;
  f.comfort += (share - f.comfort) * SPENDING.fade;
  c.comfort += (share - c.comfort) * 0.06;
}
