import type { Ramp } from '../Palette';
import { BUILT, layCatch, layHull } from './boats/hulls';
import { layFurled, layOars, laySail } from './boats/rigs';
import { layFoam } from './boats/waters';
import { mirrorOf, Model, type BoatImage } from './shipwright';

/** Side of the square picture of each of the SHIPS, in native pixels; the water line is below its middle. */
const SIZES = [46, 74, 84, 84, 40, 84, 84, 102, 106, 122] as const;
const DEEP = 0.64;
/** Pictures of a boat going down. */
export const SINKING = 7;
/** How a sail hangs: `BRACES` × `RIPPLES` full ones, then two rolled up. */
export const FURLED = 9;
export const SAILS = 11;
/** Pixels per native pixel of the small pictures for the view from above. */
export const SMALL = 0.5;

const sheet = (kind: number, heading: number, pitch = 0, sunk = 0): Model =>
  new Model(SIZES[kind], SIZES[kind], SIZES[kind] >> 1, Math.round(SIZES[kind] * DEEP), heading, 1, pitch, sunk);

export const slipSize = (kind: number): number => SIZES[kind];

export function drawHull(kind: number, race: number, cloth: Ramp, heading: number, built: number): BoatImage {
  const m = sheet(kind, heading);
  layHull(m, kind, race, cloth, built);
  return m.finish();
}

/** `sail` below FURLED: brace × RIPPLES + ripple; from there on rolled up. */
export function drawSail(kind: number, race: number, cloth: Ramp, heading: number, sail: number): BoatImage {
  const m = sheet(kind, heading);
  if (sail >= FURLED) layFurled(m, kind, race, cloth, sail - FURLED);
  else laySail(m, kind, race, cloth, Math.floor(sail / 3), sail % 3);
  return m.finish();
}

/** Reflection and shadow in the water. */
export function drawMirror(kind: number, race: number, cloth: Ramp, heading: number, sails: boolean, strength: number): BoatImage {
  return mirrorOf([drawHull(kind, race, cloth, heading, BUILT.whole), drawSail(kind, race, cloth, heading, sails ? 0 : FURLED)], strength);
}

export function drawOars(kind: number, race: number, heading: number, stroke: number): BoatImage {
  const m = sheet(kind, heading);
  layOars(m, kind, race, stroke);
  return m.raw();
}

export function drawFoam(kind: number, race: number, heading: number, frame: number): BoatImage {
  const m = sheet(kind, heading);
  layFoam(m, kind, race, frame);
  return m.raw();
}

export function drawCatch(race: number, heading: number, heap: number): BoatImage {
  const m = sheet(0, heading);
  layCatch(m, race, heap);
  return m.raw();
}

/** The bow rises, the stern fills, and then there is only water. */
export function drawSinking(kind: number, race: number, cloth: Ramp, heading: number, frame: number): BoatImage {
  const t = frame / (SINKING - 1);
  const size = SIZES[kind];
  const m = sheet(kind, heading, t * 0.95, 1 + t ** 1.6 * size * 0.42);
  layHull(m, kind, race, cloth, BUILT.worn);
  if (frame < SINKING - 2) laySail(m, kind, race, cloth, 1, 1 + (frame & 1));
  else layFurled(m, kind, race, cloth, 0, true);
  return m.finish();
}

/** Hull and sail in one small picture. */
export function drawSmall(kind: number, race: number, cloth: Ramp, heading: number, sails: boolean): BoatImage {
  const size = Math.ceil(SIZES[kind] * SMALL) + 6;
  const m = new Model(size, size, size >> 1, Math.round(size * DEEP), heading, SMALL);
  layHull(m, kind, race, cloth);
  if (sails) laySail(m, kind, race, cloth, 0, 0);
  else layFurled(m, kind, race, cloth, 0);
  return m.finish();
}


