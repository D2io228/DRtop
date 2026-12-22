import { BIOMES, HIGHLIGHT, INK, RESOURCES, type RampId } from '../engine/config';
import { hexToPixel, mixHex, ramp, type Pixel } from './Palette';

/** Every ramp the ground can use, packed into one table: color = GROUND[ink * 5 + step]. */
const INKS = [
  ...new Set<RampId>([
    ...BIOMES.map((b) => b.ramp),
    'soil', 'rock', 'ash', 'ember', 'foam', 'bark', 'bone', 'gold', 'blossom', 'info', 'peaks', 'shallow',
    ...RESOURCES.map((r) => r.ramp),
  ]),
];

export const ink = (id: RampId): number => {
  const index = INKS.indexOf(id);
  if (index < 0) throw new Error(`No ground ink for ${id}`);
  return index;
};

export const GROUND = new Uint32Array(INKS.length * 5);
for (let i = 0; i < INKS.length; i++) GROUND.set(ramp(INKS[i]).pixels, i * 5);

// Near-white ramps have no room above the middle, so snow is lit from a darker, bluer middle.
GROUND.set(
  ['#98abc6', '#b9cadd', '#d6e2ec', '#eef3f7', HIGHLIGHT].map((hex) => hexToPixel(hex)),
  ink('snow') * 5,
);

/** Ink of each biome. */
export const BIOME_INK = Uint8Array.from(BIOMES, (b) => ink(b.ramp));

const shallow = ramp('shallow').hex;
const ocean = ramp('ocean').hex;
const deep = ramp('deepOcean').hex;

/** Shore → abyss → void. The first steps let the sand shine through. */
export const WATER_STEPS = Uint32Array.from(
  [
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
  ],
  (hex) => hexToPixel(hex),
);
export const WATER_LAST = WATER_STEPS.length - 1;
/** Step of the deepest natural sea; the ones after it belong to the edge of the world. */
export const WATER_ABYSS = 8;

/** Swamp pools: water stained by peat; rim, body, reflection. */
export const POOL_PIXELS = Uint32Array.from(
  [mixHex(shallow[1], ramp('swamp').hex[1], 0.6), mixHex(shallow[1], ramp('swamp').hex[2], 0.35), mixHex(shallow[3], ramp('swamp').hex[4], 0.45)],
  (hex) => hexToPixel(hex),
);

export const FOAM_PIXEL: Pixel = hexToPixel(mixHex(shallow[4], ramp('foam').hex[2], 0.7));
export const FOAM_BRIGHT: Pixel = hexToPixel(ramp('foam').hex[3]);
export const LAKE_LIGHT: Pixel = hexToPixel(mixHex(shallow[4], ramp('foam').hex[2], 0.25));

/** Rivers: bank handled by the ground, then edge, body and deep middle; frozen ones; plume at the mouth. */
export const RIVER_PIXELS = Uint32Array.from(
  [mixHex(shallow[1], ocean[2], 0.3), shallow[3], shallow[2], mixHex(shallow[4], ramp('beach').hex[3], 0.35)],
  (hex) => hexToPixel(hex),
);
export const ICE_PIXELS = Uint32Array.from(
  ['#8fb0cc', '#d3e5ef', '#b9d3e4', '#b9d3e4'],
  (hex) => hexToPixel(hex),
);
