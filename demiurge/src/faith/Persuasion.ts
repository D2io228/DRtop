import { creedDef } from './Kinds';
import { CULTURE, FIRST_RACE, JOB, RELATION, SCHISM, SERMON, TENET, TICKS_PER_YEAR, TRAITS, type TraitKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { leanOf } from '../culture/Culture';
import { spouseOf } from '../folk/Kin';
import { lives, type Person } from '../folk/Person';
import { levelOf } from '../folk/Skill';
import type { Reason } from '../realm/Opinions';
import { teaches, type Faith } from './Faith';

export type SermonKey = 'kind' | 'word' | 'skill' | 'charm' | 'prophet' | 'tenet' | 'settled' | 'waiting' | 'faithful' | 'doubting' | 'family' | 'town' | 'crown' | 'against' | 'foreign' | 'aloof' | 'purity' | 'duty';
export type SchismKey = 'kind' | 'time' | 'distance' | 'crown' | 'war' | 'culture' | 'people' | 'large' | 'priest' | 'realm' | 'prophet';

export const isA = (p: Person, key: TraitKey): boolean => p.traits.some((trait) => TRAITS[trait].key === key);

/** Everything that opens the heart of a listener, or closes it, in percent. `i` preaches, `j` listens, in the city `c`. */
export function weighSermon(s: Sim, faith: Faith, i: number, j: number, c: City): Array<Reason<SermonKey>> {
  const list: Array<Reason<SermonKey>> = [{ key: 'word', points: SERMON.base }];
  const add = (key: SermonKey, points: number): void => {
    if (Math.abs(points) >= 0.1) list.push({ key, points });
  };
  const [speaker, p] = [s.folk.of(s, i), s.folk.of(s, j)];
  add('skill', levelOf(s, i, JOB.priest) * SERMON.skill);
  if (isA(speaker, 'charismatic')) add('charm', SERMON.charm);
  if (faith.prophet === speaker.id) add('prophet', SERMON.prophet);
  if (teaches(faith, 'word')) add('tenet', TENET.word.sermon);
  add('kind', creedDef(faith).sermon);
  const theirs = s.faiths.get(p.faith);
  if (theirs) {
    add('settled', SERMON.settled);
    if (isA(p, 'pious')) add('faithful', SERMON.pious[1]);
    if (isA(p, 'doubting')) add('doubting', SERMON.doubting[1]);
    if (s.animals.pool.job[j] === JOB.ruler && c.faith === theirs.id) add('duty', SERMON.duty);
    if (teaches(theirs, 'purity')) add('purity', TENET.purity.stays);
  } else {
    if (isA(p, 'pious')) add('waiting', SERMON.pious[0]);
    if (isA(p, 'doubting')) add('doubting', SERMON.doubting[0]);
  }
  if (spouseOf(s, p)?.faith === faith.id) add('family', SERMON.family);
  add('town', ((c.creeds.get(faith.id) ?? 0) / Math.max(1, c.members.length)) * SERMON.town);
  const crown = s.faiths.of(s, c.realm);
  if (crown === faith) add('crown', SERMON.crown);
  else if (crown) add('against', SERMON.against);
  if (p.race !== faith.race) add('foreign', SERMON.foreign);
  add('aloof', Math.max(0, leanOf(s.cultures.get(p.culture), 'isolationist')) * SERMON.aloof);
  return list;
}

/** Points per year with which the believers of a city grow away from the others, or closer to them. */
export function weighSchism(s: Sim, faith: Faith, c: City): Array<Reason<SchismKey>> {
  const list: Array<Reason<SchismKey>> = [{ key: 'time', points: SCHISM.time }];
  const add = (key: SchismKey, points: number): void => {
    if (Math.abs(points) >= 0.05) list.push({ key, points });
  };
  add('kind', creedDef(faith).schism);
  const [free, each, most] = SCHISM.distance;
  add('distance', Math.min(most, Math.max(0, Math.hypot(faith.x - c.x, faith.y - c.y) - free) * each));
  const holy = s.cities.get(faith.city);
  if (holy) {
    if (holy.realm === c.realm) add('realm', SCHISM.realm);
    else {
      add('crown', SCHISM.crown);
      if (s.diplomacy.relation(c.realm, holy.realm) === RELATION.war) add('war', SCHISM.war);
    }
  }
  if (c.race !== faith.race) add('people', SCHISM.people);
  else if (c.culture !== faith.culture) add('culture', SCHISM.culture);
  const [from, per, top] = SCHISM.large;
  add('large', Math.min(top, Math.max(0, faith.cities - from) * per));
  if (c.jobs[JOB.priest] > 0) add('priest', SCHISM.priest);
  const prophet = s.folk.get(faith.prophet);
  if (prophet && lives(prophet)) add('prophet', SCHISM.prophet);
  return list;
}

/** The one in a city who might hear a voice: pious, with a winning way, and not too old to walk. Returns the slot, or -1. */
export function chosenIn(s: Sim, c: City, ages: readonly [number, number], faith: number): number {
  const { pool } = s.animals;
  let best = -1;
  let most = 0;
  for (const i of c.members) {
    const p = s.folk.of(s, i);
    if (pool.species[i] !== FIRST_RACE + c.race || pool.age[i] < ages[0] || pool.age[i] > pool.life[i] * ages[1] || p.faith !== faith || !free(s, i) || isA(p, 'doubting') || s.faiths.isProphet(p)) continue;
    const points = 1 + (isA(p, 'pious') ? 4 : 0) + (isA(p, 'charismatic') ? 3 : 0) + (isA(p, 'ambitious') ? 1 : 0) + (isA(p, 'clever') ? 1 : 0) + levelOf(s, i, JOB.priest) * 4 + (p.id % 7) * 0.1;
    if (points <= most) continue;
    most = points;
    best = i;
  }
  return best;
}

/** Nobody who rules, marches, fights or carries word for somebody else. */
export const free = (s: Sim, i: number): boolean => {
  const { job, hero, raid, army, errand, trek } = s.animals.pool;
  return job[i] !== JOB.ruler && hero[i] === 0 && raid[i] === 0 && army[i] === 0 && errand[i] === 0 && trek[i] === 0;
};

/** Years until a city breaks with its faith if nothing changes; Infinity = it does not. */
export function yearsToSchism(pace: number, strain: number): number {
  return pace <= 0.05 ? Infinity : (100 - strain) / pace;
}

/** Share of a year between two looks. */
export const PART_OF_YEAR = CULTURE.every / TICKS_PER_YEAR;
