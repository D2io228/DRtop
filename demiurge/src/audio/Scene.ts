import { fallAt } from '../planet/Falls';
import type { City } from '../civ/City';
import { AMBIENCE, BIOME, FIRST_RACE, isPerson, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { smooth } from '../sim/Fronts';
import { isTall } from '../sim/Trees';
import type { Ear } from './Ear';

/** What the view holds: shares 0..1 of the screen, and where on it (tiles). */
export interface Scene {
  ocean: number;
  oceanX: number;
  /** Mean height of its waves. */
  waves: number;
  /** Rivers, and wet ground of every kind. */
  stream: number;
  marsh: number;
  forest: number;
  /** Green land, as far as its air is warm enough for crickets; and for cicadas. */
  meadow: number;
  heat: number;
  fires: number;
  fireX: number;
  rain: number;
  rainX: number;
  /** Snow that falls, and snow on the ground. */
  flakes: number;
  snow: number;
  /** How hard it blows, and how dark the clouds are. */
  gale: number;
  gloom: number;
  /** People who are up and about, the middle of them, and the pitch of their voices. */
  people: number;
  peopleX: number;
  pitch: number;
  /** People who fight, and the middle of them. */
  fighting: number;
  fightX: number;
  /** The town the view is on, if any. */
  town: City | null;
  /** 0 = the whole world from far above, 1 = close to the ground. */
  close: number;
}

/** Nothing but a far wind. */
export const emptyScene = (): Scene => ({
  ocean: 0, oceanX: 0, waves: 0, stream: 0, marsh: 0, forest: 0, meadow: 0, heat: 0, fires: 0, fireX: 0, rain: 0, rainX: 0, flakes: 0, snow: 0,
  gale: 0.3, gloom: 0, people: 0, peopleX: 0, pitch: 1, fighting: 0, fightX: 0, town: null, close: 0,
});

const GREEN: ReadonlySet<number> = new Set([BIOME.grassland, BIOME.savanna, BIOME.forest, BIOME.jungle, BIOME.swamp]);
const [NX, NY] = AMBIENCE.points;
const POINTS = NX * NY;

const between = ([from, to]: readonly [number, number], value: number): number => smooth((value - from) / (to - from));

/** Looks at evenly spread points of the view, at what burns in it, and at the sky above it. */
export function survey(s: Sim, ear: Ear, out: Scene): void {
  look(s, ear, out);
  burning(s, ear, out);
  out.close = Math.max(0, Math.min(1, Math.log2(ear.zoom / 1.5) / Math.log2(20 / 1.5)));
  listenUp(s, ear, out);
}

function look(s: Sim, ear: Ear, out: Scene): void {
  const { world, seasons } = s;
  let water = 0;
  let waterX = 0;
  let waves = 0;
  let trees = 0;
  let streams = 0;
  let wet = 0;
  let meadow = 0;
  let heat = 0;
  let snow = 0;
  for (let k = 0; k < POINTS; k++) {
    const x = ear.x + (((k % NX) + 0.5) / NX - 0.5) * 2 * ear.halfW;
    const y = ear.y + ((((k / NX) | 0) + 0.5) / NY - 0.5) * 2 * ear.halfH;
    const i = world.at(x, y);
    if (i < 0) continue;
    const kind = world.water[i];
    if (kind === WATER.ocean || kind === WATER.lake) {
      const share = kind === WATER.ocean ? 1 : 0.35;
      water += share;
      waterX += share * x;
      if (kind === WATER.lake) wet++;
      else waves += s.seas.heightAt(x, y);
      continue;
    }
    // Falls are heard from afar.
    if (kind === WATER.river && fallAt(world, i) > 0) streams += 4;
    if (woods(s, i)) trees++;
    if (world.riverDistance[i] <= AMBIENCE.bank) streams++;
    if (world.riverDistance[i] <= AMBIENCE.bank || world.biome[i] === BIOME.swamp) wet++;
    snow += seasons.snowAt(world, i);
    if (!GREEN.has(world.biome[i])) continue;
    const air = seasons.airAt(world, i);
    meadow += between(AMBIENCE.insects, air);
    heat += between(AMBIENCE.heat, air);
  }
  out.ocean = water / POINTS;
  out.oceanX = water > 0 ? waterX / water : ear.x;
  out.waves = water > 0 ? Math.min(1.5, waves / water) : 0;
  out.forest = Math.min(1, (trees / POINTS) * 1.6);
  // A river is a thin line in any view.
  out.stream = Math.min(1, (streams / POINTS) * 5);
  out.marsh = Math.min(1, (wet / POINTS) * 3);
  out.meadow = Math.min(1, (meadow / POINTS) * 1.4);
  out.heat = Math.min(1, (heat / POINTS) * 1.4);
  out.snow = snow / POINTS;
}

function burning({ world, fire }: Sim, ear: Ear, out: Scene): void {
  out.fires = 0;
  let sum = 0;
  for (const i of fire.tiles) {
    const x = i % world.w;
    const y = (i / world.w) | 0;
    if (Math.abs(x - ear.x) > ear.halfW || Math.abs(y - ear.y) > ear.halfH) continue;
    out.fires++;
    sum += x;
  }
  out.fireX = out.fires > 0 ? sum / out.fires : ear.x;
}

/** How far a place is from the middle of the view: 1 = at its edge. */
const offOf = (ear: Ear, x: number, y: number): number => Math.max(Math.abs(x - ear.x) / ear.halfW, Math.abs(y - ear.y) / ear.halfH);

/** Rain, snow, and the wind that comes with them. */
function listenUp(s: Sim, ear: Ear, out: Scene): void {
  const { world, weather, rain } = s;
  const { wind, thunder, rain: wet, blizzard, tornado } = AMBIENCE.gale;
  out.rain = rain.falling * Math.max(0, Math.min(1, 2 - offOf(ear, rain.x, rain.y)));
  out.rainX = rain.x;
  const middle = world.at(ear.x, ear.y);
  const falling = middle < 0 ? 0 : weather.rainAt(ear.x, ear.y);
  const white = falling > 0 ? weather.snowShare(s, middle) : 0;
  // The rain of a front is all around.
  const front = falling * (1 - white) * (0.2 + 0.8 * out.close);
  if (front > out.rain) {
    out.rain = front;
    out.rainX = ear.x;
  }
  out.flakes = falling * white;
  const dark = middle < 0 ? 0 : weather.thunderAt(ear.x, ear.y);
  out.gloom = Math.min(1, Math.max(falling, dark, out.rain, middle < 0 ? 0 : weather.cloudAt(ear.x, ear.y) * 0.6));
  let whirl = 0;
  for (const t of s.tornadoes.list) whirl = Math.max(whirl, s.tornadoes.strength(t) * Math.max(0, Math.min(1, 2 - offOf(ear, t.x, t.y))));
  out.gale = Math.min(1, s.wind.strength * wind + dark * thunder + falling * wet + s.blizzards.at(s, ear.x, ear.y) * blizzard + whirl * tornado);
}

/** Counts the people on screen who can be heard talking, and finds the town around them. */
export function mingle(s: Sim, ear: Ear, out: Scene): void {
  const { count, alive, species, state, x, y } = s.animals.pool;
  out.people = out.fighting = 0;
  let strife = 0;
  let sum = 0;
  let pitch = 0;
  for (let i = 0; i < count; i++) {
    if (alive[i] === 0 || !isPerson(species[i]) || state[i] === STATE.indoors || state[i] === STATE.sleep || state[i] === STATE.dead) continue;
    if (Math.abs(x[i] - ear.x) > ear.halfW || Math.abs(y[i] - ear.y) > ear.halfH) continue;
    if (state[i] === STATE.fight) {
      out.fighting++;
      strife += x[i];
      continue;
    }
    out.people++;
    sum += x[i];
    pitch += AMBIENCE.crowd.pitch[species[i] - FIRST_RACE];
  }
  out.peopleX = out.people > 0 ? sum / out.people : ear.x;
  out.pitch = out.people > 0 ? pitch / out.people : 1;
  out.fightX = out.fighting > 0 ? strife / out.fighting : ear.x;

  out.town = null;
  let least = 1;
  for (const c of s.cities.list) {
    const off = Math.max(Math.abs(c.x - ear.x) / ear.halfW, Math.abs(c.y - ear.y) / ear.halfH);
    if (off >= least || c.members.length < AMBIENCE.town.people) continue;
    least = off;
    out.town = c;
  }
}

/** Is there a grown tree on this tile or right beside it? Between two trunks one is still in the woods. */
function woods({ world }: Sim, i: number): boolean {
  return isTall(world, i) || isTall(world, i + 1) || isTall(world, i + world.w) || isTall(world, i + world.w + 1);
}
