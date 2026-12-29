import { manner, mannerOf } from '../culture/Customs';
import { CLANS, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { ClanAimKey } from '../engine/config';
import { single, unite, wed, weighMatch } from '../folk/Couples';
import { related } from '../folk/Kin';
import { lives, slotOf, type Person } from '../folk/Person';
import { strike } from '../mind/Dealings';
import { STATE } from '../sim/Creatures';
import { WALK } from '../sim/Kinds';
import { go } from '../sim/Travel';
import { leansTo } from '../mind/Temper';
import { sumOf, type Reason } from '../realm/Opinions';
import { atFeud, type Clan, type Pact } from './Clan';

/** Dues of those who have plenty, and alms for those who have nothing. */
function share(s: Sim, clan: Clan, years: number): void {
  for (const f of s.clans.homesOf(clan)) {
    const spare = f.purse - CLANS.needs * f.members.length;
    if (spare > 0) {
      const dues = spare * CLANS.dues * years * manner(s, s.cities.get(clan.seat), 'kin');
      f.purse -= dues;
      clan.chest += dues;
    } else if (f.poor > 0.3 && clan.chest > CLANS.alms) {
      f.purse += CLANS.alms;
      clan.chest -= CLANS.alms;
    }
  }
}

/** Grown members of a clan who are around: slots in the pool. */
function* bodies(s: Sim, clan: Clan): Generator<{ i: number; p: Person }> {
  for (const f of s.clans.homesOf(clan)) {
    for (const id of f.members) {
      const p = s.folk.get(id);
      if (!p || !lives(p) || p.line !== clan.line || !s.families.grown(s, p)) continue;
      const i = slotOf(s, p);
      if (i >= 0) yield { i, p };
    }
  }
}

/** Two young people whose wedding would bind both names, the best match first; null = there are none. */
function couple(s: Sim, a: Clan, b: Clan): { i: number; j: number } | null {
  const free = (clan: Clan): Array<{ i: number; p: Person }> => [...bodies(s, clan)].filter(({ i }) => {
    const c = s.cities.get(s.animals.pool.city[i]);
    return c !== null && single(s, c, i);
  });
  const others = free(b);
  if (others.length === 0) return null;
  let best: { i: number; j: number } | null = null;
  let most = -Infinity;
  for (const { i, p } of free(a)) {
    for (const { i: j, p: o } of others) {
      if (p.female === o.female || p.race !== o.race || related(s, p, o)) continue;
      const points = sumOf(weighMatch(s, i, j, true));
      if (points <= most) continue;
      most = points;
      best = { i, j };
    }
  }
  return best;
}

interface Plan {
  readonly aim: ClanAimKey;
  readonly whom: number;
  readonly why: ReadonlyArray<Reason>;
}

/** What the head of a clan could be after, and why. */
export function plans(s: Sim, clan: Clan): Plan[] {
  const head = s.folk.get(clan.head);
  if (!head) return [];
  const [ambition, greed, courage, anger, heart] = [leansTo(head, 'ambition'), leansTo(head, 'greed'), leansTo(head, 'courage'), leansTo(head, 'aggression'), leansTo(head, 'empathy')];
  const list: Plan[] = [
    { aim: 'keep', whom: 0, why: [{ key: 'habit', points: 0.5 }] },
    { aim: 'wealth', whom: 0, why: [{ key: 'greed', points: greed }, { key: 'enterprise', points: leansTo(head, 'enterprise') }, { key: 'need', points: clan.wealth < clan.living * CLANS.needs ? 0.6 : 0.2 }] },
  ];
  if (clan.noble && !clan.crowned && clan.power >= CLANS.notable) {
    list.push({ aim: 'throne', whom: 0, why: [{ key: 'ambition', points: ambition * 2 }, { key: 'power', points: (clan.power - CLANS.notable) / 40 }] });
  }
  for (const other of s.clans.living()) {
    if (other === clan) continue;
    const pact = s.clans.pact(clan.id, other.id);
    if (!pact) continue;
    if (atFeud(pact)) {
      const tired = Math.max(0, pact.dead - CLANS.weary + 1) * 0.35 + ((s.tick - pact.feud) / TICKS_PER_YEAR) * 0.05;
      list.push(
        { aim: 'revenge', whom: other.id, why: [{ key: 'blood', points: 0.9 }, { key: 'anger', points: anger * 1.5 }, { key: 'courage', points: courage }, { key: 'tired', points: -tired }] },
        { aim: 'peace', whom: other.id, why: [{ key: 'heart', points: heart * 1.5 }, { key: 'tired', points: tired }, { key: 'weaker', points: Math.max(0, other.power - clan.power) / 50 }] },
      );
    } else if (pact.warmth < CLANS.feud) {
      // No blood yet: only a hot head would shed it first.
      list.push({ aim: 'revenge', whom: other.id, why: [{ key: 'insult', points: -pact.warmth / 90 }, { key: 'anger', points: anger * 2 }, { key: 'courage', points: courage }] });
    } else if (pact.warmth > CLANS.calm && pact.warmth < CLANS.allied && other.race === clan.race) {
      list.push({ aim: 'match', whom: other.id, why: [
        { key: 'ambition', points: ambition }, { key: 'theirs', points: other.power / 70 }, { key: 'liking', points: pact.warmth / 60 }, { key: 'rank', points: other.noble === clan.noble ? 0.1 : -0.2 },
      ] });
    }
  }
  return list;
}

/** They ask for a hand. A proud house may say no, and the other one does not forget it. */
function propose(s: Sim, clan: Clan, other: Clan, pact: Pact): void {
  const pair = couple(s, clan, other);
  if (!pair) return;
  const head = s.folk.get(other.head);
  const pride = (other.noble && !clan.noble ? 22 : 0) + (other.power - clan.power) * 0.3 - (head ? leansTo(head, 'empathy') * 20 : 0);
  if (pact.warmth + 8 < pride) {
    s.clans.root(s, clan, other, 'refusal');
    return;
  }
  s.clans.count.matches++;
  wed(s, pair.i, pair.j, 'house', weighMatch(s, pair.i, pair.j, true), true);
  if (s.animals.pool.city[pair.i] !== s.animals.pool.city[pair.j]) unite(s, pair.i, pair.j);
}

/** The hottest head of the clan goes for the first of the others who comes near. */
function avenge(s: Sim, clan: Clan, other: Clan): void {
  const { pool } = s.animals;
  let best: { i: number; j: number; a: Person; b: Person } | null = null;
  let most = 0.15;
  for (const { i, p: a } of bodies(s, clan)) {
    if (pool.army[i] !== 0 || pool.boat[i] !== 0) continue;
    const heat = leansTo(a, 'aggression') + leansTo(a, 'loyalty') * 0.5 + leansTo(a, 'courage') * 0.5 + 0.4;
    if (heat <= most) continue;
    for (const { i: j, p: b } of bodies(s, other)) {
      if (pool.army[j] !== 0 || pool.boat[j] !== 0 || Math.hypot(pool.x[i] - pool.x[j], pool.y[i] - pool.y[j]) > CLANS.near) continue;
      most = heat;
      best = { i, j, a, b };
      break;
    }
  }
  if (best && s.rng.chance(CLANS.strikes)) s.clans.hunts.push({ by: best.a.id, prey: best.b.id, until: s.tick + CLANS.hunt });
}

/** Those who look for somebody: they walk over, and raise their hand when they stand before them. */
export function hunt(s: Sim): void {
  const { hunts } = s.clans;
  const { pool } = s.animals;
  for (let n = hunts.length - 1; n >= 0; n--) {
    const [a, b] = [s.folk.get(hunts[n].by), s.folk.get(hunts[n].prey)];
    const [i, j] = [slotOf(s, a), slotOf(s, b)];
    if (!a || !b || i < 0 || j < 0 || s.tick > hunts[n].until || pool.army[i] !== 0 || pool.boat[j] !== 0) {
      hunts.splice(n, 1);
      continue;
    }
    if (pool.inside[j] !== 0) continue;
    if (Math.hypot(pool.x[i] - pool.x[j], pool.y[i] - pool.y[j]) < CLANS.arm) {
      hunts.splice(n, 1);
      strike(s, i, j, a, b);
    } else if (pool.state[i] === STATE.wander) go(s, i, pool.x[j], pool.y[j], WALK[pool.species[i]] * 1.7, CLANS.every);
  }
}

/** Half a year in the life of a clan: money goes around, and its head does something for what they are after. */
export function act(s: Sim, clan: Clan, years: number): void {
  share(s, clan, years);
  let best: Plan | null = null;
  let most = -Infinity;
  for (const plan of plans(s, clan)) {
    // Nobody changes their mind every year.
    const points = sumOf(plan.why) + (plan.aim === clan.aim && plan.whom === clan.whom ? 0.15 : 0);
    if (points <= most) continue;
    most = points;
    best = plan;
  }
  if (!best) return;
  clan.aim = best.aim;
  clan.whom = best.whom;
  clan.why = best.why.filter(({ points }) => Math.abs(points) >= 0.05);
  const other = s.clans.get(clan.whom);
  const pact = other ? s.clans.pact(clan.id, other.id) : null;
  if (!other || other.ended >= 0 || !pact) return;
  if (clan.aim === 'match') propose(s, clan, other, pact);
  else if (clan.aim === 'revenge') avenge(s, clan, other);
  else if (clan.aim === 'peace') offer(s, clan, other, pact);
}

/** Gold for blood: whoever wants peace has to pay for it, and the others have to take it. */
function offer(s: Sim, clan: Clan, other: Clan, pact: Pact): void {
  const head = s.folk.get(other.head);
  const gold = clan.chest * CLANS.wergild;
  const stubborn = 0.5 / (head ? mannerOf(s, head, 'gold') : 1) + (head ? leansTo(head, 'aggression') - leansTo(head, 'greed') * 0.5 : 0) - gold / 60 - pact.dead * 0.1;
  if (s.rng.float() < stubborn) return;
  clan.chest -= gold;
  other.chest += gold;
  s.clans.root(s, clan, other, 'gift');
  s.clans.settle(s, clan, other, pact, 'gold');
}
