import { BOAT, BOAT_DEFS, BOAT_HARM, GOOD } from '../engine/config';
import type { City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { AFLOAT, ORDER } from '../sea/Fleet';
import { threatAt } from '../sea/Harm';
import { threatened } from '../sea/Waters';
import { LEG } from '../war/Voyage';
import { boatName, type Doing } from './boat';
import type { InspectorRow } from './model';

const isWarship = (kind: number): boolean => kind === BOAT.warship;

/** Why a ship of war lies at anchor. */
function idle(s: Sim, b: number, city: City | null): string {
  const { fleet, harbors, ways } = s.boats;
  if (!city) return t('boat.moored.nobody');
  if (s.sieges.of(city.id)) return t('boat.moored.siege');
  if (fleet.health[b] < BOAT_HARM.worn) return t('boat.moored.worn');
  if (!isWarship(fleet.kind[b])) {
    const army = s.armies.get(fleet.army[b]);
    return army ? t('boat.moored.claimed', { goal: army.goalName }) : t('boat.moored.army');
  }
  if (s.diplomacy.wars(city.realm) === 0) return t('boat.moored.peace');
  if (threatAt(s, fleet.x[b], fleet.y[b]) > BOAT_HARM.rough) return t('boat.moored.storm');
  const harbor = harbors.of(s, fleet.dock[b]);
  return t(harbor && threatened(s, city.realm, ways.bodyOf(harbor.gate)) ? 'boat.moored.hands' : 'boat.moored.war');
}

/** What a warship or a transport is doing, and why; null = like every other boat. */
export function shipDoing(s: Sim, b: number, city: City | null): Doing | null {
  const { fleet } = s.boats;
  const kind = fleet.kind[b];
  if (kind < BOAT.warship) return null;
  const state = fleet.state[b];
  const army = s.armies.get(fleet.army[b]);
  const voyage = army?.voyage ?? null;
  const { work } = BOAT_DEFS[kind];
  if (state === AFLOAT.slip) return { value: t('boat.doing.slip'), why: t('boat.slip.war', { n: Math.round(fleet.work[b] * work), all: work }) };
  if (state === AFLOAT.moored) return { value: t('boat.doing.moored'), why: idle(s, b, city) };
  if (state === AFLOAT.boarding) return { value: t(isWarship(kind) ? 'boat.doing.boarding' : 'boat.doing.embark'), why: army && !isWarship(kind) ? t('boat.doing.carry.why', { n: fleet.crew[b], name: army.name }) : undefined };
  if (state !== AFLOAT.sail && state !== AFLOAT.work) return null;
  if (fleet.order[b] === ORDER.beach) return null;
  if (fleet.order[b] === ORDER.home) {
    const hurt = fleet.health[b] < BOAT_HARM.retreat || fleet.burning[b] !== 0;
    return { value: t('boat.doing.home'), why: t(hurt ? 'boat.home.hurt' : isWarship(kind) ? 'boat.home.war' : 'boat.home.army') };
  }
  if (!isWarship(kind)) {
    if (!army || !voyage) return null;
    const words = { goal: army.goalName, name: army.name, n: fleet.crew[b] };
    if (voyage.leg === LEG.sail) return { value: t('boat.doing.carry', words), why: t('boat.doing.carry.why', words) };
    if (voyage.leg === LEG.land) return { value: t('boat.doing.land') };
    return { value: t('boat.doing.beached'), why: t('boat.doing.beached.why', words) };
  }
  const foe = fleet.resolve(fleet.foe[b]);
  if (foe >= 0) return { value: t('boat.doing.chase', { boat: boatName(fleet.race[foe], fleet.seed[foe]) }), why: t('boat.doing.chase.why') };
  if (army && voyage) return { value: t('boat.doing.escort'), why: t('boat.doing.escort.why', { goal: army.goalName }) };
  return { value: t('boat.doing.guard'), why: city ? t('boat.doing.guard.why', { city: city.name }) : undefined };
}

/** What a boat has done in its life, by its kind. */
export function deedsRow(kind: number, n: number): InspectorRow {
  const value = String(Math.round(n));
  if (kind === BOAT.warship) return { label: t('inspect.boat.sunk'), value, why: n > 0 ? t('inspect.boat.sunk.why') : undefined };
  return { label: t(kind === BOAT.transport ? 'inspect.boat.landed' : kind === BOAT.trader ? 'ship.brought' : 'inspect.boat.brought'), value };
}

/** What the crew of a warship has in mind. */
export function warCrewsThought(s: Sim, b: number): string {
  const { fleet } = s.boats;
  if (fleet.state[b] <= AFLOAT.boarding) return t('mind.boat.ready');
  if (fleet.order[b] === ORDER.beach) return t('mind.boat.beach');
  if (fleet.order[b] === ORDER.home) return t('mind.navy.home');
  if (fleet.resolve(fleet.foe[b]) >= 0) return t('mind.navy.fight');
  return t(fleet.army[b] !== 0 ? 'mind.navy.escort' : 'mind.navy.guard');
}

/** Ships of war of a city, and what its shipyard is waiting for; nothing for those who have none. */
export function navyRow(s: Sim, c: City): InspectorRow[] {
  const { fleet } = s.boats;
  let [warships, transports, slip] = [0, 0, false];
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || fleet.city[b] !== c.id || fleet.kind[b] < BOAT.warship || fleet.state[b] === AFLOAT.sink) continue;
    if (fleet.state[b] <= AFLOAT.launch) slip = true;
    else if (isWarship(fleet.kind[b])) warships++;
    else transports++;
  }
  const want = s.navy.wants.get(c.realm);
  const goal = want?.port === c.id ? s.cities.get(want.goal) : null;
  const wood = s.navy.woodFor(c.id);
  if (warships + transports === 0 && !slip && !goal && wood === 0) return [];
  const why = [
    goal && want ? t('inspect.city.navy.want', { n: want.boats, have: s.navy.transports(s, want.dock).length, goal: goal.name }) : '',
    slip ? t('inspect.city.boats.slip') : wood > 0 ? t('inspect.city.navy.wood', { have: Math.round(c.stock[GOOD.wood]), n: wood }) : '',
  ].filter((line) => line !== '').join(' ');
  return [{ label: t('inspect.city.navy'), value: t('inspect.city.navy.value', { warships, transports }), why: why === '' ? undefined : why }];
}
