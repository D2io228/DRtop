import { ARMY, BATTLE, HOSTS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { LEG, type Voyage } from './Voyage';

/** What an army is doing. From `home` on it no longer takes part in the war. */
export const STAGE = { muster: 0, march: 1, stand: 2, storm: 3, guard: 4, home: 5, disband: 6, rout: 7 } as const;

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
  /** Handle, name and record of the one who leads it, and how well they do it: 1 = like anybody. */
  general: number;
  generalName: string;
  generalId: number;
  skill: number;
  stage: number;
  since: number;
  /** Tick at which it gives up standing before a city, or has rested enough in it. */
  until: number;
  /** People at the start, now, and those of them who are in their places. */
  readonly raised: number;
  people: number;
  ready: number;
  /** How many of them are fighting. */
  fighting: number;
  /** Mean energy and hunger of all. */
  energy: number;
  hunger: number;
  /** Resting by a fire, and since when. */
  camps: boolean;
  campedAt: number;
  /** Marks one tile apart, how far along them the banner is, and its speed in tiles per second. */
  way: Float32Array;
  along: number;
  speed: number;
  readonly files: number;
  /** The army it was raised against, or 0: then it marches on a city. */
  readonly foe: number;
  /** The dragon it has come to slay, or 0. Such an army fights in no war, and its goal is its own base. */
  readonly prey: number;
  /** Its way over the sea, if its goal lies on another land. */
  voyage: Voyage | null;
  /** The battle it fights in, or 0; people when that began, and people per rank of its line. */
  battle: number;
  strength: number;
  wide: number;
  /** Heart, 0..100, and the tick until which the loss of a general is felt. */
  morale: number;
  shaken: number;
  /** The middle of its people, as far as they are near the banner. */
  midX: number;
  midY: number;
  /** The banner, and where it is heading. */
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** Has it left its city, and is it not one of those that only stand on its wall? */
export const inField = ({ stage }: Army): boolean => stage !== STAGE.muster && stage !== STAGE.guard;

/** An army raises its voice, each people at its own pitch. */
export function shout(s: Sim, sound: 'warcry' | 'cheer', army: Army | null): void {
  if (army) s.effects.sound(sound, army.midX, army.midY, 1, HOSTS[army.race].voice);
}

/** Tiles of the way before an army. */
export const lengthOf = (army: Army): number => army.way.length / 2 - 1;

/** A point on the way, `at` tiles from its beginning. */
export function markAt(way: Float32Array, at: number, out: { x: number; y: number }): void {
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

/** A place in the line of battle: the general in the middle of the first rank, archers in the last ones. */
export function lineOf(army: Army, post: number, out: { x: number; y: number }): void {
  const { rank, file } = BATTLE;
  const n = Math.max(0, post - 2);
  const row = Math.floor(n / army.wide);
  const off = post <= 1 ? 0 : ((n % army.wide) - (army.wide - 1) / 2) * file;
  const deep = post <= 1 ? -0.4 : (row + 1) * rank;
  out.x = army.x - army.dx * deep - army.dy * off;
  out.y = army.y - army.dy * deep + army.dx * off;
}

/** Do they stand side by side, or march one behind the other? */
export const lined = (army: Army): boolean => army.battle !== 0 || army.stage === STAGE.stand || army.stage === STAGE.guard || army.voyage?.leg === LEG.land;

/** Where somebody belongs now, in the column or in the line. */
export const stationOf = (army: Army, post: number, ahead: number, out: { x: number; y: number }): void => (lined(army) ? lineOf(army, post, out) : placeOf(army, post, ahead, out));

/** A place around the fire. */
export function camping(army: Army, post: number, out: { x: number; y: number }): void {
  const away = 1.3 + 0.55 * Math.sqrt(post);
  out.x = army.x + Math.cos(post * 2.4) * away;
  out.y = army.y + Math.sin(post * 2.4) * away * 0.8;
}
