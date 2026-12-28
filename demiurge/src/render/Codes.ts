import { BASE_COLORS, BIOMES, FOLIAGE, GROUND_TURNS, INK, LEAF_TURNS, SEASON_LOOK, type RampId, type Turn } from '../engine/config';
import { blendPixel, buildRamp, hexToPixel, mixHex, mixRamp, ramp, SHADOW_EDGE_PIXEL, SHADOW_PIXEL, SNOW, type Pixel, type Ramp } from './Palette';

/**
 * The ground is baked as numbers of colors, not as colors: a season repaints it by exchanging the
 * table, without baking anything again. The two highest bits of a code say what snow does to it.
 */
export type Code = number;
export const CODE_MASK = 0x3fff;
/** Snow lies in patches | on what faces the sky | nowhere | instead of water there is ice. */
export const LIES = { ground: 0, top: 1 << 14, never: 2 << 14, ice: 3 << 14 } as const;

const shallow = ramp('shallow').hex;
const ocean = ramp('ocean').hex;
const deep = ramp('deepOcean').hex;
const foam = ramp('foam').hex;
const swamp = ramp('swamp').hex;

/** Shore → abyss → void. The first steps let the sand shine through. */
const WATER = [
  mixHex(ramp('beach').hex[2], shallow[4], 0.62),
  mixHex(shallow[4], shallow[3], 0.4),
  shallow[3],
  shallow[2],
  mixHex(shallow[2], ocean[2], 0.5),
  mixHex(ocean[2], ocean[3], 0.35),
  ocean[2],
  mixHex(ocean[2], deep[2], 0.55),
  deep[2],
  deep[1],
  mixHex(deep[0], INK, 0.55),
  INK,
];
export const WATER_LAST = WATER.length - 1;
/** Step of the deepest natural sea; the ones after it belong to the edge of the world. */
export const WATER_ABYSS = 8;

/** Foam at the shore, and the lighter band along the north shores of calm water. */
const SHORE = [mixHex(shallow[4], foam[2], 0.7), mixHex(shallow[4], foam[2], 0.25)];
/** Rivers: bank handled by the ground, then edge, body and deep middle; plume at the mouth. */
const RIVER = [mixHex(shallow[1], ocean[2], 0.3), shallow[3], shallow[2], mixHex(shallow[4], ramp('beach').hex[3], 0.35)];
const ICE = ['#8fb0cc', '#d3e5ef', '#b9d3e4', '#b9d3e4'];
/** The sea and lakes under ice: bright near the shore, bluer where the water below is deep. The edge of the world stays as it is. */
const SEA_ICE = ['#e3eef4', '#dfebf2', '#d9e7f0', '#d1e2ed', '#c9dcea', '#c1d6e6', '#b9d0e2', '#b1c9dd', '#a9c3d9', '#a1bbd2'];
const SHORE_ICE = ['#eef5f8', '#e8f1f6'];
/** Swamp pools: water stained by peat; rim, body, reflection. */
const POOL = [mixHex(shallow[1], swamp[1], 0.6), mixHex(shallow[1], swamp[2], 0.35), mixHex(shallow[3], swamp[4], 0.45)];
/** Foam that breathes in and out; drawn over the water, so it has no code. */
export const FOAM_BRIGHT: Pixel = hexToPixel(foam[3]);

const FIXED = [...WATER, ...SHORE, ...RIVER, ...POOL];
export const waterCode = (step: number): Code => (step < SEA_ICE.length ? LIES.ice : LIES.never) | step;
export const FOAM_CODE: Code = LIES.ice | WATER.length;
/** Color of the seam between two plates of ice over water of this code. */
export const iceSeam = (k: number): Pixel => (k < WATER.length ? FROST[Math.min(SEA_ICE.length - 1, k + 3)] : FROST[k]);
export const LAKE_LIGHT_CODE: Code = FOAM_CODE + 1;
const RIVER_AT = WATER.length + SHORE.length;
export const riverCode = (step: number): Code => LIES.ice | (RIVER_AT + step);
export const poolCode = (step: number): Code => LIES.ice | (RIVER_AT + RIVER.length + step);
const INKS_AT = FIXED.length;

