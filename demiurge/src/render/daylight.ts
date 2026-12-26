import { DAYLIGHT, FOG, SEASON_LIGHT } from '../engine/config';

/** The light of a moment as shares 0..1: what the picture is multiplied by, and what is laid over it. */
export interface Grade {
  r: number;
  g: number;
  b: number;
  liftR: number;
  liftG: number;
  liftB: number;
}

export const plainGrade = (): Grade => ({ r: 1, g: 1, b: 1, liftR: 0, liftG: 0, liftB: 0 });

const channels = (hex: string): readonly [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
/** Place, factors, light: seven numbers per row. */
const ROWS = Float64Array.from(DAYLIGHT.flatMap(([at, by, plus]) => [at, ...channels(by), ...channels(plus)]));
const WIDE = 7;
const SUMMER = channels(SEASON_LIGHT.summer);
const WINTER = channels(SEASON_LIGHT.winter);

const between = (k: number, n: number, t: number): number => ROWS[k + n] + (ROWS[k + WIDE + n] - ROWS[k + n]) * t;

/** Writes the light at a place of the day (`DayClock.watch`) and of the year (`DayClock.sun`) into `out`. */
export function gradeAt(watch: number, sun: number, out: Grade): Grade {
  let k = 0;
  while (k < ROWS.length - WIDE * 2 && watch >= ROWS[k + WIDE]) k += WIDE;
  const from = ROWS[k];
  const t = Math.min(1, Math.max(0, (watch - from) / (ROWS[k + WIDE] - from)));
  const season = sun > 0 ? SUMMER : WINTER;
  const share = Math.abs(sun);
  out.r = between(k, 1, t) * (1 + (season[0] - 1) * share);
  out.g = between(k, 2, t) * (1 + (season[1] - 1) * share);
  out.b = between(k, 3, t) * (1 + (season[2] - 1) * share);
  out.liftR = between(k, 4, t);
  out.liftG = between(k, 5, t);
  out.liftB = between(k, 6, t);
  return out;
}

/** Takes a share of it back: a map mode wants its colors as the legend shows them. */
export function fadeGrade(grade: Grade, share: number): void {
  grade.r += (1 - grade.r) * share;
  grade.g += (1 - grade.g) * share;
  grade.b += (1 - grade.b) * share;
  grade.liftR *= 1 - share;
  grade.liftG *= 1 - share;
  grade.liftB *= 1 - share;
}

/** How much of the fog of the morning is in the air at a place of the day, 0..1: it rises before the first light and leaves with the sun. */
export function mistAt(watch: number): number {
  const [from, full, until, gone] = FOG.hours;
  const t = Math.min((watch - from) / (full - from), (gone - watch) / (gone - until), 1);
  return t <= 0 ? 0 : t * t * (3 - 2 * t);
}

/** Nothing to see of it. */
export const isPlain = ({ r, g, b, liftR, liftG, liftB }: Grade): boolean =>
  r > 0.998 && g > 0.998 && b > 0.998 && liftR < 0.002 && liftG < 0.002 && liftB < 0.002;
