import { ARM, BUILDING, CAMPAIGN, DESERT, FOODS, GOOD, isPerson, JOB, KEEP, LORE, TICKS_PER_YEAR, WEAPONS } from '../engine/config';
import { seasonOf } from '../engine/Calendar';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { foodOf, take, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { honor } from '../folk/Deeds';
import { recall } from '../mind/Recall';
import { weariness } from '../realm/Peace';
import { because } from '../realm/Because';
import { sumOf, type Reason } from '../realm/Opinions';
import { STATE } from '../sim/Creatures';
import { blockaded } from '../trade/Survey';
import { STAND } from '../world/Building';
import { arsenalIn, keepIn } from './Arms';
import { inField, STAGE, type Army } from './Army';
import { relief } from '../science/Fields';

export type DesertKey = 'base' | 'hunger' | 'pay' | 'far' | 'long' | 'winter' | 'sick' | 'beaten' | 'weary' | 'general' | 'loyalty' | 'soldiers' | 'home';
/** Why an army went home without a battle. */
export type EndOfMarch = 'hunger' | 'pay' | 'winter' | 'sick' | 'desertion';

/** What an army lives on. */
export interface Lot {
  readonly army: number;
  /** How open the way of the carts is, 0..1, where they come from, and who stands in their way. */
  line: number;
  from: string;
  cut: string;
  /** Bread that has arrived since they set out, in days of one person, and carts behind the ranks. */
  bread: number;
  carts: number;
  /** Years of pay that are owed, and coins that were paid. */
  owed: number;
  paid: number;
  /** People with a fever now, those who died of it, and those who walked home by night. */
  sick: number;
  dead: number;
  left: number;
  /** Tick at which they set out, and people then. */
  readonly since: number;
  readonly raised: number;
  over: boolean;
}

const LOOK_YEARS = CAMPAIGN.every / TICKS_PER_YEAR;
const WINTER = 'winter';
const SUMMER = 'summer';

/** Bread, pay, fever, winter, and those who have had enough. */
export class Campaigns implements System {
  readonly id = 'campaigns';
  readonly every = CAMPAIGN.every;
  readonly count = { left: 0, fever: 0, melted: 0, bread: 0 };
  private readonly lots = new Map<number, Lot>();

  init(): void {
    this.lots.clear();
    this.count.left = this.count.fever = this.count.melted = this.count.bread = 0;
  }

  of(army: number): Lot | null {
    return this.lots.get(army) ?? null;
  }

  /** What a sacked town was worth counts as pay. */
  plundered(army: number): void {
    const lot = this.lots.get(army);
    if (lot) lot.owed = Math.max(0, lot.owed - CAMPAIGN.sack);
  }

  tick(s: Sim): void {
    if (this.lots.size > 0) for (const id of [...this.lots.keys()]) if (!s.armies.list.some((army) => army.id === id)) this.lots.delete(id);
    for (const army of [...s.armies.list]) {
      if (army.prey !== 0 || !inField(army) || army.stage === STAGE.disband || army.people === 0 || (army.voyage && army.stage < STAGE.stand)) continue;
      let lot = this.lots.get(army.id);
      if (!lot) this.lots.set(army.id, (lot = { army: army.id, line: 1, from: army.baseName, cut: '', bread: 0, carts: 0, owed: 0, paid: 0, sick: 0, dead: 0, left: 0, since: s.tick, raised: army.people, over: false }));
      const k = s.kingdoms.get(army.kingdom);
      if (!k) continue;
      const men = ranks(s, army);
      const source = this.line(s, k, army, lot);
      if (source) this.feed(s, source, men, lot);
      this.pays(s, k, men, lot);
      this.suffer(s, k, army, men, lot);
      if (army.battle === 0 && army.stage < STAGE.home) this.leave(s, k, army, men, lot);
    }
  }

  /** The nearest town of friends that has bread to give, and how much of it gets through. */
  private line(s: Sim, k: Kingdom, army: Army, lot: Lot): City | null {
    const { line } = CAMPAIGN;
    let [best, least] = [null as City | null, Infinity];
    for (const c of s.cities.list) {
      const ours = (c.realm === k.id && c.held === 0) || c.held === k.id || s.diplomacy.friends(k.id, c.realm);
      if (!ours || c.famine || s.sieges.of(c.id)) continue;
      const d = Math.hypot(c.x - army.x, c.y - army.y) * (c.realm === k.id ? 1 : 1.2) * (keepIn(c) ? KEEP.supply : 1);
      if (d < least) [best, least] = [c, d];
    }
    lot.cut = '';
    lot.carts = Math.min(CAMPAIGN.carts, Math.ceil(army.people / CAMPAIGN.cart));
    if (!best) {
      lot.line = 0;
      lot.from = '';
      return null;
    }
    lot.from = best.name;
    let open = Math.max(0, Math.min(1, 1 - (least - line.free) / (line.reach + k.ages[LORE.maps] * line.era)));
    if (seasonOf(s.tick) === WINTER) open *= line.winter;
    for (const foe of s.armies.list) {
      if (!inField(foe) || foe.stage >= STAGE.home || !s.wars.between(k.id, foe.kingdom) || !between(best, army, foe)) continue;
      lot.cut = foe.name;
      open = 0;
    }
    // Over the sea only boats bring anything, and those of an enemy do not let them through.
    if (army.voyage && blockaded(s, best)) {
      lot.cut = s.wars.of(k.id).flatMap((war) => war.parties).find(({ kingdom }) => s.wars.between(k.id, kingdom))?.name ?? '';
      open = 0;
    }
    lot.line = open;
    return best;
  }

  /** Bread for those whose bag is nearly empty. */
  private feed(s: Sim, c: City, men: readonly number[], lot: Lot): void {
    const { pool } = s.animals;
    let left = foodOf(c) * CAMPAIGN.share * lot.line;
    for (const i of men) {
      if ((pool.arm[i] & ARM.gun) !== 0 && pool.powder[i] < WEAPONS.gun.shots / 2 && lot.line > 0.2 && take(c, GOOD.weapons, 0.1) > 0) pool.powder[i] = Math.round(WEAPONS.gun.shots * (arsenalIn(c) ? WEAPONS.arsenal.shots : 1));
      const wants = Math.min(left, CAMPAIGN.bag * lot.line - pool.rations[i]);
      if (wants <= 0.02) continue;
      let got = 0;
      for (let g = 0; g < FOODS && got < wants; g++) got += take(c, g, wants - got);
      pool.rations[i] += got;
      left -= got;
      lot.bread += got;
      this.count.bread += got;
      if (left <= 0) return;
    }
  }

  /** The chest pays as long as there is something in it. The coins go home to the families. */
  private pays(s: Sim, k: Kingdom, men: readonly number[], lot: Lot): void {
    const st = s.states.of(k.id);
    const level = k.cities[0]?.level ?? 1;
    // Nobody paid anybody before there was money: they fight for bread and booty.
    if (!st || k.ages[LORE.economy] < CAMPAIGN.paid) return;
    const bill = men.length * CAMPAIGN.pay * level * LOOK_YEARS;
    const sum = Math.min(st.chest, bill * (1 + lot.owed / 2));
    st.chest -= sum;
    st.gave += sum;
    lot.paid += sum;
    lot.owed = Math.max(0, Math.min(CAMPAIGN.owed, lot.owed + LOOK_YEARS * (1 - sum / Math.max(0.01, bill))));
    if (sum <= 0) return;
    for (const i of men) {
      const f = s.families.of(s.folk.of(s, i));
      if (f) f.purse += sum / men.length;
      else k.cities[0].coffer += sum / men.length;
    }
  }

  /** Fever spreads where many lie close together, and winter takes those who sleep outside. */
  private suffer(s: Sim, k: Kingdom, army: Army, men: readonly number[], lot: Lot): void {
    const { pool } = s.animals;
    const { fever } = CAMPAIGN;
    const season = seasonOf(s.tick);
    const waited = army.stage === STAGE.stand ? (s.tick - army.since) / TICKS_PER_YEAR : 0;
    const healers = k.cities.some((c) => c.buildings.some((b) => b.type === BUILDING.hospital && b.stand === STAND.whole));
    let chance = fever.base * (0.4 + Math.min(1.5, men.length / 40)) * (1 + waited * fever.stands + army.hunger * fever.hunger) * (healers ? fever.hospital : 1) * relief(k.ages);
    if (season === SUMMER) chance *= fever.summer;
    else if (season === WINTER) chance *= fever.winter;
    chance = Math.min(fever.most, chance / 10);
    lot.sick = 0;
    for (const i of men) {
      if (season === WINTER && lot.line < 0.8 && pool.health[i] > 0.25) pool.health[i] -= CAMPAIGN.cold * relief(k.ages) * (1 - lot.line);
      if (s.rng.float() < chance) {
        s.animals.hurt(s, i, s.rng.range(fever.harm[0], fever.harm[1]), 'fever');
        this.count.fever++;
        if (pool.state[i] === STATE.dead) {
          lot.dead++;
          continue;
        }
      }
      if (pool.health[i] < 0.6) lot.sick++;
    }
  }

  /** Who walks home by night; and when too few are left, or nobody wants to go on, the banner turns around as well. */
  private leave(s: Sim, k: Kingdom, army: Army, men: readonly number[], lot: Lot): void {
    const reasons = weighDesertion(s, k, army, lot);
    const points = sumOf(reasons);
    const { pool } = s.animals;
    let gone = 0;
    if (points > DESERT.from) {
      const share = Math.min(DESERT.most, points * DESERT.each);
      const home = s.cities.get(army.base);
      for (const i of men) {
        if (pool.post[i] <= 1 || pool.state[i] === STATE.dead) continue;
        const p = s.folk.of(s, i);
        const steady = pool.job[i] === JOB.soldier && (pool.arm[i] & ARM.levy) === 0 ? 0.5 : 1;
        if (s.rng.float() >= share * steady) continue;
        gone++;
        pool.post[i] = 0;
        s.armies.dismiss(s, i);
        honor(s, p, 'deserter', army.goalName);
        recall(s, p, 'fled', home?.name ?? '');
      }
      lot.left += gone;
      this.count.left += gone;
    }
    if (gone > 0) army.people -= gone;
    const winter = seasonOf(s.tick) === WINTER && lot.line < CAMPAIGN.autumn && army.foe === 0 && army.stage === STAGE.march;
    const few = army.people + gone > 0 && army.people < lot.raised * DESERT.breaks && lot.left + lot.dead > lot.raised * 0.2;
    if (lot.over || (!winter && !few && points < DESERT.mutiny)) return;
    lot.over = true;
    this.count.melted++;
    const why: EndOfMarch = winter ? 'winter' : mainOf(reasons, lot);
    const war = s.wars.get(army.war);
    if (war) for (const { kingdom, side } of war.parties) if (side !== s.wars.party(war, k.id)?.side) {
      s.wars.mark(kingdom, k.id, 'melted', winter ? 0.4 : 1);
      break;
    }
    s.events.emit('army.melted', 2, { war: army.war, army: army.id, kingdom: k.id, name: army.name, goal: army.goalName, goalId: army.goal, why, left: lot.left, dead: lot.dead, people: army.people, raised: lot.raised, because: because(reasons) }, army.x, army.y);
    s.armies.turnBack(s, army);
  }
}

/** Everybody who marches with the banner. */
function ranks(s: Sim, army: Army): number[] {
  const { pool } = s.animals;
  const list: number[] = [];
  for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id && pool.alive[i] === 1 && pool.post[i] !== 0 && pool.state[i] !== STATE.dead && isPerson(pool.species[i])) list.push(i);
  return list;
}

