import { creedDef } from '../faith/Kinds';
import { ALTAR, COALITION, CREED, CAUSES, HOLY_WAR, HOSTS, JOB, KINSHIP, NAVY, READINESS, RELATION, TENET, WAR, type CauseKey, type GoalKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { resents } from '../civ/Grudges';
import type { Kingdom } from '../civ/Kingdoms';
import { recall } from './Memory';
import { mightOf } from './Might';
import { opinionOf, type Reason } from './Opinions';
import { rulerOf, swayOf } from './Rulers';
import { leanOf } from '../culture/Culture';
import { akin, teaches } from '../faith/Faith';
import { isA } from '../faith/Persuasion';
import { lengthOfLane } from '../sea/Lanes';
import { knob } from '../politics/State';
import { warVoice } from '../politics/Laws';
import { boldness, guessOf, kindredTown, portTown } from '../court/Interests';

export type WarKey =
  | 'council' | 'together' | 'opinion' | `cause.${CauseKey}` | 'stronger' | 'weaker' | 'temper' | 'pride' | 'people' | 'custom' | 'tenet' | 'caution' | 'weary' | 'distance' | 'busy' | 'leave' | 'hunger' | 'noCause' | 'noWay' | 'fewFighters' | 'bound' | 'sea';
export type CallKey = 'together' | 'crowns' | 'duty' | 'vassal' | 'lord' | 'opinion' | 'foe' | 'trust' | 'temper' | 'weary' | 'hunger' | 'attack' | 'faith';

const NEVER = -999;
const { causes } = WAR;

/** What a kingdom could go to war about, the weightiest cause first. */
export function causesOf(s: Sim, k: Kingdom, o: Kingdom): Array<Reason<CauseKey>> {
  const list: Array<Reason<CauseKey>> = [];
  const add = (key: CauseKey, share: number): void => {
    if (share > 0) list.push({ key, points: causes[key].points * Math.min(1, share) });
  };
  const grudge = resents(s, k, o.id);
  if (grudge) add(grudge.why, 0.5 + grudge.weight / 4);
  add('broken', recall(k, o.id, 'broken') / -20);
  add('insult', recall(k, o.id, 'insult') / -24);
  add('revolt', recall(k, o.id, 'seceded') / -30);
  const [from, all] = WAR.border;
  const border = s.territory.border(k.id, o.id);
  if (border >= from) add('border', 0.4 + (0.6 * (border - from)) / (all - from));
  // Two shores that see each other's sails quarrel over the water between them, as neighbors do over a border.
  const strait = s.envoys.way(s, k, o) === Infinity ? s.lanes.between(s, k, o) : null;
  if (strait && strait.far < NAVY.lanes.hearsay) add('waters', 1 - NAVY.strait * (strait.far / NAVY.lanes.hearsay));
  if (KINSHIP[k.race][o.race] <= -14) add('hatred', KINSHIP[k.race][o.race] / -22);
  add('faith', zealOf(s, k, o));
  if (kindredTown(s, k, o)) add('kindred', 0.5 + Math.max(0, leanOf(s.cultures.of(s, k.id), 'expansionist')) * 0.5);
  if (portTown(k, o)) add('port', 0.6 + swayOf(k, 'trade') * 0.4);
  add('spied', recall(k, o.id, 'spied') / -16);
  if (s.coalitions.against(k.id, o.id)) add('balance', 1);
  // Greed and a loose sword find their own reasons.
  const greed = swayOf(k, 'war') + READINESS[k.race] / 100;
  if (greed > 0.2 && mightOf(k) > mightOf(o) * 1.5) add('conquest', greed * 2);
  return list.sort((a, b) => b.points - a.points || CAUSES.indexOf(a.key) - CAUSES.indexOf(b.key));
}

/** How much the faith of another crown is a reason to fight, as a share; 0 = none at all. */
export function zealOf(s: Sim, k: Kingdom, o: Kingdom): number {
  const [own, other] = [s.faiths.of(s, k.id), s.faiths.of(s, o.id)];
  if (!own || own === other || teaches(own, 'mercy')) return 0;
  const { heresy, creed, pious, city, wild, least } = HOLY_WAR;
  const fervent = teaches(own, 'sword');
  // Whoever has no faith at all can still be taught; only the sword sees an enemy in them.
  if (!other && !fervent) return 0;
  const holy = s.cities.get(own.city);
  const share = (other && akin(own, other) ? heresy : HOLY_WAR.other) + (fervent ? TENET.sword.zeal : 0) + Math.max(0, leanOf(s.cultures.of(s, k.id), 'spiritual')) * creed
    + (k.ruler && isA(s.folk.of(s, rulerOf(s, k)), 'pious') ? pious : 0) + (holy?.realm === o.id && holy.faith !== own.id ? city : 0);
  const full = share * (other ? 1 : wild) * creedDef(own).zeal;
  return full < least ? 0 : full;
}

/** Does whoever is bound like this to `k` draw the sword for it? Some only do if it is attacked. */
export function comes(kind: number, lord: number, k: number, attacked: boolean): boolean {
  if (kind === RELATION.alliance || kind === RELATION.vassal || kind === RELATION.crowns) return true;
  return attacked && (kind === RELATION.defense || (kind === RELATION.guarantee && lord !== k));
}

/** Strength a kingdom can count on, its friends included, except those who are bound to `against` as well. */
export function forcesOf(s: Sim, k: Kingdom, against: Kingdom, attacked = false): number {
  let sum = mightOf(k);
  for (const { a, b, kind, lord } of s.diplomacy.bonds.values()) {
    if ((a !== k.id && b !== k.id) || !comes(kind, lord, k.id, attacked)) continue;
    const friend = s.kingdoms.get(a === k.id ? b : a);
    if (friend && friend !== against && !s.diplomacy.friends(friend.id, against.id)) sum += mightOf(friend) * WAR.might.allies;
  }
  for (const friend of s.coalitions.partners(s, k.id, against.id)) if (!s.diplomacy.friends(friend.id, k.id)) sum += mightOf(friend) * WAR.might.allies;
  return sum;
}

/** Points for being stronger or weaker, by how many times. */
const balance = (ours: number, theirs: number): number => Math.max(-WAR.might.most, Math.min(WAR.might.most, Math.log2(ours / theirs) * WAR.might.double));

/** Everybody who would march. */
export const fightersOf = (k: Kingdom): number => k.cities.reduce((n, c) => n + c.jobs[JOB.soldier] + Math.floor(c.adults * HOSTS[c.race].levy * knob(c, 'levy')), 0);
const starves = (k: Kingdom): boolean => k.cities.some((c) => c.id === k.capital && c.famine);

/** Everything that speaks for and against declaring war, in points. Swords are drawn from 0 on. */
export function weighWar(s: Sim, k: Kingdom, o: Kingdom): Array<Reason<WarKey>> {
  const list: Array<Reason<WarKey>> = [{ key: 'caution', points: WAR.caution }];
  const add = (key: WarKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const lord = s.diplomacy.lordOf(s, k.id);
  if (s.diplomacy.friends(k.id, o.id) || (lord && s.diplomacy.friends(lord.id, o.id))) add('bound', NEVER);
  // Whoever has sworn an oath does not lightly draw a sword of their own.
  if (lord) add('leave', WAR.leave);
  const way = s.envoys.way(s, k, o);
  const lane = way === Infinity ? s.lanes.between(s, k, o) : null;
  if (lane) {
    add('distance', lengthOfLane(lane) * WAR.distance);
    add('sea', NAVY.dread);
  } else if (way === Infinity) add('noWay', NEVER);
  else add('distance', way * WAR.distance);
  if (fightersOf(k) < WAR.fighters) add('fewFighters', NEVER);
  const why = causesOf(s, k, o);
  if (why.length === 0) add('noCause', NEVER);
  for (const { key, points } of why) add(`cause.${key}`, points);
  add('opinion', -opinionOf(s, k, o) * WAR.opinion);
  const lead = balance(forcesOf(s, k, o), forcesOf(s, o, k, true) * guessOf(s, k, o));
  add(lead >= 0 ? 'stronger' : 'weaker', lead);
  add('temper', swayOf(k, 'war') * WAR.traits.war);
  add('pride', swayOf(k, 'pride') * WAR.traits.pride);
  add('people', READINESS[k.race]);
  add('custom', leanOf(s.cultures.of(s, k.id), 'martial') * CREED.martial.war);
  const creed = s.faiths.of(s, k.id);
  add('tenet', teaches(creed, 'mercy') ? TENET.mercy.war : teaches(creed, 'sword') && creed !== s.faiths.of(s, o.id) ? TENET.sword.war : 0);
  add('busy', s.diplomacy.wars(k.id) * WAR.busy);
  add('weary', k.weary * WAR.weary);
  if (starves(k)) add('hunger', WAR.hunger);
  add('council', warVoice(s, k, o));
  add('together', boldness(s, k, o));
  return list;
}

/** What a war would be about: the weightiest cause, what is wanted for it, and the city that is wanted. */
export function aimOf(s: Sim, k: Kingdom, o: Kingdom): { cause: CauseKey; goal: GoalKey; prize: City | null } {
  const cause = causesOf(s, k, o)[0]?.key ?? 'conquest';
  const holy = cause === 'faith' ? s.cities.get(s.faiths.of(s, k.id)?.city ?? 0) : null;
  // A holy city in foreign hands is worth more than a foreign crown on its knees.
  if (holy?.realm === o.id) return { cause, goal: 'land', prize: holy };
  const { goal } = causes[cause];
  const wanted = cause === 'kindred' ? kindredTown(s, k, o) : cause === 'port' ? portTown(k, o) : null;
  const prize = goal === 'land' ? (wanted ?? nearestCity(s, k, o)) : null;
  return { cause, goal: goal === 'land' && !prize ? 'tribute' : goal, prize };
}

/** A war nobody asked for, except a god: about the land that is nearest. */
export function divineAim(s: Sim, k: Kingdom, o: Kingdom): ReturnType<typeof aimOf> {
  const prize = nearestCity(s, k, o);
  return { cause: 'divine', goal: prize ? 'land' : 'tribute', prize };
}

/** The city of `o` that is easiest to reach from the land of `k`, on foot or else by sea; its capital only if there is no other. */
function nearestCity(s: Sim, k: Kingdom, o: Kingdom): City | null {
  let best = null as City | null;
  let least = Infinity;
  const consider = (c: City, way: number): void => {
    const d = way * (c.id === o.capital && o.cities.length > 1 ? 2 : 1);
    if (d >= least) return;
    least = d;
    best = c;
  };
  for (const c of o.cities) for (const own of k.cities) consider(c, s.routes.between(s, own, c));
  if (best) return best;
  for (const c of o.cities) {
    const lane = s.lanes.best(s, k, c.id);
    if (lane) consider(c, lengthOfLane(lane));
  }
  return best;
}

/** What a friend considers before drawing the sword for somebody else. Comes along from 0 on. */
export function weighCall(s: Sim, k: Kingdom, friend: Kingdom, foe: Kingdom, attack: boolean): Array<Reason<CallKey>> {
  const { call } = WAR;
  const list: Array<Reason<CallKey>> = [{ key: 'duty', points: call.base }];
  const add = (key: CallKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const bond = s.diplomacy.bond(k.id, friend.id);
  if (bond?.kind === RELATION.vassal) add(bond.lord === friend.id ? 'lord' : 'vassal', bond.lord === friend.id ? call.lord : call.vassal);
  if (bond?.kind === RELATION.crowns) add('crowns', call.lord * 2);
  if (s.coalitions.against(k.id, foe.id) && s.coalitions.against(friend.id, foe.id)) add('together', COALITION.call);
  add('opinion', opinionOf(s, k, friend) * call.opinion);
  add('foe', opinionOf(s, k, foe) * call.foe);
  add('trust', swayOf(k, 'trust') * call.trust);
  add('temper', swayOf(k, 'war') * call.war);
  add('weary', k.weary * call.weary);
  if (attack) add('attack', call.attack);
  const creed = s.faiths.of(s, k.id);
  if (creed && creed === s.faiths.of(s, friend.id) && creed !== s.faiths.of(s, foe.id)) add('faith', ALTAR.call);
  if (starves(k)) add('hunger', call.hunger);
  return list;
}