/** Leaves that fall, by variant of the tree. */
export type FallingInk = `${'oakLeaf' | 'birchLeaf'}:${0 | 1 | 2 | 3}`;
/** What leaves hide: a limb, a twig, or what is seen between them, which is the floor of a wood or open grass. */
export const BARED = ['limb', 'twig', 'floor', 'grass'] as const;
/** A ramp that crowns, flowers or fields use for themselves, whatever the ground around them does. */
export type InkId = RampId | 'blade' | FallingInk | `${(typeof BARED)[number]}:${FallingInk}` | `petal:${RampId}`;

const PETALS = ['blossom', 'foam', 'info', 'gold'] as const;
const WITHERED: Turn = [null, null, '#9b8b4e', '#857b55'];

/** What a season makes of a ramp: a list of times (seasons since spring began) and the colors by then. */
type Course = ReadonlyArray<readonly [at: number, colors: Ramp]>;
interface Ink { readonly own: Ramp; readonly course: Course | null }

/** From the middle of one season to the middle of the next, resting a little in each. */
function courseOf(own: Ramp, turn: Turn): Course {
  const colors = turn.map((hex) => (hex === null ? own : buildRamp(hex)));
  const rest = 0.18;
  return colors.flatMap((c, season) => [[season + 0.5 - rest, c], [season + 0.5 + rest, c]] as const);
}

/**
 * When the leaves of a tree open, turn green, begin to turn, are all red and have fallen: seasons since
 * the beginning of spring. The four variants follow each other, like all the trees they stand for.
 */
export function leafTimes(variant: number): { open: number; green: number; turning: number; red: number; bare: number } {
  const { open, green, turning, red, bare, spread } = FOLIAGE;
  const late = ((variant + 0.5) / 4) * spread;
  return { open: open + late, green: green + late - LEAF_FADE.green, turning: turning + late, red: red + late, bare: bare + late * 0.5 };
}
/** Half the time in which leaves open and fall, and in which young ones or blossoms turn green. */
const LEAF_FADE = { open: 0.1, green: 0.175, blossom: 0.08 } as const;
/** Pink turns green over gray, so it has to be quick. */
const isBlossom = (hex: string): boolean => Number.parseInt(hex.slice(1, 3), 16) > Number.parseInt(hex.slice(3, 5), 16);

/** `winter` = the colors of what is left without leaves. */
function crownOf(own: Ramp, variant: number, [spring, autumn]: readonly [string, string], winter: Ramp): Course {
  const { open, green, turning, red, bare } = leafTimes(variant);
  const [young, old] = [spring, autumn].map(buildRamp);
  const change = isBlossom(spring) ? LEAF_FADE.blossom : LEAF_FADE.green;
  return [
    [open - LEAF_FADE.open, winter], [open + LEAF_FADE.open, young], [green - change, young], [green + change, own],
    [turning, own], [red, old], [bare - LEAF_FADE.open, old], [bare + LEAF_FADE.open, winter],
  ];
}

/** Without leaves a crown keeps only a hint of its light and shadow. */
const softened = ({ hex, pixels }: Ramp, steps: readonly number[]): Ramp => ({ hex: steps.map((k) => hex[k]), pixels: Uint32Array.from(steps, (k) => pixels[k]) });
const TWIGS = buildRamp(FOLIAGE.twigs);
const wintry = (id: RampId): Ramp => softened(buildRamp(GROUND_TURNS[id]?.[3] ?? BASE_COLORS[id]), [1, 2, 2, 2, 3]);
const barely = (bark: RampId): Record<(typeof BARED)[number], Ramp> => ({
  limb: ramp(bark), twig: softened(TWIGS, [0, 1, 2, 2, 3]), floor: wintry('forestFloor'), grass: wintry('grassland'),
});

