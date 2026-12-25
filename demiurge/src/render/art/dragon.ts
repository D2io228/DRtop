import type { RampId } from '../../engine/config';
import type { PixelImage } from '../ascii';
import { between, Figure, type Point } from './figure';

/** Directions a dragon is drawn in, counted from east over south, and pictures of one wing beat. */
export const HEADINGS = 16;
export const BEATS = 8;

/** Colors of one dragon: scales, the skin of the wings, and horns and spikes. */
export interface Hide {
  readonly scales: RampId;
  readonly skin: RampId;
  readonly horn: RampId;
  readonly eye: RampId;
}

/** What the body does in a picture. */
export type Pose =
  | { readonly kind: 'fly'; readonly beat: number }
  /** On its feet, wings half open; `gape` = the mouth is open. */
  | { readonly kind: 'stand'; readonly beat: number; readonly gape: boolean }
  /** Curled up; `beat` 0 or 1 = breath. */
  | { readonly kind: 'sleep'; readonly beat: number }
  /** Lying on the ground with spread wings, or what is left of it after years. */
  | { readonly kind: 'dead' }
  | { readonly kind: 'bones' };

/** Half of the picture, in native pixels: wide enough for the wings in every direction. */
const REACH = 52;

/** Along the body: ahead, up, thickness. From the end of the tail to the neck. */
const SPINE: ReadonlyArray<readonly [ahead: number, up: number, thick: number]> = [
  [-36, 1, 0.6], [-30, 1, 1], [-24, 1, 1.5], [-18, 1, 2.1], [-12, 1.5, 3], [-7, 2, 4.2], [-1, 2.5, 5.2], [4, 3, 5.2], [8, 4, 3.7], [12, 5.5, 2.5], [17, 6.5, 2.2],
];
/** The wing: ahead, out. Shoulder, elbow, wrist, the ends of four fingers, and where the skin meets the hip. */
const WING = { shoulder: [5, 3], elbow: [9, 11], wrist: [12, 20], hip: [-9, 3] } as const;
const FINGERS: ReadonlyArray<readonly [ahead: number, out: number]> = [[4, 43], [-9, 39], [-17, 30], [-18, 17]];
/** How far the edge of the skin hangs back between two fingers. */
const HOLLOW = 0.2;

interface Turn {
  readonly cos: number;
  readonly sin: number;
}

/** From ahead and right to east and south. */
const turned = ({ cos, sin }: Turn, ahead: number, right: number, up: number): Point => [ahead * cos - right * sin, ahead * sin + right * cos, up];
const toward = (heading: number): Turn => ({ cos: Math.cos((heading / HEADINGS) * Math.PI * 2), sin: Math.sin((heading / HEADINGS) * Math.PI * 2) });

/** Both wings. `inner` and `outer` = how high the arm and the hand are lifted, in radians; `open` 0..1 folds them. */
function wings(f: Figure, turn: Turn, hide: Hide, lift: number, inner: number, outer: number, open: number, bare = false): void {
  const bone = bare ? hide.horn : hide.scales;
  for (const side of [-1, 1]) {
    const at = ([ahead, out]: readonly [number, number]): Point => {
      const arm = Math.min(out, WING.wrist[1]);
      const hand = out - arm;
      // A folded wing lies back along the body.
      const back = (1 - open) * (out * 0.62);
      return turned(turn, ahead - back, side * (arm * Math.cos(inner) + hand * Math.cos(outer)) * (0.3 + 0.7 * open), lift + arm * Math.sin(inner) + hand * Math.sin(outer) + (1 - open) * 2);
    };
    const [shoulder, elbow, wrist, hip] = [at(WING.shoulder), at(WING.elbow), at(WING.wrist), at(WING.hip)];
    const tips = FINGERS.map(at);
    if (!bare) {
      f.skin(shoulder, elbow, hip, hide.skin, 0.14);
      f.skin(elbow, tips[3], hip, hide.skin, 0.08);
      f.skin(elbow, wrist, tips[3], hide.skin, 0.02);
      for (let n = 0; n < tips.length - 1; n++) {
        const edge = between(between(tips[n], tips[n + 1], 0.5), wrist, HOLLOW);
        f.skin(wrist, tips[n], edge, hide.skin);
        f.skin(wrist, edge, tips[n + 1], hide.skin, 0.1);
      }
    }
    f.limb(shoulder, elbow, 1.5, 1.2, bone);
    f.limb(elbow, wrist, 1.2, 0.9, bone);
    for (const tip of tips) f.limb(wrist, tip, 0.7, 0.4, bone);
    f.dot(wrist, hide.horn, 4, 2.5);
  }
}

