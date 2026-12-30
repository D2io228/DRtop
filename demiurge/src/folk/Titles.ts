import { GREAT, JOB, MASTER, RENOWN, TITLES, TRAITS, type TitleKey, type TraitKey } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { countOf, slotOf, type Person } from './Person';

const has = (p: Person, ...keys: TraitKey[]): boolean => p.traits.some((trait) => keys.includes(TRAITS[trait].key));
const reigned = (p: Person): boolean => countOf(p, 'reign') >= RENOWN.reigns;
const masters = (p: Person, job: number): boolean => p.skills[job] >= MASTER;

/** What somebody has to have done, or to be able to do, for a name like this. */
export const EARNED: Record<TitleKey, (p: Person) => boolean> = {
  dragonslayer: (p) => countOf(p, 'dragon') > 0,
  great: (p) => countOf(p, 'crown') > 0 && p.renown >= RENOWN.great,
  conqueror: (p) => countOf(p, 'city') >= RENOWN.cities,
  kingslayer: (p) => countOf(p, 'champion') > 0,
  victorious: (p) => countOf(p, 'battle') >= RENOWN.battles,
  peaceful: (p) => countOf(p, 'peace') >= RENOWN.peace && !has(p, 'cruel', 'wrathful'),
  good: (p) => reigned(p) && has(p, 'kind', 'generous'),
  just: (p) => reigned(p) && has(p, 'honest', 'humble'),
  cruel: (p) => reigned(p) && has(p, 'cruel'),
  proud: (p) => reigned(p) && has(p, 'proud', 'ambitious'),
  grim: (p) => reigned(p) && has(p, 'grim', 'wrathful'),
  merry: (p) => reigned(p) && has(p, 'cheerful', 'content'),
  pious: (p) => reigned(p) && has(p, 'pious'),
  careful: (p) => reigned(p) && has(p, 'paranoid', 'craven'),
  steadfast: (p) => countOf(p, 'reign') > RENOWN.reigns,
  founder: (p) => countOf(p, 'throne') > 0,
  terrible: (p) => countOf(p, 'foe') >= RENOWN.foes && has(p, 'cruel', 'wrathful'),
  bold: (p) => countOf(p, 'foe') >= RENOWN.foes && has(p, 'brave', 'proud', 'strong'),
  fierce: (p) => countOf(p, 'foe') >= RENOWN.foes,
  wise: (p) => countOf(p, 'age') + countOf(p, 'discovery') > 0,
  undying: (p) => countOf(p, 'escape') >= RENOWN.escapes,
  silvertongue: (p) => countOf(p, 'pact') >= RENOWN.pacts,
  bearslayer: (p) => countOf(p, 'beast', 'bear') >= RENOWN.bears,
  wolfsbane: (p) => countOf(p, 'beast', 'wolf') >= RENOWN.wolves,
  pathfinder: (p) => countOf(p, 'settler') > 0,
  ironhand: (p) => masters(p, JOB.smith),
  stonehand: (p) => masters(p, JOB.builder) || masters(p, JOB.miner),
  greenhand: (p) => masters(p, JOB.farmer),
  keeneye: (p) => masters(p, JOB.hunter),
  goldhand: (p) => masters(p, JOB.trader),
  learned: (p) => masters(p, JOB.scholar),
  swordhand: (p) => masters(p, JOB.soldier),
  prophet: (p) => countOf(p, 'faith') > 0,
  apostle: (p) => countOf(p, 'convert') >= RENOWN.converts,
  shepherd: (p) => masters(p, JOB.priest),
  gravewarden: (p) => countOf(p, 'undead') >= RENOWN.risen,
  farwalker: (p) => countOf(p, 'journey') >= RENOWN.journeys,
};

/** Is there somebody else in town who is called the same? Two would only be mixed up. */
function taken(s: Sim, p: Person, title: number): boolean {
  const i = slotOf(s, p);
  const city = i < 0 ? null : s.cities.get(s.animals.pool.city[i]);
  if (!city) return false;
  for (const j of city.members) {
    const other = s.folk.get(s.animals.pool.who[j]);
    if (other && other !== p && other.died < 0 && other.title === title) return true;
  }
  return false;
}

/** After every deed: has somebody earned a name, or a greater one than they have? */
export function entitle(s: Sim, p: Person): void {
  const now = p.title < 0 ? 0 : TITLES[p.title].weight;
  let best = -1;
  let most = now;
  for (let n = 0; n < TITLES.length; n++) {
    const { key, weight } = TITLES[n];
    const draw = weight + hash01(p.id, n, 6007) * 0.5;
    if (weight <= now || draw <= most || !EARNED[key](p) || taken(s, p, n)) continue;
    most = draw;
    best = n;
  }
  if (best < 0) return;
  p.title = best;
  const i = slotOf(s, p);
  if (i < 0) return;
  const { x, y, job } = s.animals.pool;
  const great = TITLES[best].weight >= GREAT;
  s.effects.sound('acclaim', x[i], y[i], great ? 1 : 0.6);
  s.effects.burst('insight', x[i], y[i], great ? 1.2 : 0.6, 1.2);
  s.events.emit('person.titled', great || job[i] === JOB.ruler ? 2 : 1, { person: p.id, name: p.name, title: best }, x[i], y[i]);
}