const ids: InkId[] = [];
const inks: Ink[] = [];
const add = (id: InkId, own: Ramp, course: Course | null): void => {
  ids.push(id);
  inks.push({ own, course });
};

for (const id of Object.keys(BASE_COLORS) as RampId[]) {
  const turn = GROUND_TURNS[id];
  add(id, id === 'snow' ? SNOW : ramp(id), turn ? courseOf(ramp(id), turn) : null);
}
add('blade', ramp('grassland'), null);
for (const [leaf, bark] of [['oakLeaf', 'bark'], ['birchLeaf', 'birchBark']] as const) {
  const winter = barely(bark);
  for (const v of [0, 1, 2, 3] as const) {
    add(`${leaf}:${v}`, ramp(leaf), crownOf(ramp(leaf), v, LEAF_TURNS[leaf][v], TWIGS));
    for (const what of BARED) add(`${what}:${leaf}:${v}`, ramp(leaf), crownOf(ramp(leaf), v, LEAF_TURNS[leaf][v], winter[what]));
  }
}
for (const id of PETALS) add(`petal:${id}`, ramp(id), courseOf(ramp(id), WITHERED));

/** Number of an ink; its five steps are neighbors. */
export function ink(id: InkId): number {
  const index = ids.indexOf(id);
  if (index < 0) throw new Error(`No ink for ${id}`);
  return index;
}
export const stepCode = (index: number, step: number): Code => INKS_AT + index * 5 + step;
/** Codes of the five steps of an ink, dark to light. */
export const codesOf = (id: InkId): Uint16Array => Uint16Array.from({ length: 5 }, (_, step) => stepCode(ink(id), step));
export const BIOME_INK = Uint8Array.from(BIOMES, (b) => ink(b.ramp));

/** The sea and its foam look the same all year. */
export const isTimeless = (code: Code): boolean => code >>> 14 === LIES.never >> 14 && (code & CODE_MASK) < INKS_AT;

/** Everything above comes three times: plain, in the edge of a shadow, and in the shadow. Single colors follow. */
const PLAIN = INKS_AT + inks.length * 5;
export const EDGE_SHADE = PLAIN;
const SINGLES = PLAIN * 3;

/** The colors of the moment, by code; and what is seen instead where snow lies. */
export const PAINT = new Uint32Array(CODE_MASK + 1);
export const FROST = new Uint32Array(CODE_MASK + 1);

/** Grass and stones shine through thin snow as soft relief. */
const DRIFT = [1, 2, 2, 3, 3];
const singles = new Map<Pixel, Code>();
const frosted = new Map<number, Code>();
/** The next code that has no color yet. */
let free = SINGLES;
/** Colors of images that are drawn with ramps: the first ink that has it wins. */
const known = new Map<Pixel, Code>();

function shadeAll(table: Uint32Array): void {
  for (let k = 0; k < PLAIN; k++) {
    table[k + PLAIN] = blendPixel(SHADOW_EDGE_PIXEL, table[k]);
    table[k + PLAIN * 2] = blendPixel(SHADOW_PIXEL, table[k]);
  }
}

for (const [k, hex] of FIXED.entries()) PAINT[k] = FROST[k] = hexToPixel(hex);
for (const [k, hex] of ICE.entries()) FROST[RIVER_AT + k] = hexToPixel(hex);
for (const [k, hex] of SEA_ICE.entries()) FROST[k] = hexToPixel(hex);
for (const [k, hex] of SHORE_ICE.entries()) FROST[WATER.length + k] = hexToPixel(hex);
for (let k = 0; k < POOL.length; k++) FROST[RIVER_AT + RIVER.length + k] = hexToPixel(ICE[k === 0 ? 0 : 3 - k]);
for (const [i, { own, course }] of inks.entries()) {
  // Where snow lies, crowns have shed their leaves: limbs and twigs stay dark, a crown in one color is white on top.
  const wood = /^(limb|twig):/.test(ids[i]) ? 5 : /^\w+Leaf:/.test(ids[i]) ? 3 : 0;
  for (let step = 0; step < 5; step++) {
    const code = stepCode(i, step);
    PAINT[code] = own.pixels[step];
    FROST[code] = step < wood && course ? course[0][1].pixels[step] : SNOW.pixels[DRIFT[step]];
    if (!known.has(own.pixels[step])) known.set(own.pixels[step], code);
  }
}
shadeAll(PAINT);
shadeAll(FROST);
/** The table of high summer: what a world looks like before its time begins. */
export const SUMMER = PAINT.slice(0, SINGLES);

