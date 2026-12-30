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
  glacier: '#a9d0e2',
  hills: '#8a9a5b',
  rock: '#7a7470',
  peaks: '#a8a29c',
  soil: '#8b6a43',
  ash: '#3a3433',
  lava: '#ff6a1a',
  ember: '#ffb347',
  basalt: '#4d4753',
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
  spruceLeaf: '#467c79',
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
  // Peoples.
  skinFair: '#e6b08a',
  skinTan: '#bd8054',
  skinBrown: '#83563c',
  skinElf: '#efd0ae',
  skinDusk: '#a3867e',
  skinDwarf: '#d9967a',
  skinOrc: '#5d7f3f',
  skinMire: '#4b7563',
  skinStone: '#8b8a63',
  skinSick: '#a3ab66',
  skinDead: '#8a9c86',
  hairBlack: '#4a3f58',
  hairBrown: '#74492f',
  hairBlond: '#dfb65c',
  hairRed: '#bf5a30',
  hairSilver: '#cdd2de',
  hairMoss: '#7f9455',
  linen: '#b59e78',
  leather: '#7d5a3e',
  // What they build with.
  plaster: '#dccaa2',
  timber: '#875a38',
  plank: '#aa7c4c',
  thatch: '#cda650',
  roofRed: '#c2503a',
  slate: '#5c6a84',
  masonry: '#9a948c',
  marble: '#d6d3cb',
  livingWood: '#8d6f4c',
  leafRoof: '#5c9a4a',
  silverLeaf: '#6fb0a6',
  hide: '#b58a5e',
  hideRed: '#a14a38',
  iron: '#77828f',
  bronze: '#c98a45',
  steel: '#a8b7c8',
  copper: '#c4653f',
  wrought: '#8d8a80',
  brightSteel: '#d3dde6',
  blueSteel: '#7f9fd6',
  night: '#2a2a40',
  glow: '#ffb648',
  cloud: '#8b93a7',
} as const;
export type RampId = keyof typeof BASE_COLORS;

/** No pure black, no pure white: every ramp stays between these two. */
export const INK = '#141220';
export const HIGHLIGHT = '#fff6e0';

/** Fallen snow, from its shaded folds to where the sun lies on it. Near-white has no room above the middle, so it is bluer below. */
export const SNOWFALL = ['#98abc6', '#b9cadd', '#d6e2ec', '#eef3f7', HIGHLIGHT] as const;

/** Everything on the ground casts the same soft shadow. */
export const SHADOW = '#0b0a14';
export const SHADOW_ALPHA = 0.28;

/** Banners of the kingdoms, in OKLCH (section 4.2). */
export const KINGDOM_COLORS = { firstHue: 25, chroma: [0.13, 0.16], lightness: [0.62, 0.7] } as const;

export const RAMP_STEPS = 5;
/** OKLCH ramp construction: per-step lightness, chroma falloff and hue rotation. */
export const RAMP_LIGHTNESS_STEP = 0.075;
export const RAMP_CHROMA_FALLOFF = 0.12;
export const RAMP_SHADOW_HUE = 265;
export const RAMP_SHADOW_TURN = 7;
export const RAMP_LIGHT_HUE = 85;
export const RAMP_LIGHT_TURN = 5;
