import { BIOMES, BREEDING, FIRE, SPECIE, SPECIES } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { NICKNAMES } from '../engine/strings/nicknames';
import { ACTION, ACTION_KEYS, FLAG, NONE, STATE, STATE_KEYS } from '../sim/Creatures';
import { DREAD } from '../sim/Heat';
import { DEFS, MATURITY, SWIMS } from '../sim/Kinds';
import { IS_PREDATOR } from '../sim/Senses';
import { fateSection } from './fate';
import type { InspectorModel, InspectorRow } from './model';
import { percent, tone, years } from './tile';

/** Alternatives shown, and the smallest score worth mentioning. */
export const OPTIONS = 3;
export const LEAST = 0.02;
/** The highest score a decision can reach; bars are drawn against it. */
export const TOP_SCORE = 1.7;

/** The same animal always has the same name. */
export function nickname(s: Sim, handle: number): string {
  return NICKNAMES[hash2(handle & 0xffff, handle >>> 16, s.world.params.seed.value) % NICKNAMES.length];
}

/** Body, thoughts and circumstances of one animal. */
export function describeCreature(s: Sim, i: number, following: boolean): InspectorModel {
  const { pool } = s.animals;
  const species = pool.species[i];
  const { key } = SPECIES[species];
  const handle = pool.handle(i);
  const dead = pool.state[i] === STATE.dead;
  const name = nickname(s, handle);
  return {
    key: `creature ${handle}`,
    title: name,
    subtitle: t('inspect.creature.subtitle', {
      sex: t((pool.flags[i] & FLAG.female) !== 0 ? 'sex.female' : 'sex.male'),
      species: t(`species.${key}`).toLowerCase(),
      stage: t(`stage.${dead ? 'dead' : lifeStage(s, i)}`),
    }),
    icon: key,
    sections: dead
      ? [{ label: t('inspect.body'), rows: remains(s, i) }, { label: t('inspect.life'), rows: lifeRows(s, i) }]
      : [
          { label: t('inspect.body'), rows: bodyRows(s, i) },
          ...fateSection(s, pool.x[i], pool.y[i]),
          { label: t('inspect.mind'), rows: mindRows(s, i) },
          { label: t('inspect.life'), rows: lifeRows(s, i) },
        ],
    actions: followActions(following),
  };
}

/** What can be done about anything that walks. */
export const followActions = (following: boolean): InspectorModel['actions'] => [
  following
    ? { id: 'follow', labelKey: 'inspect.unfollow', descKey: 'inspect.follow.desc', active: true }
    : { id: 'follow', labelKey: 'inspect.follow', descKey: 'inspect.follow.desc' },
  { id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' },
];

function lifeStage(s: Sim, i: number): 'young' | 'grown' | 'old' {
  const { pool } = s.animals;
  if (pool.age[i] < MATURITY[pool.species[i]]) return 'young';
  return pool.age[i] > pool.life[i] * BREEDING.tooOld ? 'old' : 'grown';
}

function remains(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const left = Math.min(1, pool.food[i] / DEFS[pool.species[i]].meat);
  return [
    { label: t('inspect.remains'), value: percent(left), bar: left, tone: 'plain', why: t('inspect.remains.why') },
    { label: t('inspect.age'), value: years(pool.age[i]) },
  ];
}

export function bodyRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const health = Math.max(0, pool.health[i]);
  const frost = pool.state[i] === STATE.indoors ? 0 : s.blizzards.at(s, pool.x[i], pool.y[i]);
  return [
    { label: t('inspect.health'), value: percent(health), bar: health, tone: tone(health), ...(frost > 0 ? { why: t('inspect.health.blizzard') } : {}) },
    { label: t('inspect.hunger'), value: percent(pool.hunger[i]), bar: pool.hunger[i], tone: tone(1 - pool.hunger[i]) },
    { label: t('inspect.energy'), value: percent(pool.energy[i]), bar: pool.energy[i], tone: tone(pool.energy[i]) },
    { label: t('inspect.age'), value: years(pool.age[i]), why: t('inspect.age.why', { n: Math.round(pool.life[i]) }) },
  ];
}

