import { ARMY, CAMPAIGN, NAVY, SIEGE, WAR } from '../engine/config';
import type { Dragon } from '../dragon/Dragon';
import { huntOf } from '../dragon/Hunt';
import { seasonOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { radiusOf, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { fightersOf } from '../realm/Causes';
import { lengthOfLane, type Lane } from '../sea/Lanes';
import { sumOf } from '../realm/Opinions';
import { swayOf } from '../realm/Rulers';
import { weariness } from '../realm/Peace';
import type { War } from '../realm/Wars';
import { STAGE, type Army } from './Army';
import { LEG } from './Voyage';

/** Where an army should go, and from where. */
export interface Plan {
  /** Null for those who go after a dragon. */
  readonly war: War | null;
  readonly base: City;
  /** The city it marches on, or the own one that needs help. */
  readonly goal: City;
  /** The army it is raised against. */
  readonly foe: Army | null;
  readonly prey: Dragon | null;
  /** The way over the sea, if the city lies on another land. */
  readonly lane?: Lane;
}

const forces = (s: Sim, war: War, side: number): number =>
  war.parties.reduce((n, p) => {
    const k = p.side === side ? s.kingdoms.get(p.kingdom) : null;
    return n + (k ? fightersOf(k) : 0);
  }, 0);

/** Cities from which an army could set out, and how far its people walk there on average. */
function basesOf(s: Sim, k: Kingdom): Array<{ base: City; far: number }> {
  const all: Array<{ base: City; far: number }> = [];
  for (const base of k.cities) {
    if (base.famine || base.held !== 0 || s.sieges.shut(base.id)) continue;
    let [sum, people] = [0, 0];
    for (const c of k.cities) {
      const d = c === base ? 0 : s.routes.between(s, c, base);
      if (d > ARMY.call || c.famine) continue;
      sum += d * c.adults;
      people += c.adults;
    }
    all.push({ base, far: sum / Math.max(1, people) });
  }
  return all;
}

/** An enemy who marches on one of the own cities, and is near: who goes to meet them? */
function rescue(s: Sim, k: Kingdom, bases: ReadonlyArray<{ base: City; far: number }>): Plan | null {
  let best: Plan | null = null;
  let least = Infinity;
  for (const foe of s.armies.list) {
    if ((foe.stage !== STAGE.march && foe.stage !== STAGE.stand && foe.stage !== STAGE.storm) || (foe.voyage && foe.voyage.leg < LEG.sail)) continue;
    const goal = s.cities.get(foe.goal);
    if (goal?.realm !== k.id || foe.battle !== 0 || foe.people * ARMY.dares > fightersOf(k)) continue;
    const war = s.wars.between(k.id, foe.kingdom);
    const d = Math.hypot(goal.x - foe.x, goal.y - foe.y);
    // Their own walls see them; everybody else has to be told first.
    const told = !s.tidings.unaware(k.id, 'host', { city: goal.id });
    if (!war || d > ARMY.alarm + radiusOf(goal) || d >= least) continue;
    let near = Infinity;
    for (const { base, far } of bases) {
      const way = far + s.routes.between(s, base, goal);
      if (!told && base !== goal) continue;
      if (way >= near || way > ARMY.alarm) continue;
      near = way;
      least = d;
      best = { war, base, goal, foe, prey: null };
    }
  }
  return best;
}

/** Is there no longer an enemy in this city whom the army could drive out? */
export function settled(s: Sim, army: Army, c: City): boolean {
  const war = s.wars.get(army.war);
  const own = war && s.wars.party(war, army.kingdom);
  if (!war || !own) return true;
  const master = s.wars.party(war, c.held === 0 ? c.realm : c.held);
  return !master || master.side === own.side;
}

/** What a kingdom would do with an army now, or null: stay behind the walls. */
export function planOf(s: Sim, k: Kingdom): Plan | null {
  if (k.cities.length === 0 || fightersOf(k) < ARMY.least) return null;
  const bases = basesOf(s, k);
  const relief = rescue(s, k, bases);
  if (relief) return relief;
  // Nobody but a bold ruler sets out for a far goal when snow lies on the way.
  const cold = seasonOf(s.tick) === 'winter' && swayOf(k, 'war') < CAMPAIGN.bold;
  let best = null as Plan | null;
  let least = Infinity;
  /** The best target across the water, and what it costs to get there. */
  let over = null as (Plan & { readonly lane: Lane }) | null;
  let farther = Infinity;
  for (const war of s.wars.of(k.id)) {
    const own = s.wars.party(war, k.id);
    if (!own || sumOf(weariness(s, war, k)) > ARMY.weary) continue;
    // Nobody marches in a war they have not heard of.
    if (own.side === 1 && war.parties.every(({ side, kingdom }) => side === 1 || s.tidings.unaware(k.id, 'war', { about: kingdom }))) continue;
    const other = own.side === 0 ? 1 : 0;
    if (forces(s, war, own.side) < forces(s, war, other) * ARMY.dares) continue;
    const aim = (goal: City, share: number): void => {
      for (const { base, far } of bases) {
        const cost = (far + s.routes.between(s, base, goal)) * share;
        if (cost >= least || (cold && cost > CAMPAIGN.close)) continue;
        least = cost;
        best = { war, base, goal, foe: null, prey: null };
      }
      const lane = s.lanes.best(s, k, goal.id);
      const port = lane && bases.find(({ base }) => base.id === lane.port);
      if (!port) return;
      const cost = (port.far + lengthOfLane(lane) + NAVY.detour) * share;
      if (cost >= farther || cold) return;
      farther = cost;
      over = { war, base: port.base, goal, foe: null, prey: null, lane };
    };
    // Own people under a foreign banner wait to be freed.
    for (const c of k.cities) if (c.held !== 0 && s.wars.party(war, c.held)?.side === other && !s.tidings.unaware(k.id, 'fallen', { city: c.id })) aim(c, SIEGE.frees);
    for (const party of war.parties) {
      const foe = party.side === other ? s.kingdoms.get(party.kingdom) : null;
      if (!foe) continue;
      for (const goal of foe.cities) {
        // Those who fight on the same side share what they hold.
        if (goal.held !== 0 && s.wars.party(war, goal.held)?.side === own.side) continue;
        // What the war is about comes first, the seat of the enemy last.
        aim(goal, goal.id === war.prize && own.side === 0 ? WAR.treaty.wanted * 0.6 : goal.id === foe.capital && foe.cities.length > 1 ? 1.5 : 1);
      }
    }
  }
  // A fleet takes time to build. Until it is ready there may be somebody within reach on foot.
  if (over && farther < least && s.navy.ready(s, k, over)) return over;
  // Dragons come after wars.
  return best ?? (s.dragons.list.length > 0 ? huntOf(s, k, bases) : null);
}
