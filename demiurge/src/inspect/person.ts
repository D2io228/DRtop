import { lettersRow } from './customs';
import { dikePlaceOf } from '../civ/Dikes';
import { ditchPlaceOf } from '../town/Waterworks';
import { waterThought } from './water';
import { ADULT, BIOMES, BREEDING, BUILDING, BUILDINGS, BURIAL, CROP, EXPAND, FIRE, FIRST_RACE, GOODS, isPerson, JOB, JOBS, RACES, STEP } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { foodOf, radiusOf, type City } from '../civ/City';
import { homeOf } from '../civ/Home';
import { nearestFlame } from '../civ/Quench';
import { STUDY } from '../civ/trades/scholar';
import { MARCH, PART } from '../civ/Raids';
import { findOf } from '../civ/trades/salvage';
import { TRAINING } from '../civ/trades/soldier';
import { likenessOf } from '../folk/Guise';
import { onRoad } from '../civ/trades/trader';
import { journey } from './journey';
import { ACTION, ACTION_KEYS, FLAG, NONE, STATE, STATE_KEYS, type Creatures } from '../sim/Creatures';
import { DREAD } from '../sim/Heat';
import { DEFS, MATURITY } from '../sim/Kinds';
import { STAND } from '../world/Building';
import { armySection, marching } from './army';
import { captiveSection } from './campaign';
import { weighLoyalty } from '../realm/Loyalty';
import { rulerOf } from '../realm/Rulers';
import { raves } from '../realm/Touched';
import { crownSection, titled } from './crown';
import { mission } from './relations';
import { memorySection, temperSection, wishSection } from './mind';
import { bodyRows, followActions, LEAST, OPTIONS, TOP_SCORE } from './creature';
import { cultureRow } from './culture';
import { faithRow } from './faith';
import { rite } from './rite';
import { deedSection, skillSection, teacherOf } from './deeds';
import { fateSection } from './fate';
import { familySections } from './family';
import { heroSection, madnessRows } from './hero';
import { birthRow, natureSection } from './nature';
import { illnessRows } from './plague';
import { sailorsThought } from './boat';
import { mountRows } from './transport';
import type { InspectorModel, InspectorRow } from './model';
import { fullName, nameById } from './names';
import { thingName } from './thing';
import { percent, tone, years } from './tile';

/** Body, thoughts and circumstances of one person. */
export function describePerson(s: Sim, i: number, following: boolean): InspectorModel {
  const { pool } = s.animals;
  const { key } = RACES[pool.species[i] - FIRST_RACE];
  const dead = pool.state[i] === STATE.dead;
  const young = pool.age[i] < ADULT[pool.species[i] - FIRST_RACE];
  const child = pool.age[i] < MATURITY[pool.species[i]];
  const female = (pool.flags[i] & FLAG.female) !== 0;
  const person = s.folk.of(s, i);
  const name = fullName(person);
  const stage = dead ? 'dead' : child ? 'young' : young ? 'youth' : pool.age[i] > pool.life[i] * BREEDING.tooOld ? 'old' : 'grown';
  return {
    key: `creature ${pool.handle(i)}`,
    title: !dead && pool.job[i] === JOB.ruler ? titled(pool.species[i] - FIRST_RACE, name, female) : pool.hero[i] !== 0 && person.title < 0 ? t('hero.title', { name }) : name,
    subtitle: t('inspect.person.subtitle', {
      race: t(`adjective.${key}`),
      sex: t(female ? (young ? 'sex.girl' : 'sex.woman') : young ? 'sex.boy' : 'sex.man'),
      stage: t(`stage.${stage}`),
    }),
    icon: key,
    likeness: likenessOf(s, person),
    sections: dead
      ? [{ label: t('inspect.life'), rows: [{ label: t('inspect.age'), value: years(pool.age[i]) }, ...lifeRows(s, i)] }, ...deedSection(person), natureSection(s, i), skillSection(person, -1, ''), ...familySections(s, person)]
      : [
          { label: t('inspect.body'), rows: [...bodyRows(s, i), ...illnessRows(s, i)] },
          ...crownSection(s, i),
          ...heroSection(s, i),
          ...armySection(s, i),
          ...captiveSection(s, i),
          ...fateSection(s, pool.x[i], pool.y[i], madnessRows(s, i)),
          { label: t('inspect.mind'), rows: mindRows(s, i) },
          wishSection(s, person),
          memorySection(s, person),
          ...deedSection(person),
          natureSection(s, i),
          temperSection(person),
          skillSection(person, pool.job[i], teacherOf(s, i, s.cities.get(pool.city[i]))),
          ...familySections(s, person),
          { label: t('inspect.life'), rows: [...mountRows(s, i), ...lifeRows(s, i)] },
        ],
    actions: followActions(following),
  };
}