function skull(f: Figure, turn: Turn, hide: Hide, ahead: number, right: number, up: number, gape: boolean, bare = false): void {
  const at = (a: number, r: number, u: number): Point => turned(turn, ahead + a, right + r, up + u);
  const main = bare ? hide.horn : hide.scales;
  f.limb(at(0, 0, 0), at(3.5, 0, -0.2), 3.4, 3, main);
  f.limb(at(3.5, 0, gape ? 1 : -0.6), at(10, 0, gape ? 2 : -1.2), 2.5, 1.6, main);
  if (gape) f.limb(at(3, 0, -2.4), at(8.5, 0, -4.6), 1.8, 1.2, main);
  if (gape) f.limb(at(5, 0, -1), at(9, 0, -1.4), 1, 1.1, 'ember');
  for (const side of [-1, 1]) {
    f.limb(at(-0.5, side * 2.3, 2), at(-8.5, side * 5, 4.4), 1.2, 0.5, hide.horn);
    f.limb(at(1.5, side * 3, 0.4), at(-2.5, side * 5.2, 0.4), 0.7, 0.4, hide.horn);
    f.dot(at(4, side * 2.2, 1.6), bare ? 'night' : hide.eye, bare ? 0 : 4, 2.5);
    f.dot(at(9.5, side * 0.9, 0.6), main, 0, 1.6);
  }
}

function spikes(f: Figure, turn: Turn, hide: Hide, points: ReadonlyArray<readonly [number, number, number, number]>): void {
  for (const [ahead, right, up, thick] of points) f.limb(turned(turn, ahead, right, up + thick), turned(turn, ahead - 1.4, right, up + thick + 1.6), 0.6, 0.4, hide.horn);
}

/** In the air: `lift` of the wings through one beat, the tail swings behind. */
function flying(f: Figure, turn: Turn, hide: Hide, beat: number): void {
  const a = (beat / BEATS) * Math.PI * 2;
  const bob = -1.6 * Math.sin(a);
  const sway = (ahead: number): number => (ahead < -8 ? Math.sin(a + ahead * 0.12) * (-8 - ahead) * 0.1 : 0);
  const body = SPINE.map(([ahead, up, thick]) => [ahead, sway(ahead), up + bob, thick] as const);
  for (let n = 1; n < body.length; n++) {
    const [p, q] = [body[n - 1], body[n]];
    f.limb(turned(turn, p[0], p[1], p[2]), turned(turn, q[0], q[1], q[2]), p[3], q[3], hide.scales);
  }
  spikes(f, turn, hide, body.filter((_, n) => n % 2 === 1 && n < 10));
  // A blade at the end of the tail.
  const [end] = body;
  for (const side of [-1, 1]) f.skin(turned(turn, end[0] + 3, end[1], end[2]), turned(turn, end[0] - 1.5, end[1] + side * 3.4, end[2]), turned(turn, end[0] - 5, end[1], end[2]), hide.skin);
  // Legs folded under the belly.
  for (const side of [-1, 1]) f.limb(turned(turn, -7, side * 3.4, 0 + bob), turned(turn, -13, side * 3.8, -1 + bob), 1.7, 0.8, hide.scales);
  wings(f, turn, hide, 3.5 + bob, 0.12 + 0.55 * Math.sin(a), 0.05 + 0.85 * Math.sin(a - 0.75), 1);
  skull(f, turn, hide, 19.5, 0, 6.8 + bob, false);
}

