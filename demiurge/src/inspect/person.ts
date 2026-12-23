import { BIOMES, BREEDING, FIRE, FIRST_RACE, RACES } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { personName } from '../civ/Naming';
import { ACTION, ACTION_KEYS, FLAG, NONE, STATE, STATE_KEYS } from '../sim/Creatures';
import { DEFS, MATURITY } from '../sim/Kinds';
import { bodyRows, followActions, LEAST, OPTIONS, TOP_SCORE } from './creature';
import type { InspectorModel, InspectorRow } from './model';
import { years } from './tile';

/** Body, thoughts and circumstances of one person. */
export function describePerson(s: Sim, i: number, following: boolean): InspectorModel {
  const { pool } = s.animals;
  const { key } = RACES[pool.species[i] - FIRST_RACE];
  const dead = pool.state[i] === STATE.dead;
  const young = pool.age[i] < MATURITY[pool.species[i]];
  const female = (pool.flags[i] & FLAG.female) !== 0;
  const stage = dead ? 'dead' : young ? 'young' : pool.age[i] > pool.life[i] * BREEDING.tooOld ? 'old' : 'grown';
  return {
    key: `creature ${pool.handle(i)}`,
    title: personName(s, i),
    subtitle: t('inspect.person.subtitle', {
      race: t(`adjective.${key}`),
      sex: t(female ? (young ? 'sex.girl' : 'sex.woman') : young ? 'sex.boy' : 'sex.man'),
      stage: t(`stage.${stage}`),
    }),
    icon: key,
    sections: dead
      ? [{ label: t('inspect.life'), rows: [{ label: t('inspect.age'), value: years(pool.age[i]) }, ...lifeRows(s, i)] }]
      : [
          { label: t('inspect.body'), rows: bodyRows(s, i) },
          { label: t('inspect.mind'), rows: mindRows(s, i) },
          { label: t('inspect.life'), rows: lifeRows(s, i) },
        ],
    actions: followActions(following),
  };
}

/** What a person does, why, and what else crossed their mind. */
function mindRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const state = STATE_KEYS[pool.state[i]];
  const label = t('inspect.doing');
  if (state === 'swim' || state === 'airborne' || state === 'dizzy' || state === 'held') {
    return [{ label, value: t(`state.${state}`), why: t(`mind.${state}`) }];
  }
  const { mind } = s.people;
  mind.consider(s, i);
  const { scores } = mind;
  const order = ACTION_KEYS.map((_, a) => a).sort((a, b) => scores[b] - scores[a]);
  const rows: InspectorRow[] = [{ label, value: t(`state.${state}`), why: thought(s, i, pool.action[i]) }];
  for (const a of order.slice(0, OPTIONS)) {
    if (scores[a] < LEAST) continue;
    rows.push({ label: t(`action.${ACTION_KEYS[a]}`), value: scores[a].toFixed(2), bar: Math.min(1, scores[a] / TOP_SCORE), tone: 'plain', why: thought(s, i, a) });
  }
  return rows;
}

/** The reason behind an action, in the words of the person. */
function thought(s: Sim, i: number, action: number): string {
  const { pool } = s.animals;
  const { lookout } = s.people.mind;
  const near = (d: number): number => Math.max(1, Math.round(d));
  const foe = (): string => t(`species.${DEFS[pool.species[lookout.threat]].key}`).toLowerCase();
  switch (action) {
    case ACTION.eat:
      return pool.state[i] === STATE.eat ? t('mind.eat.now') : t('mind.eat', { n: Math.round(pool.hunger[i] * 100) });
    case ACTION.fight: {
      if (lookout.threat === NONE) return t('mind.fight.none');
      const n = near(lookout.threatAt);
      if (lookout.friends === 0) return t('mind.fight.alone', { foe: foe(), n });
      const friends = lookout.friends === 1 ? t('mind.friend') : t('mind.friends', { n: lookout.friends });
      return t('mind.fight', { foe: foe(), n, friends });
    }
    case ACTION.flee:
      if ((pool.flags[i] & FLAG.burning) !== 0) return t('mind.flee.burning');
      if (lookout.fireAt <= FIRE.fearRadius) return t('mind.flee.fire', { n: near(lookout.fireAt) });
      if (lookout.threat !== NONE) return t('mind.flee.threat', { foe: foe(), n: near(lookout.threatAt) });
      return t('mind.flee.shock');
    case ACTION.sleep:
      return pool.state[i] === STATE.sleep ? t('mind.sleep.on') : t('mind.sleep', { n: Math.round(pool.energy[i] * 100) });
    case ACTION.follow:
      return lookout.companion === NONE ? t('mind.wander') : t('mind.follow', { n: near(lookout.companionAt) });
    default:
      return t('mind.wander');
  }
}

function lifeRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const rows: InspectorRow[] = [{ label: t('inspect.people.home'), value: t('inspect.people.nomad'), why: t('inspect.people.nomad.why') }];
  if (pool.kills[i] > 0) rows.push({ label: t('inspect.kills'), value: String(pool.kills[i]) });
  const tile = s.world.at(pool.x[i], pool.y[i]);
  if (tile >= 0) rows.push({ label: t('inspect.home'), value: t(`biome.${BIOMES[s.world.biome[tile]].key}`) });
  return rows;
}