/** What a person does, why, and what else crossed their mind. */
function mindRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const state = STATE_KEYS[pool.state[i]];
  const label = t('inspect.doing');
  if (state === 'swim' || state === 'airborne' || state === 'dizzy' || state === 'held' || state === 'buried') {
    return [{ label, value: t(`state.${state}`), why: t(`mind.${state}`) }];
  }
  const { mind } = s.people;
  mind.consider(s, i);
  const { scores } = mind;
  const order = ACTION_KEYS.map((_, a) => a).sort((a, b) => scores[b] - scores[a]);
  const { [i]: action } = pool.action;
  const busy = action === ACTION.slay ? 'doing.slay' : action === ACTION.quench ? 'action.quench' : action === ACTION.dig ? 'action.dig' : action === ACTION.protest && (state === 'wander' || state === 'work') ? 'doing.protest' : state !== 'wander' ? null : raves(pool, i, s.tick) ? 'doing.mad' : action === ACTION.errand ? 'doing.errand' : action === ACTION.raid ? 'doing.raid' : action === ACTION.march ? 'doing.march' : null;
  const doing = t(busy ?? `state.${state}`);
  const rows: InspectorRow[] = [{ label, value: doing, why: thought(s, i, pool.action[i]) }];
  for (const a of order.slice(0, OPTIONS)) {
    if (scores[a] < LEAST) continue;
    rows.push({ label: t(`action.${ACTION_KEYS[a]}`), value: scores[a].toFixed(2), bar: Math.min(1, scores[a] / TOP_SCORE), tone: 'plain', why: thought(s, i, a) });
  }
  return rows;
}

/** What somebody shouts on the plaza. */
function outrage(s: Sim, city: City): string {
  const realm = s.kingdoms.get(city.realm);
  if (!realm) return t('mind.wander');
  const [worst] = weighLoyalty(s, realm, city).sort((a, b) => a.points - b.points);
  const why = t(`shout.${worst.key}`);
  return realm.ruler && rulerOf(s, realm) >= 0 ? t('mind.protest', { why, ruler: titled(realm.race, nameById(s, realm.ruler.person, realm.ruler.name), realm.ruler.female) }) : t('mind.protest.nobody', { why });
}

