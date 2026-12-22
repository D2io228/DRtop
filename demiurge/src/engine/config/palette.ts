/** Middle step of every color ramp (section 4.2 of the design document). */
export const BASE_COLORS = {
  deepOcean: '#173a5e',
  ocean: '#1f4e79',
  shallow: '#3b8fb8',
  foam: '#cfe9f2',
  beach: '#e3cf9a',
  desert: '#dcb96a',
  savanna: '#b5b04f',
  grassland: '#6fae4a',
  forestFloor: '#3f7d3a',
  jungle: '#2a6a3c',
  swamp: '#4a6b45',
  taiga: '#3d6b52',
  tundra: '#9aa98a',
  snow: '#eef3f7',
  hills: '#8a9a5b',
  rock: '#7a7470',
  peaks: '#a8a29c',
  soil: '#8b6a43',
  ash: '#3a3433',
  lava: '#ff6a1a',
  ember: '#ffb347',
  bark: '#6e4b32',
  wool: '#efe9dc',
  furBrown: '#8a5a3a',
  furGrey: '#7d808c',
  // Interface and backdrop ramps.
  gold: '#f2c14e',
  bone: '#c9c3b4',
  danger: '#e5534b',
  success: '#5fc77a',
  info: '#58a6ff',
  blossom: '#e58fb0',
  voidMist: '#2a2d5c',
  // Ore, plants and creatures.
  ironOre: '#b5613c',
  copperOre: '#3fae97',
  gems: '#b56fe0',
  oakLeaf: '#4f9a3f',
  birchLeaf: '#86b84a',
  birchBark: '#d9d3c4',
  driftwood: '#8f8275',
  pineLeaf: '#2f6e4f',
  palmLeaf: '#5fa53d',
  jungleLeaf: '#2f8a44',
  swampLeaf: '#5d7a45',
  cactus: '#4f9b57',
  berry: '#c8414f',
  furDeer: '#b07a4a',
  furWolf: '#6f7686',
  furPale: '#d8dbe2',
  furDark: '#5b4a4c',
  furFawn: '#c79a68',
  furBear: '#7a4f33',
  woolCream: '#dcc9a3',
  woolBlack: '#5a5360',
  scaleBlue: '#6f93b8',
  scaleRed: '#cf6f52',
  skinDark: '#4b4048',
  scale: '#c98a5a',
  bird: '#4a5268',
  cloud: '#8b93a7',
} as const;
export type RampId = keyof typeof BASE_COLORS;

/** No pure black, no pure white: every ramp stays between these two. */
export const INK = '#141220';
export const HIGHLIGHT = '#fff6e0';

/** Everything on the ground casts the same soft shadow. */
export const SHADOW = '#0b0a14';
export const SHADOW_ALPHA = 0.28;

export const RAMP_STEPS = 5;
/** OKLCH ramp construction: per-step lightness, chroma falloff and hue rotation. */
export const RAMP_LIGHTNESS_STEP = 0.075;
export const RAMP_CHROMA_FALLOFF = 0.12;
export const RAMP_SHADOW_HUE = 265;
export const RAMP_SHADOW_TURN = 7;
export const RAMP_LIGHT_HUE = 85;
export const RAMP_LIGHT_TURN = 5;
