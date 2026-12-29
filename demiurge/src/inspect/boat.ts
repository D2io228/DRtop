import { BOAT, BOAT_DEFS, SHIP_DEFS, BOAT_HARM, SHIPS, BUILDING, GOOD, GOODS, RACES, TICKS_PER_YEAR } from '../engine/config';
import { foodOf, type City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { BOAT_NAMES } from '../engine/strings/boats';
import { fullName } from './names';
import { followActions } from './creature';
import { shipmateThought, voyageDoing } from './journey';
import type { InspectorModel, InspectorRow, PersonLink } from './model';
import { deedsRow, navyRow, shipDoing, warCrewsThought } from './ships';
import { percent, tone, years } from './tile';
import { seaward } from './voyage';
import { AFLOAT, ORDER } from '../sea/Fleet';
import { hauledUp, threatAt } from '../sea/Harm';
import { mate } from '../sea/Crews';
import { windOn } from '../sea/Swell';
import { STAND, type Building } from '../world/Building';

/** "Merry Heron". The same seed always gives the same name. */
export function boatName(race: number, seed: number): string {
  const { first, second } = BOAT_NAMES[race % BOAT_NAMES.length];
  return t('boat.name', { first: first[seed % first.length], second: second[Math.floor(seed / first.length) % second.length] });
}

export interface Doing { value: string; why?: string }

/** Why a boat stays at its quay. */
function idle(s: Sim, b: number, city: City | null): string {
  const { fleet } = s.boats;
  if (!city) return t('boat.moored.nobody');
  if (s.sieges.of(city.id)) return t('boat.moored.siege');
  if (fleet.health[b] < BOAT_HARM.worn) return t('boat.moored.worn');
  if (threatAt(s, fleet.x[b], fleet.y[b]) > BOAT_HARM.rough) return t('boat.moored.storm');
  if (foodOf(city) >= city.foodRoom * 0.95) return t('boat.moored.full', { city: city.name });
  return t(s.tick < fleet.until[b] ? 'boat.moored.poor' : 'boat.moored.crew');
}

function homeward(s: Sim, b: number): string {
  const { fleet } = s.boats;
  const def = SHIP_DEFS[fleet.model[b]];
  if (fleet.health[b] < BOAT_HARM.retreat || fleet.burning[b] !== 0) return t('boat.home.hurt');
  if (threatAt(s, fleet.x[b], fleet.y[b]) > BOAT_HARM.rough) return t('boat.home.storm');
  if (fleet.load[b] >= def.hold * 0.9) return t('boat.home.full');
  return t(fleet.load[b] > def.hold * 0.3 ? 'boat.home.done' : 'boat.home.empty');
}

/** What it is doing, and why. */
function doing(s: Sim, b: number): Doing {
  const { fleet, harbors } = s.boats;
  const def = SHIP_DEFS[fleet.model[b]];
  const city = s.cities.get(fleet.city[b]);
  const voyage = fleet.kind[b] === BOAT.trader && city && fleet.health[b] >= BOAT_HARM.worn && !s.sieges.of(city.id) ? voyageDoing(s, b) : null;
  if (voyage) return voyage;
  const ship = shipDoing(s, b, city);
  if (ship) return ship;
  switch (fleet.state[b]) {
    case AFLOAT.slip:
      return { value: t('boat.doing.slip'), why: t('boat.doing.slip.why', { n: Math.round(fleet.work[b] * def.work), all: def.work }) };
    case AFLOAT.launch:
      return { value: t('boat.doing.launch') };
    case AFLOAT.moored:
      return hauledUp(s, b) ? { value: t('boat.doing.hauled'), why: t('boat.doing.hauled.why') } : { value: t('boat.doing.moored'), why: idle(s, b, city) };
    case AFLOAT.boarding:
      return { value: t('boat.doing.boarding'), why: t('boat.doing.boarding.why') };
    case AFLOAT.adrift:
      return { value: t('boat.doing.adrift'), why: t('boat.doing.adrift.why') };
    case AFLOAT.sink:
      return { value: t('boat.doing.sink'), why: t('boat.doing.sink.why') };
    default:
  }
  if (fleet.order[b] === ORDER.home) return { value: t('boat.doing.home'), why: homeward(s, b) };
  if (fleet.order[b] === ORDER.beach) return { value: t('boat.doing.beach'), why: t('boat.doing.beach.why') };
  if (fleet.state[b] === AFLOAT.work) return { value: t('boat.doing.fish'), why: t('boat.doing.fish.why', { n: fleet.hauls[b] }) };
  const harbor = harbors.of(s, fleet.dock[b]);
  const far = harbor ? Math.round(Math.hypot(fleet.goalX[b] - harbor.x, fleet.goalY[b] - harbor.y)) : 0;
  return { value: t('boat.doing.out'), why: t('boat.doing.out.why', { n: far }) };
}

/** How the wind stands to its sail. */
function windRow(s: Sim, b: number): InspectorRow {
  const { fleet } = s.boats;
  const push = windOn(fleet.kind[b], fleet.dir[b], { x: fleet.airX[b], y: fleet.airY[b] });
  const from = push > 1.06 ? 'astern' : push < 0.94 ? 'ahead' : 'abeam';
  return { label: t('inspect.boat.wind'), value: t(`inspect.boat.wind.${from}`), why: t('inspect.boat.wind.why', { speed: fleet.speed[b].toFixed(1), fair: (SHIP_DEFS[fleet.model[b]].speed * push).toFixed(1) }) };
}

function crewRow(s: Sim, b: number): InspectorRow {
  const { fleet } = s.boats;
  const links: PersonLink[] = [];
  for (let seat = 0; seat < fleet.crew[b]; seat++) {
    const i = mate(s, b, seat);
    if (i < 0) continue;
    const person = s.folk.of(s, i);
    links.push({ id: person.id, name: fullName(person), gone: false });
  }
  return { label: t('inspect.boat.crew'), value: links.length === 0 ? t('inspect.boat.crew.none') : '', links };
}

/** Everything there is to know about one boat. */
export function describeBoat(s: Sim, b: number, following: boolean): InspectorModel {
  const { fleet } = s.boats;
  const def = SHIP_DEFS[fleet.model[b]];
  const city = s.cities.get(fleet.city[b]);
  const health = fleet.health[b];
  const load = Math.round(fleet.load[b]);
  const now: InspectorRow[] = [{ label: t('inspect.doing'), ...doing(s, b) }];
  if (fleet.state[b] === AFLOAT.slip) now.push({ label: t('inspect.building.progress'), value: percent(fleet.work[b]), bar: fleet.work[b], tone: 'plain' });
  else {
    now.push({
      label: t('inspect.boat.health'), value: percent(Math.max(0, health)), bar: Math.max(0, health), tone: tone(health),
      why: fleet.burning[b] !== 0 ? t('inspect.boat.burning') : health < BOAT_HARM.worn ? t(fleet.state[b] <= AFLOAT.boarding ? 'inspect.boat.worn' : 'inspect.boat.worn.out') : undefined,
    });
  }
  now.push({ label: t('inspect.boat.home'), value: city ? '' : t('inspect.boat.home.none'), links: city ? [{ id: city.id, name: city.name, to: 'city', gone: false }] : undefined });
  if (fleet.state[b] > AFLOAT.launch && fleet.state[b] !== AFLOAT.sink) {
    now.push(crewRow(s, b));
    // Ships of war carry people, and nothing else.
    if (fleet.kind[b] < BOAT.warship) {
      now.push({
        label: t('inspect.boat.cargo'), bar: Math.min(1, load / def.hold), tone: 'plain',
        value: load === 0 ? t('inspect.boat.cargo.empty') : t('inspect.boat.cargo.of', { n: load, all: def.hold, good: t(`good.${GOODS[fleet.good[b]].key}`).toLowerCase() }),
      });
    }
    if (fleet.state[b] === AFLOAT.sail) now.push(windRow(s, b));
  }
  const sections: InspectorModel['sections'] = [{ label: t('inspect.boat'), rows: now }];
  if (fleet.state[b] > AFLOAT.launch) {
    sections.push({
      label: t('inspect.boat.record'),
      rows: [
        { label: t('inspect.boat.trips'), value: String(fleet.trips[b]) },
        deedsRow(fleet.kind[b], fleet.brought[b]),
        { label: t('inspect.boat.age'), value: years((s.tick - fleet.launched[b]) / TICKS_PER_YEAR) },
      ],
    });
  }
  return {
    key: `boat ${fleet.handle(b)}`, title: boatName(fleet.race[b], fleet.seed[b]),
    subtitle: t('inspect.boat.subtitle', { race: t(`adjective.${RACES[fleet.race[b]].key}`), kind: t(`ship.${SHIPS[fleet.model[b]].key}`).toLowerCase() }),
    icon: 'boat', sections, actions: followActions(following),
  };
}

/** The boats of a dock, and what they bring in. */
export function dockRows(s: Sim, b: Building, city: City | null): InspectorRow[] {
  const { fleet, harbors } = s.boats;
  const label = t('inspect.dock.boats');
  if (!harbors.of(s, b.id)) return [{ label, value: t('inspect.dock.boats.none'), why: t('inspect.dock.boats.far') }];
  let [here, out, slip] = [0, 0, false];
  for (let k = 0; k < fleet.count; k++) {
    if (fleet.alive[k] === 0 || fleet.dock[k] !== b.id || fleet.state[k] === AFLOAT.sink) continue;
    if (fleet.state[k] <= AFLOAT.launch) slip = true;
    else if (fleet.state[k] <= AFLOAT.boarding) here++;
    else out++;
  }
  const { wood } = BOAT_DEFS[0];
  const why = slip ? t('inspect.dock.boats.hands') : here + out === 0 && city && city.stock[GOOD.wood] < wood ? t('inspect.dock.boats.wood', { n: wood }) : undefined;
  const book = harbors.log(b.id, s.tick);
  return [
    { label, value: here + out === 0 ? t('inspect.dock.boats.none') : t('inspect.dock.boats.value', { home: here, out }), why },
    { label: t('inspect.dock.catch'), value: t('inspect.dock.catch.value', { n: Math.round(book.now) }), why: t('inspect.dock.catch.why', { last: Math.round(book.last), trips: book.trips }) },
  ];
}

/** What a city has afloat; nothing for a city without a harbor. */
export function fleetRow(s: Sim, c: City): InspectorRow[] {
  const { fleet, harbors } = s.boats;
  let [all, out, hands, slip] = [0, 0, 0, false];
  for (let k = 0; k < fleet.count; k++) {
    if (fleet.alive[k] === 0 || fleet.city[k] !== c.id || fleet.kind[k] !== BOAT.fisher || fleet.state[k] === AFLOAT.sink) continue;
    if (fleet.state[k] <= AFLOAT.launch) {
      slip = true;
      continue;
    }
    all++;
    if (fleet.state[k] <= AFLOAT.boarding) continue;
    out++;
    hands += fleet.crew[k];
  }
  if (all === 0 && !slip) return navyRow(s, c);
  let last = 0;
  for (const b of c.buildings) if (b.type === BUILDING.dock && b.stand === STAND.whole) last += harbors.log(b.id, s.tick).last;
  return [{ label: t('inspect.city.boats'), value: String(all), why: [t('inspect.city.boats.why', { out, hands, n: Math.round(last) }), ...(slip ? [t('inspect.city.boats.slip')] : [])].join(' ') }, ...navyRow(s, c)];
}

/** What somebody with a boat, or on one, has in mind. Null for those who fish with a rod. */
export function sailorsThought(s: Sim, i: number): string | null {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  const aboard = pool.boat[i] !== 0;
  const b = fleet.resolve(aboard ? Math.abs(pool.boat[i]) : -pool.spot[i]);
  if (b < 0) return null;
  if (pool.boat[i] < 0) return t('mind.navy.call', { boat: boatName(fleet.race[b], fleet.seed[b]) });
  if (aboard && fleet.kind[b] === BOAT.warship) return warCrewsThought(s, b);
  const army = aboard ? s.armies.get(pool.army[i]) : null;
  if (army) return seaward(s, i, army, army.generalName) ?? t('mind.ferry.wait');
  if (!aboard) return t(fleet.state[b] !== AFLOAT.slip ? 'mind.boat.board' : pool.strokes[i] > 0 ? 'mind.boat.build' : 'mind.boat.build.way');
  const abroad = shipmateThought(s, i, b);
  if (abroad !== null) return abroad;
  if (fleet.state[b] <= AFLOAT.boarding) return t('mind.boat.ready');
  if (fleet.state[b] === AFLOAT.work) return t('mind.boat.fish');
  return t(fleet.order[b] === ORDER.home ? 'mind.boat.home' : fleet.order[b] === ORDER.beach ? 'mind.boat.beach' : 'mind.boat.out');
}