/** The reason behind an action, in the words of the person. */
function thought(s: Sim, i: number, action: number): string {
  const { pool } = s.animals;
  const { lookout } = s.people.mind;
  const city = s.cities.get(pool.city[i]);
  const inside = pool.state[i] === STATE.indoors;
  const near = (d: number): number => Math.max(1, Math.round(d));
  const foe = (): string => foeName(pool, lookout.threat);
  if (raves(pool, i, s.tick) && action !== ACTION.flee) return t(action === ACTION.fight ? 'mind.mad.fight' : 'mind.mad');
  switch (action) {
    case ACTION.eat:
      if (city && onRoad(s, i, city) && pool.rations[i] > 0.2) return pool.state[i] === STATE.dine ? t('mind.snack.now') : t('mind.snack', { n: Math.round(pool.hunger[i] * 100) });
      if (city && foodOf(city) >= 1) return pool.state[i] === STATE.dine || inside ? t('mind.dine.now') : t('mind.dine', { n: Math.round(pool.hunger[i] * 100) });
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
      if (lookout.dragon === DREAD.quake) return t('mind.flee.quake');
      if (lookout.dragon === DREAD.lava) return t('mind.flee.lava', { n: near(lookout.fireAt) });
      if (lookout.dragon === DREAD.tornado) return t('mind.flee.tornado');
      if (lookout.dragon === DREAD.slide) return t('mind.flee.slide');
      if (lookout.dragon === DREAD.water) return waterThought(s, i);
      if (lookout.dragon !== 0) return t('mind.flee.dragon');
      if (lookout.fireAt <= FIRE.fearRadius) return t('mind.flee.fire', { n: near(lookout.fireAt) });
      if (lookout.threat !== NONE) return t('mind.flee.threat', { foe: foe(), n: near(lookout.threatAt) });
      return t('mind.flee.shock');
    case ACTION.work:
      return city ? task(s, i, city) : t('mind.work.none');
    case ACTION.talk:
      return pool.action[i] === ACTION.talk ? t('mind.talk.now') : t('mind.talk');
    case ACTION.raid:
      return march(s, i);
    case ACTION.march:
      return marching(s, i);
    case ACTION.protest:
      return city ? outrage(s, city) : t('mind.wander');
    case ACTION.slay:
      return t('mind.slay');
    case ACTION.hide:
      if (city && !s.sieges.of(city.id)) {
        if (s.blizzards.at(s, pool.x[i], pool.y[i]) > 0) return t(inside ? 'mind.hide.snow.now' : 'mind.hide.snow');
        return t(inside ? 'mind.hide.gale.now' : 'mind.hide.gale');
      }
      return inside ? t('mind.hide.now') : t('mind.hide', { city: city?.name ?? '' });
    case ACTION.ail:
      return t(inside ? 'mind.ail.now' : 'mind.ail');
    case ACTION.errand: {
      const held = pool.captive[i] !== 0 ? s.cities.get(s.captives.of(s, i)?.town ?? 0) : null;
      if (held) return t(Math.hypot(held.x - pool.x[i], held.y - pool.y[i]) > radiusOf(held) + 4 ? 'mind.captive.way' : 'mind.captive.works', { name: held.name });
      const errand = s.envoys.get(pool.errand[i]);
      return errand ? mission(errand) : t('mind.wander');
    }
    case ACTION.settle: {
      const trek = s.treks.get(pool.trek[i]);
      if (!trek) return t('mind.settle');
      const left = Math.hypot(trek.x - pool.x[i], trek.y - pool.y[i]);
      if (trek.flight) {
        const to = s.cities.get(trek.city);
        return to ? t('mind.flight.to', { city: to.name, n: near(left) }) : t('mind.flight');
      }
      return left < EXPAND.join ? t('mind.trek.there') : t('mind.trek', { n: near(left) });
    }
    case ACTION.dig: {
      const buried = s.slopes.burials.nearest(s, pool.x[i], pool.y[i]);
      if (!buried) return t('mind.dig.done');
      const far = Math.hypot(buried.x - pool.x[i], buried.y - pool.y[i]);
      return far < BURIAL.near ? t('mind.dig.now') : t('mind.dig', { n: near(far) });
    }
    case ACTION.quench: {
      const flame = city ? nearestFlame(s, i, city) : -1;
      if (flame < 0) return t('mind.quench.done');
      return t('mind.quench', { n: near(Math.hypot((flame % s.world.w) + 0.5 - pool.x[i], ((flame / s.world.w) | 0) + 0.5 - pool.y[i])) });
    }
    case ACTION.sleep:
      if (homeOf(s, i) && pool.state[i] !== STATE.sleep && !inside) return t('mind.home', { n: Math.round(pool.energy[i] * 100) });
      return pool.state[i] === STATE.sleep || inside ? t('mind.sleep.on') : t('mind.sleep', { n: Math.round(pool.energy[i] * 100) });
    case ACTION.follow:
      return lookout.companion === NONE ? t('mind.wander') : t('mind.follow', { n: near(lookout.companionAt) });
    default:
      return t('mind.wander');
  }
}