/** What it does, why, and what else it thought of. */
function mindRows(s: Sim, i: number): InspectorRow[] {
  const { pool, brain } = s.animals;
  const state = STATE_KEYS[pool.state[i]];
  const label = t('inspect.doing');
  if (state === 'swim' || state === 'airborne' || state === 'dizzy' || state === 'held' || state === 'buried') {
    return [{ label, value: t(`state.${state}`), why: t(`thought.${state}`) }];
  }
  brain.consider(s, i);
  const { scores } = brain;
  const order = ACTION_KEYS.map((_, a) => a).sort((a, b) => scores[b] - scores[a]);
  const rows: InspectorRow[] = [{ label, value: t(`state.${state}`), why: thought(s, i, pool.action[i]) }];
  for (const a of order.slice(0, OPTIONS)) {
    if (scores[a] < LEAST) continue;
    rows.push({ label: t(`action.${ACTION_KEYS[a]}`), value: scores[a].toFixed(2), bar: Math.min(1, scores[a] / TOP_SCORE), tone: 'plain', why: thought(s, i, a) });
  }
  return rows;
}

/** The reason behind an action, from what it senses right now. */
function thought(s: Sim, i: number, action: number): string {
  const { pool, brain } = s.animals;
  const { senses } = brain;
  const near = (d: number): number => Math.max(1, Math.round(d));
  const kind = (slot: number): string => t(`species.${DEFS[pool.species[slot]].key}`).toLowerCase();
  switch (action) {
    case ACTION.graze:
      return t('thought.graze', { n: Math.round(pool.hunger[i] * 100) });
    case ACTION.scavenge:
      return senses.carcass === NONE ? t('thought.graze', { n: Math.round(pool.hunger[i] * 100) }) : t('thought.scavenge', { n: near(senses.carcassAt) });
    case ACTION.hunt:
      if (pool.resolve(pool.target[i]) >= 0 && pool.action[i] === ACTION.hunt) return t('thought.hunt.chase');
      return senses.prey === NONE ? t('thought.hunt.none') : t('thought.hunt.prey', { prey: kind(senses.prey), n: near(senses.preyAt) });
    case ACTION.flee:
      if ((pool.flags[i] & FLAG.burning) !== 0) return t('thought.flee.burning');
      if (senses.dragon === DREAD.quake) return t('thought.flee.quake');
      if (senses.dragon === DREAD.lava) return t('thought.flee.lava', { n: near(senses.fireAt) });
      if (senses.dragon === DREAD.tornado) return t('thought.flee.tornado');
      if (senses.dragon === DREAD.slide) return t('thought.flee.slide');
      if (senses.dragon === DREAD.water) return t('thought.flee.water');
      if (senses.dragon !== 0) return t('thought.flee.dragon');
      if (senses.fireAt <= FIRE.fearRadius) return t('thought.flee.fire', { n: near(senses.fireAt) });
      if (senses.threat !== NONE) return t('thought.flee.threat', { hunter: kind(senses.threat), n: near(senses.threatAt) });
      return t(senses.alarm === NONE ? 'thought.flee.shock' : 'thought.flee.alarm');
    case ACTION.sleep:
      return pool.state[i] === STATE.sleep ? t('thought.sleep.on') : t('thought.sleep', { n: Math.round(pool.energy[i] * 100) });
    case ACTION.hibernate:
      return t('thought.hibernate');
    case ACTION.mate:
      return t(senses.partner !== NONE || pool.resolve(pool.mate[i]) >= 0 ? 'thought.mate.found' : 'thought.mate.search');
    case ACTION.follow:
      return t(pool.age[i] < MATURITY[pool.species[i]] && pool.resolve(pool.mother[i]) >= 0 ? 'thought.follow.mother' : 'thought.follow.group');
    default:
      return t('thought.wander');
  }
}

function lifeRows(s: Sim, i: number): InspectorRow[] {
  const { pool, groups } = s.animals;
  const rows: InspectorRow[] = [];
  const species = pool.species[i];
  const size = pool.group[i] === 0 ? 1 : groups.size[pool.group[i]];
  if (pool.state[i] !== STATE.dead && DEFS[species].social > 0) {
    const kind = SWIMS[species] === 1 ? 'shoal' : species === SPECIE.wolf ? 'pack' : 'herd';
    rows.push({ label: t('inspect.group'), value: size < 2 ? t('inspect.group.alone') : t(`inspect.group.${kind}`, { n: size }) });
  }
  if (IS_PREDATOR[species] === 1) rows.push({ label: t('inspect.kills'), value: String(pool.kills[i]) });
  const tile = s.world.at(pool.x[i], pool.y[i]);
  if (tile >= 0) rows.push({ label: t('inspect.home'), value: t(`biome.${BIOMES[s.world.biome[tile]].key}`) });
  return rows;
}
