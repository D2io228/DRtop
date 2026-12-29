import { SHIP_DEFS, CURRENTS, FORCES, SAILING, SEAS, SWELL, THINK_EVERY, TICKS_PER_SECOND, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { streamAt } from '../planet/Whirlpools';
import type { Push } from '../physics/Push';
import type { Fleet } from './Fleet';

const THINK_SECONDS = THINK_EVERY / TICKS_PER_SECOND;
/** The length of a hull for which the numbers in SWELL are meant. */
const SMALL = SHIP_DEFS[0].long;

const air: Push = { x: 0, y: 0 };
const swell: Push = { x: 0, y: 0 };
const stream: Push = { x: 0, y: 0 };

/** Speed of a boat with this heading in this wind, as a share of its speed in calm air. */
export const windOn = (model: number, dir: number, wind: Push): number => 1 + (Math.cos(dir) * wind.x + Math.sin(dir) * wind.y) * SAILING.wind * SHIP_DEFS[model].sail * 2;

/** The same for the waves: they hold back whoever meets them, and carry whoever goes with them. Long hulls cut through. */
export function wavesOn(model: number, dir: number, waves: Push): number {
  const high = Math.sqrt(waves.x * waves.x + waves.y * waves.y);
  if (high === 0) return 1;
  const along = Math.cos(dir) * waves.x + Math.sin(dir) * waves.y;
  const abeam = Math.abs(Math.cos(dir) * waves.y - Math.sin(dir) * waves.x);
  const change = (along > 0 ? along * SWELL.along : along * SWELL.against) - abeam * SWELL.beam;
  return Math.max(0.3, 1 + (change * SMALL) / SHIP_DEFS[model].long);
}

/** How large the waves are for a boat with this heading, as a share of what it can take: least with the bow or the stern to them. */
export function strainOf(model: number, dir: number, waves: Push): number {
  const high = Math.sqrt(waves.x * waves.x + waves.y * waves.y);
  const abeam = Math.abs(Math.cos(dir) * waves.y - Math.sin(dir) * waves.x);
  return (high * SWELL.bow + abeam * (1 - SWELL.bow)) / SHIP_DEFS[model].waves;
}

/** Looks at wind and sea around a boat, and lets it roll. Twice a second. */
export function feel(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const { x, y, dir, model, roll } = fleet;
  s.air.at(x[b], y[b], air);
  s.seas.swellAt(x[b], y[b], swell);
  if (s.greatWaves.list.length > 0) wall(s, x[b], y[b], swell);
  fleet.airX[b] = air.x;
  fleet.airY[b] = air.y;
  streamAt(s, x[b], y[b], stream);
  fleet.streamX[b] = stream.x;
  fleet.streamY[b] = stream.y;
  fleet.swellX[b] = swell.x;
  fleet.swellY[b] = swell.y;
  roll[b] += (strainOf(model[b], dir[b], swell) - roll[b]) * 0.4;
}

/** Far out a great wave lifts a boat and sets it down again. Where the water is shallow it is a wall that falls over. */
function wall({ world, waters }: Sim, x: number, y: number, out: Push): void {
  const i = world.at(x, y);
  if (i < 0 || world.water[i] !== WATER.ocean) return;
  const high = Math.abs(waters.surfaceAt(i));
  const steep = Math.min(1, high / Math.max(0.004, world.level[i] - world.height[i]));
  const speed = waters.currentAt(i, stream);
  if (steep < 0.12 || speed < 0.2) return;
  const push = Math.min(SEAS.most * 1.6, (high * FORCES.meters * steep) / SEAS.meters) / speed;
  out.x += stream.x * push;
  out.y += stream.y * push;
}

/** Half a second at sea: what comes over the rail (`share` of it, for those who see where they are), and what the crew bails out. True when the boat has filled and turns over. */
export function fill(fleet: Fleet, b: number, share = 1): boolean {
  const { roll, water, crew } = fleet;
  if (roll[b] <= 1 && water[b] === 0) return false;
  water[b] = Math.max(0, water[b] + ((roll[b] > 1 ? (roll[b] - 1) * SWELL.wash * share : 0) - crew[b] * SWELL.bail) * THINK_SECONDS);
  return water[b] >= 1;
}

/** Bow or stern to the waves: how far to turn away from a course when they are too large from the side. */
export function helmFor(fleet: Fleet, b: number, course: number): number {
  swell.x = fleet.swellX[b];
  swell.y = fleet.swellY[b];
  if (strainOf(fleet.model[b], course, swell) < SWELL.heeds) return 0;
  const left = strainOf(fleet.model[b], course - SWELL.helm, swell);
  const right = strainOf(fleet.model[b], course + SWELL.helm, swell);
  // On the side it has chosen it stays, unless the other one is much better.
  const now = Math.sign(fleet.helm[b]) * 0.1;
  return left - now < right + now ? -SWELL.helm : SWELL.helm;
}

/** How far the current helps on this heading, in tiles per second; the crew steers against what comes from the side. */
export const helpOf = (fleet: Fleet, b: number): number => (Math.cos(fleet.dir[b]) * fleet.streamX[b] + Math.sin(fleet.dir[b]) * fleet.streamY[b]) * CURRENTS.carries;

/** Without a crew it goes where wind and waves carry it: tiles per tick. */
export function drifting(fleet: Fleet, b: number, out: Push): void {
  out.x = (fleet.airX[b] * SWELL.blows + fleet.swellX[b] * SWELL.carries + fleet.streamX[b] * CURRENTS.carries) / TICKS_PER_SECOND;
  out.y = (fleet.airY[b] * SWELL.blows + fleet.swellY[b] * SWELL.carries + fleet.streamY[b] * CURRENTS.carries) / TICKS_PER_SECOND;
}

/** Pace of a boat on its present heading: wind, waves, and the water in its hold. */
export function paceOf(fleet: Fleet, b: number): number {
  air.x = fleet.airX[b];
  air.y = fleet.airY[b];
  swell.x = fleet.swellX[b];
  swell.y = fleet.swellY[b];
  return windOn(fleet.model[b], fleet.dir[b], air) * wavesOn(fleet.model[b], fleet.dir[b], swell) * (1 - fleet.water[b] * SWELL.heavy);
}