const ROUND_WORDS = ['', '.court', '.sits', '', '.listens'] as const;

/** What a working person has in hand right now. */
function task(s: Sim, i: number, city: City): string {
  const { pool } = s.animals;
  // Whatever their trade is by now: first they come home.
  if (pool.boat[i] !== 0) return sailorsThought(s, i) ?? t('mind.work.none');
  const good = (): string => t(`good.${GOODS[pool.carry[i]].key}`).toLowerCase();
  if (pool.action[i] !== ACTION.work) return t('mind.work.want', { city: city.name, jobs: t(`jobs.${JOBS[pool.job[i]]}`).toLowerCase() });
  if (pool.step[i] === STEP.haul) return t('mind.carry', { good: good() });
  if (pool.step[i] === STEP.none || pool.task[i] === JOB.none) return t('mind.work.none');
  switch (pool.task[i]) {
    case JOB.farmer:
      return t(s.world.crop[pool.spot[i]] >= CROP.ripe ? 'mind.work.farmer.reap' : 'mind.work.farmer.sow');
    case JOB.woodcutter:
      return t('mind.work.woodcutter');
    case JOB.builder: {
      if (ditchPlaceOf(s, i) >= 0) return t(s.waterworks.open(pool.city[i])?.kind === 'drain' ? 'mind.work.builder.drain' : 'mind.work.builder.canal');
      if (dikePlaceOf(s, i) >= 0) return t('mind.work.builder.dike');
      const b = s.world.buildings[pool.spot[i]];
      if (!b) return t('mind.work.none');
      if (pool.load[i] > 0) return t('mind.work.builder.fetch', { good: good() });
      return t(b.next >= 0 ? 'mind.work.builder.renew' : b.stand === STAND.whole ? 'mind.work.builder.mend' : 'mind.work.builder', { building: t(`building.${BUILDINGS[b.type].key}`).toLowerCase() });
    }
    case JOB.hunter: {
      const prey = pool.resolve(pool.target[i]);
      if (prey < 0 || pool.state[prey] === STATE.dead) return t('mind.work.hunter.carcass');
      return t('mind.work.hunter', { prey: t(`species.${DEFS[pool.species[prey]].key}`).toLowerCase() });
    }
    case JOB.fisher:
      return sailorsThought(s, i) ?? t('mind.work.fisher');
    case JOB.miner: {
      const b = s.world.buildings[pool.spot[i]];
      if (!b || b.type === BUILDING.quarry) return t('mind.work.miner');
      return t(pool.state[i] === STATE.indoors ? 'mind.work.miner.below' : 'mind.work.miner.way');
    }
    case JOB.smith:
      return t(pool.load[i] === 0 && pool.strokes[i] === 0 ? 'mind.work.smith.fetch' : 'mind.work.smith');
    case JOB.trader:
      return journey(s, i);
    case JOB.scholar: {
      const stage = pool.strokes[i];
      return t(stage === STUDY.out ? 'mind.work.scholar' : stage === STUDY.watch ? 'mind.work.scholar.watch' : stage === STUDY.back ? 'mind.work.scholar.back' : 'mind.work.scholar.write');
    }
    case JOB.priest:
      return rite(s, i, city);
    case JOB.ruler:
      return t(`mind.work.ruler${pool.spot[i] === 0 ? '.home' : ROUND_WORDS[pool.strokes[i]]}` as const);
    case JOB.soldier:
      return s.raids.under(city.id) ? t('mind.work.soldier.alarm', { city: city.name })
        : t(pool.spot[i] === TRAINING ? 'mind.work.soldier.train' : pool.strokes[i] > 0 ? 'mind.work.soldier.watch' : 'mind.work.soldier');
    default: {
      const find = findOf(s, i);
      return find >= 0 ? t('mind.work.salvage', { thing: thingName(s.things.pool, find) }) : t('mind.work.gatherer', { city: city.name });
    }
  }
}