/** Does this host stand near the way between a town and an army? */
function between(c: City, army: Army, foe: Army): boolean {
  const [dx, dy] = [army.x - c.x, army.y - c.y];
  const length = Math.max(1, dx * dx + dy * dy);
  const t = ((foe.x - c.x) * dx + (foe.y - c.y) * dy) / length;
  if (t < 0.12 || t > 0.85) return false;
  return Math.hypot(c.x + dx * t - foe.x, c.y + dy * t - foe.y) < CAMPAIGN.line.cuts;
}

/** The one thing that broke them. */
function mainOf(reasons: ReadonlyArray<Reason<DesertKey>>, lot: Lot): EndOfMarch {
  if (lot.dead > lot.left) return 'sick';
  let [key, most] = ['' as DesertKey | '', 0];
  for (const one of reasons) if (one.points > most) [key, most] = [one.key, one.points];
  return key === 'hunger' || key === 'pay' || key === 'winter' || key === 'sick' ? key : 'desertion';
}

/** Everything that speaks for walking home by night, and for staying with the banner, in points. */
export function weighDesertion(s: Sim, k: Kingdom, army: Army, lot: Lot): Array<Reason<DesertKey>> {
  const base = s.cities.get(army.base);
  const war = s.wars.get(army.war);
  const list: Array<Reason<DesertKey>> = [];
  const add = (key: DesertKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  add('base', DESERT.base);
  add('hunger', Math.max(0, army.hunger - 0.3) * DESERT.hunger);
  add('pay', lot.owed * DESERT.pay);
  if (base) add('far', Math.max(0, Math.hypot(base.x - army.x, base.y - army.y) - 20) * DESERT.far);
  add('long', Math.max(0, (s.tick - lot.since) / TICKS_PER_YEAR - 0.5) * DESERT.long);
  if (seasonOf(s.tick) === WINTER) add('winter', DESERT.winter * (2 - lot.line));
  add('sick', (lot.sick / Math.max(1, army.people)) * DESERT.sick);
  add('beaten', Math.max(0, 60 - army.morale) * DESERT.beaten);
  if (war) add('weary', sumOf(weariness(s, war, k)) * DESERT.weary);
  add('general', (army.skill - 0.8) * DESERT.general);
  add('loyalty', ((base?.loyalty ?? 50) - 50) * DESERT.loyalty);
  add('soldiers', s.states.of(k.id) && k.cities.some((c) => c.drill > 0.5) ? DESERT.soldiers : 0);
  if (army.foe !== 0) add('home', DESERT.home);
  return list;
}