const brightness = (p: Pixel): number => ((p & 255) * 0.3 + ((p >> 8) & 255) * 0.59 + ((p >> 16) & 255) * 0.11) / 255;

/** Code of any color. Colors of ramps have one already, others get one of their own; it never changes with the season. */
export function colorCode(pixel: Pixel): Code {
  const code = known.get(pixel) ?? singles.get(pixel);
  if (code !== undefined) return code;
  if (free > CODE_MASK) return nearest(pixel);
  singles.set(pixel, free);
  return pair(pixel, SNOW.pixels[Math.min(3, 1 + Math.floor(brightness(pixel) * 4))]);
}

/** Code of a color that never changes, except for `frost` where snow lies on it. */
export function frostCode(pixel: Pixel, frost: Pixel): Code {
  // Two colors as one number that a float still holds exactly.
  const key = (pixel & 0xffffff) * 0x1000000 + (frost & 0xffffff);
  let code = frosted.get(key);
  if (code !== undefined) return code;
  code = free > CODE_MASK ? colorCode(pixel) : pair(pixel, frost);
  frosted.set(key, code);
  return code;
}

function pair(pixel: Pixel, frost: Pixel): Code {
  PAINT[free] = pixel;
  FROST[free] = frost;
  return free++;
}

/** After thousands of banners a new color has to share the code of the one most like it. */
function nearest(pixel: Pixel): Code {
  let best = SINGLES;
  let least = Infinity;
  for (const [other, code] of singles) {
    const d = Math.abs((pixel & 255) - (other & 255)) + Math.abs(((pixel >> 8) & 255) - ((other >> 8) & 255)) + Math.abs(((pixel >> 16) & 255) - ((other >> 16) & 255));
    if (d >= least) continue;
    least = d;
    best = code;
  }
  return best;
}

/** Throws a shadow over what is painted already. */
export function shadeCode(under: Code, full: boolean): Code {
  const lies = under & ~CODE_MASK;
  const k = under & CODE_MASK;
  if (k >= SINGLES) {
    const shadow = full ? SHADOW_PIXEL : SHADOW_EDGE_PIXEL;
    return lies | frostCode(blendPixel(shadow, PAINT[k]), blendPixel(shadow, FROST[k]));
  }
  return lies | ((k % PLAIN) + (full ? 2 : Math.max(1, Math.floor(k / PLAIN))) * PLAIN);
}

const looks: Array<Uint32Array | undefined> = [];

/** Colors of all inks at one of the `SEASON_LOOK.steps` moments of a year. Made when they are first needed. */
export function lookAt(step: number): Uint32Array {
  const ready = looks[step];
  if (ready) return ready;
  const table = SUMMER.slice();
  const time = (step / SEASON_LOOK.steps) * 4;
  for (const [i, { course }] of inks.entries()) if (course) table.set(colorsAt(course, time).pixels, stepCode(i, 0));
  shadeAll(table);
  looks[step] = table;
  return table;
}

function colorsAt(course: Course, time: number): Ramp {
  const next = course.findIndex(([at]) => at > time);
  const [to, after] = course[next < 0 ? 0 : next];
  const [from, before] = course.at(next < 0 ? -1 : next - 1) ?? course[0];
  // The year is a circle: before the first moment comes the last one.
  const span = to > from ? to - from : to - from + 4;
  const gone = time >= from ? time - from : time - from + 4;
  return after === before ? after : mixRamp(before, after, gone / span);
}

/** Exchanges the table. */
export function setLook(step: number): void {
  PAINT.set(lookAt(step));
}