/** Beasts by their name, people by what they are up to. */
function foeName(pool: Creatures, i: number): string {
  if (!isPerson(pool.species[i])) return t(`species.${DEFS[pool.species[i]].key}`).toLowerCase();
  return t(pool.raid[i] !== 0 ? 'foe.raider' : pool.job[i] === JOB.soldier ? 'foe.soldier' : 'foe.person');
}

/** Where a warrior stands on a raid. */
function march(s: Sim, i: number): string {
  const { pool } = s.animals;
  const raid = s.raids.get(pool.raid[i]);
  if (!raid) return t('mind.wander');
  const city = raid.toName;
  if (pool.strokes[i] === PART.back || raid.stage === MARCH.home) {
    if (pool.load[i] > 0) return t('mind.raid.back', { good: t(`good.${GOODS[pool.carry[i]].key}`).toLowerCase(), city });
    return t(raid.beaten ? 'mind.raid.beaten' : 'mind.raid.bare');
  }
  if (raid.stage === MARCH.gather) return t('mind.raid.gather', { city });
  if (raid.stage === MARCH.loot) return t('mind.raid.loot');
  const goal = s.cities.get(raid.to);
  return t(raid.debt ? 'mind.raid.debt' : 'mind.raid.out', { city, n: goal ? Math.round(Math.hypot(goal.x - pool.x[i], goal.y - pool.y[i])) : 0 });
}

/** Trade, load and home of somebody who lives in a settlement. */
function homeRows(s: Sim, i: number, city: City): InspectorRow[] {
  const { pool } = s.animals;
  const rows: InspectorRow[] = [{ label: t('inspect.person.job'), value: t(`job.${JOBS[pool.job[i]]}`) }];
  if (pool.load[i] >= 0.5) {
    rows.push({ label: t('inspect.person.carries'), value: t('inspect.person.load', { n: Math.round(pool.load[i]), good: t(`good.${GOODS[pool.carry[i]].key}`).toLowerCase() }) });
  }
  const house = homeOf(s, i);
  const bed = house ? t('inspect.person.lives.house', { building: t(`building.${BUILDINGS[house.type].key}`).toLowerCase() }) : t('inspect.person.lives.fire');
  rows.push({ label: t('inspect.people.home'), value: city.name, why: bed });
  const company = 1 - pool.lonely[i];
  rows.push({ label: t('inspect.social'), value: percent(company), bar: company, tone: tone(company) });
  return rows;
}

function lifeRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const city = s.cities.get(pool.city[i]);
  const trek = s.treks.get(pool.trek[i]);
  const rows: InspectorRow[] = city ? homeRows(s, i, city)
    : trek ? [{ label: t('inspect.trek.from'), value: trek.from, why: t('inspect.trek.why', { n: trek.people, food: Math.round(trek.food), wood: Math.round(trek.wood) }) }]
      : [{ label: t('inspect.people.home'), value: t('inspect.people.nomad'), why: t('inspect.people.nomad.why') }];
  rows.push(birthRow(s.folk.of(s, i)), ...cultureRow(s, s.folk.of(s, i).culture), ...faithRow(s, s.folk.of(s, i)), lettersRow(s.folk.of(s, i)));
  if (pool.kills[i] > 0) rows.push({ label: t('inspect.kills'), value: String(pool.kills[i]) });
  const tile = s.world.at(pool.x[i], pool.y[i]);
  if (tile >= 0) rows.push({ label: t('inspect.home'), value: t(`biome.${BIOMES[s.world.biome[tile]].key}`) });
  return rows;
}
