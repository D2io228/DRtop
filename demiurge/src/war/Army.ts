import { ARMY } from '../engine/config';

/** What an army is doing. */
export const STAGE = { muster: 0, march: 1, stand: 2, home: 3, disband: 4 } as const;

/** People of one kingdom who march behind one banner. */
export interface Army {
  readonly id: number;
  /** Number, name, color and race of the kingdom, and the war it fights in. */
  readonly kingdom: number;
  readonly name: string;
  readonly color: number;
  readonly race: number;
  readonly war: number;
  /** The city where it was raised, and the one it marches on. */
  readonly base: number;
  readonly baseName: string;
  goal: number;
  goalName: string;
  /** Handle and name of the one who leads it, and how well they do it: 1 = like anybody. */
  general: number;
  generalName: string;
  skill: number;
  stage: number;
  since: number;
  /** People at the start, now, and those of them who are in their places. */
  readonly raised: number;
  people: number;
  ready: number;
  /** How many of them are fighting. */
  fighting: number;
  /** Mean energy and hunger of all. */
  energy: number;
  hunger: number;
  /** Resting by a fire. */
  camps: boolean;
  /** Marks one tile apart, how far along them the banner is, and its speed in tiles per second. */
  way: Float32Array;
  along: number;
  speed: number;
  readonly files: number;
  /** The banner, and where it is heading. */
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** Tiles of the way before an army. */
export const lengthOf = (army: Army): number => army.way.length / 2 - 1;

/** A point on the way, `at` tiles from its beginning. */
function markAt(way: Float32Array, at: number, out: { x: number; y: number }): void {
  const last = way.length / 2 - 1;
  const here = Math.max(0, Math.min(last, at));
  const n = Math.min(last - 1, Math.floor(here));
  if (n < 0) {
    out.x = way[0];
    out.y = way[1];
    return;
  }
  const part = here - n;
  out.x = way[n * 2] + (way[n * 2 + 2] - way[n * 2]) * part;
  out.y = way[n * 2 + 1] + (way[n * 2 + 3] - way[n * 2 + 1]) * part;
}

const front = { x: 0, y: 0 };
const back = { x: 0, y: 0 };

/** Puts the banner where it belongs. */
export function carry(army: Army): void {
  markAt(army.way, army.along, front);
  army.x = front.x;
  army.y = front.y;
  markAt(army.way, army.along + 1, front);
  markAt(army.way, army.along - 1, back);
  const d = Math.hypot(front.x - back.x, front.y - back.y);
  if (d < 0.01) return;
  army.dx = (front.x - back.x) / d;
  army.dy = (front.y - back.y) / d;
}

/** Rank behind the banner of a place in the column; the general walks alone in front. */
export const rankOf = (post: number, files: number): number => (post <= 1 ? 0 : 1 + Math.floor((post - 2) / files));

/** Where the one with this post belongs in the column, `ahead` seconds from now. */
export function placeOf(army: Army, post: number, ahead: number, out: { x: number; y: number }): void {
  const { files, way } = army;
  const at = army.along + army.speed * ahead - rankOf(post, files) * ARMY.rank;
  markAt(way, at + 0.7, front);
  markAt(way, at - 0.7, back);
  const d = Math.hypot(front.x - back.x, front.y - back.y);
  markAt(way, at, out);
  if (post <= 1 || d < 0.01) return;
  const off = (((post - 2) % files) - (files - 1) / 2) * ARMY.file;
  out.x -= ((front.y - back.y) / d) * off;
  out.y += ((front.x - back.x) / d) * off;
}

/** A place around the fire. */
export function camping(army: Army, post: number, out: { x: number; y: number }): void {
  const away = 1.3 + 0.55 * Math.sqrt(post);
  out.x = army.x + Math.cos(post * 2.4) * away;
  out.y = army.y + Math.sin(post * 2.4) * away * 0.8;
}