function standing(f: Figure, turn: Turn, hide: Hide, beat: number, gape: boolean): void {
  const heave = Math.sin((beat / 4) * Math.PI * 2) * 0.5;
  const swing = Math.cos((beat / 4) * Math.PI * 2) * 1.6;
  const body = SPINE.map(([ahead, up, thick]) => [ahead * (ahead < 0 ? 0.92 : 0.9), ahead < -8 ? ((-8 - ahead) / 28) ** 2 * (9 + swing) : 0, up + (ahead > 6 ? 5 + (ahead - 6) * 0.75 : ahead < -10 ? 0.5 : 5) + heave, thick] as const);
  for (let n = 1; n < body.length; n++) {
    const [p, q] = [body[n - 1], body[n]];
    f.limb(turned(turn, p[0], p[1], p[2]), turned(turn, q[0], q[1], q[2]), p[3], q[3], hide.scales);
  }
  spikes(f, turn, hide, body.filter((_, n) => n % 2 === 1 && n < 10));
  for (const side of [-1, 1]) {
    f.limb(turned(turn, -7, side * 4, 6), turned(turn, -4, side * 6, 0), 2.6, 1.2, hide.scales);
    f.limb(turned(turn, 4, side * 3.6, 6), turned(turn, 7, side * 5.4, 0), 2, 1.1, hide.scales);
    f.dot(turned(turn, -2.5, side * 6, 0), hide.horn, 4);
    f.dot(turned(turn, 8.5, side * 5.4, 0), hide.horn, 4);
  }
  wings(f, turn, hide, 8 + heave, 0.75 + heave * 0.12, 0.5 + heave * 0.2, 0.55);
  skull(f, turn, hide, 18, 0, 17.5 + heave, gape);
}

/** Curled up, seen from above: east, south, thickness. From the end of the tail over the back to the neck; the middle stays free for the gold. */
const CURL: ReadonlyArray<readonly [x: number, y: number, thick: number]> = [
  [4, 20, 0.6], [-4, 19.5, 1.1], [-12, 16, 1.7], [-18, 10, 2.4], [-20.5, 2, 3.2], [-17.5, -6, 4.4], [-10, -11.5, 5.7], [0, -13, 6.3], [9, -11, 5.6], [16.5, -5, 4], [19.5, 3, 3], [17, 9.5, 2.8], [11.5, 11.8, 2.8],
];
/** The wing over its back: the joint at the shoulder, and the ends of its fingers. */
const COVER = { joint: [10, -9.5, 13], tips: [[1, -1.5, 3.5], [-9, -1, 3.5], [-17, -4.5, 4.5], [-21, -11, 5], [-17, -18, 4]] } as const;

/** Curled up around its hoard, the head on the ground in front. */
function sleeping(f: Figure, hide: Hide, beat: number): void {
  const heave = beat * 0.9;
  const thick = (n: number): number => CURL[n][2] + (CURL[n][2] > 4.2 ? heave : 0);
  const at = (n: number, up = 0): Point => [CURL[n][0], CURL[n][1], CURL[n][2] * 0.8 + up];
  for (let n = 1; n < CURL.length; n++) f.limb(at(n - 1), at(n), thick(n - 1), thick(n), hide.scales);
  // Spikes stand on the outer side.
  for (let n = 3; n < CURL.length - 1; n++) {
    for (const t of [0, 0.5]) {
      const p = between(at(n, thick(n) * 0.85), at(n + 1, thick(n + 1) * 0.85), t);
      f.limb([p[0] * 1.06, p[1] * 1.06, p[2]], [p[0] * 1.14, p[1] * 1.14, p[2] + 1.8], 0.7, 0.4, hide.horn);
    }
  }
  const lift = heave * 1.3;
  const joint: Point = [COVER.joint[0], COVER.joint[1], COVER.joint[2] + lift];
  const tips = COVER.tips.map(([x, y, z]): Point => [x, y, z + lift * 0.5]);
  const knees = tips.map((tip): Point => [joint[0] + (tip[0] - joint[0]) * 0.55, joint[1] + (tip[1] - joint[1]) * 0.55, 13.2 + lift]);
  for (let n = 1; n < tips.length; n++) {
    const edge = between(between(tips[n - 1], tips[n], 0.5), knees[n], 0.22);
    const dim = 0.04 + (n % 2) * 0.1;
    f.skin(joint, knees[n - 1], knees[n], hide.skin, dim);
    f.skin(knees[n - 1], tips[n - 1], edge, hide.skin, dim);
    f.skin(knees[n - 1], edge, knees[n], hide.skin, dim + 0.05);
    f.skin(knees[n], edge, tips[n], hide.skin, dim + 0.08);
  }
  for (const [n, tip] of tips.entries()) {
    f.limb(joint, knees[n], 0.9, 0.7, hide.scales);
    f.limb(knees[n], tip, 0.7, 0.4, hide.scales);
  }
  f.limb([CURL[8][0], CURL[8][1], 8], joint, 1.8, 1.1, hide.scales);
  f.dot(joint, hide.horn, 4, 2.5);
  // The head points west; its eye is shut.
  const head: Turn = { cos: -0.99, sin: 0.12 };
  const on = (a: number, r: number, u: number): Point => [10.5 + a * head.cos - r * head.sin, 11.5 + a * head.sin + r * head.cos, 5 + u];
  f.limb(on(0, 0, 0), on(4, 0, -0.2), 4, 3.5, hide.scales);
  f.limb(on(4, 0, -0.4), on(11.5, 0, -1), 3, 2, hide.scales);
  for (const side of [-1, 1]) f.limb(on(-0.5, side * 2.4, 2), on(-8.5, side * 5, 4), 1.3, 0.5, hide.horn);
  for (const a of [3, 4, 5]) f.dot(on(a, -2.4, 1.2), hide.scales, 0, 3);
  f.dot(on(10.5, -1, 0.6), hide.scales, 0, 2);
}

