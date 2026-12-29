import { FEAT, FEATS, FEATS_MOST, FAME, isPerson, JOB, type FeatKey, type FameKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { DEFS } from '../sim/Kinds';
import type { Deed, Person } from './Person';
import { blame } from '../mind/Recall';
import { entitle } from './Titles';

/** The renown a deed has brought. */
export const worth = ({ key, n }: Deed): number => FEATS[key].points * n;

/** Somebody has done something others will talk about. `about` = who, what or where: a name, or the key of a trade, an age or a building. */
export function honor(s: Sim, p: Person, key: FeatKey, about = ''): void {
  const number = FEAT[key];
  const known = p.deeds.find((deed) => deed.key === number && deed.about === about);
  if (known) {
    known.n++;
    known.last = s.tick;
  } else {
    if (p.deeds.length >= FEATS_MOST) {
      let least = 0;
      for (let n = 1; n < p.deeds.length; n++) if (worth(p.deeds[n]) < worth(p.deeds[least])) least = n;
      p.deeds.splice(least, 1);
    }
    p.deeds.push({ key: number, about, n: 1, first: s.tick, last: s.tick });
  }
  p.renown += FEATS[number].points;
  entitle(s, p);
}

/** The same for whoever has this body. */
export const honorBody = (s: Sim, i: number, key: FeatKey, about = ''): void => honor(s, s.folk.of(s, i), key, about);

export function fameOf({ renown }: Person): FameKey {
  let best: FameKey = FAME[0].key;
  for (const { key, from } of FAME) if (renown >= from) best = key;
  return best;
}

/** The last blow has fallen. Enemies count, beasts that hunt people, and those whose end is told for years. */
export function felled(s: Sim, i: number, foe: number): void {
  const { pool } = s.animals;
  const { key } = DEFS[pool.species[foe]];
  if (key === 'wolf' || key === 'bear') return honorBody(s, i, 'beast', key);
  if (key === 'undead') {
    const after = s.folk.get(pool.who[foe])?.after;
    if (after) after.by = pool.who[i];
    return honorBody(s, i, 'undead');
  }
  if (!isPerson(pool.species[foe])) return;
  honorBody(s, i, 'foe');
  if (isPerson(pool.species[i])) blame(s, s.folk.of(s, foe), s.folk.of(s, i));
  if (pool.job[foe] === JOB.ruler || pool.hero[foe] !== 0) honorBody(s, i, 'champion', s.folk.of(s, foe).name);
}
