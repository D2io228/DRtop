/** The void around the world: a dithered nebula with a few stars. */
export const VOID = {
  /** CSS pixels per backdrop pixel. */
  cellPx: 4,
  /** Side of the tileable noise texture; must be a power of two. */
  textureSize: 256,
  noiseScale: 3.2,
  octaves: 4,
  /** Texture pixels per second for the two noise layers. */
  driftA: [1.1, 0.45],
  driftB: [-0.7, 0.8],
  /** How far layer A bends layer B (bit shift: smaller bends more). */
  warpShift: 1,
  /** Field strength of the north-west light and of the corner falloff. */
  dawn: 150,
  dusk: 130,
  /** Glow that follows the pointer: radius in backdrop pixels, strength, easing (ms). */
  glowRadius: 34,
  glowStrength: 120,
  glowEaseMs: 160,
  /** Rows are repainted in turns: each frame paints every Nth row. */
  slices: 2,
  starSpacing: 19,
  starChance: 0.55,
  brightStarChance: 0.12,
} as const;