function lying(f: Figure, turn: Turn, hide: Hide, bones: boolean): void {
  const body = SPINE.map(([ahead, up, thick]) => [ahead, ((ahead + 4) / 26) ** 2 * (ahead < 0 ? 7 : -5), up * 0.4, thick] as const);
  for (let n = 1; n < body.length; n++) {
    const [p, q] = [body[n - 1], body[n]];
    const thin = bones ? 0.32 : 0.95;
    f.limb(turned(turn, p[0], p[1], p[2]), turned(turn, q[0], q[1], q[2]), Math.max(0.6, p[3] * thin), Math.max(0.6, q[3] * thin), bones ? hide.horn : hide.scales);
  }
  if (bones) {
    for (const ahead of [-6, -3, 0, 3]) for (const side of [-1, 1]) f.limb(turned(turn, ahead, 0, 2.5), turned(turn, ahead - 1, side * 5, 0), 0.6, 0.5, hide.horn);
  } else spikes(f, turn, hide, body.filter((_, n) => n % 2 === 1 && n < 10));
  wings(f, turn, hide, 1.5, 0, bones ? 0 : -0.03, 0.92, bones);
  const last = body[body.length - 1];
  skull(f, turn, hide, 19.5, last[1] - 1, 2, false, bones);
}

/** One picture of a dragon; its middle stands at `ax`, `ay`. */
export function shapeDragon(hide: Hide, pose: Pose, heading: number, scale: number): { image: PixelImage; ax: number; ay: number } {
  const f = pictureOf(hide, pose, heading, scale);
  return { image: f.bake(pose.kind === 'sleep' ? 2.6 : 0), ax: Math.ceil(REACH * scale), ay: Math.ceil(REACH * scale) };
}

/** Its shadow on the ground, in one color. */
export function shapeShadow(hide: Hide, pose: Pose, heading: number, scale: number, color: number): { image: PixelImage; ax: number; ay: number } {
  return { image: pictureOf(hide, pose, heading, scale, true).shade(color), ax: Math.ceil(REACH * scale), ay: Math.ceil(REACH * scale) };
}

function pictureOf(hide: Hide, pose: Pose, heading: number, scale: number, flat = false): Figure {
  const half = Math.ceil(REACH * scale);
  const f = new Figure(half * 2, half * 2, half, half, scale, flat);
  const turn = toward(heading);
  switch (pose.kind) {
    case 'fly':
      flying(f, turn, hide, pose.beat);
      break;
    case 'stand':
      standing(f, turn, hide, pose.beat, pose.gape);
      break;
    case 'sleep':
      sleeping(f, hide, pose.beat);
      break;
    default:
      lying(f, turn, hide, pose.kind === 'bones');
  }
  return f;
}
