import { THING, THINGS, TREES, type RampId } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import type { Solid } from './solids';

/** Directions of the long axis over half a turn, and pictures of one turn around it. */
export const AXES = 8;
export const ROLLS = 8;
/** Different ones of each kind. */
export const VARIANTS = THINGS.map((key) => (key === 'boulder' || key === 'plank' || key === 'floe' || key === 'thatch' ? 3 : 2));

/** Rocks of boulders: grey with moss, basalt, sandstone. */
const ROCKS: readonly RampId[] = ['rock', 'basalt', 'desert'];
/** Few large faces: a stone, not a ball. */
const FACES = 13;

const roll = (a: number, b: number, salt: number): number => hash01(Math.round(a), Math.round(b), salt);

/** Faces of a rough stone: directions spread over the sphere, each cut a little deeper or less. */
function stone(size: number, look: number, variant: number): Solid {
  const seed = 600 + look * 40 + variant * 7 + Math.round(size * 10);
  const r = 4.1 * size + 0.1;
  const faces: Array<readonly [number, number, number, number, number]> = [];
  for (let k = 0; k < FACES; k++) {
    const up = 1 - (2 * (k + 0.5)) / FACES + (roll(k, 0, seed) - 0.5) * 0.2;
    const a = k * 2.4 + (roll(k, 1, seed) - 0.5) * 0.7;
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    faces.push([Math.cos(a) * flat, Math.sin(a) * flat, up, r * (0.74 + roll(k, 2, seed) * 0.2), roll(k, 3, seed)]);
  }
  let nearest = 0;
  const distance = (u: number, s: number, w: number): number => {
    let most = Math.hypot(u, s, w) - r;
    nearest = -1;
    for (let k = 0; k < FACES; k++) {
      const [a, b, c, cut] = faces[k];
      const d = u * a + s * b + w * c - cut;
      if (d <= most) continue;
      most = d;
      nearest = k;
    }
    return most;
  };
  return {
    distance,
    paint: (u, s, w) => {
      distance(u, s, w);
      const mark = nearest < 0 ? 0.5 : faces[nearest][4];
      const grain = roll(u * 2, s * 2 + w * 3, seed);
      // Bands of sand, laid down one upon the other.
      if (look === 2) return ['desert', (Math.abs(((w + u * 0.25 + 40) % 3.4) - 1.7) < 0.55 ? -1 : 0) + (mark < 0.2 ? -1 : 0)];
      if (look === 0 && size > 0.8 && mark > 0.8 && grain < 0.8) return ['hills', 0];
      return [ROCKS[look] ?? 'rock', (mark < 0.25 ? -1 : mark > 0.7 ? 1 : 0) + (grain > 0.95 ? -1 : 0)];
    },
    rest: r * 0.88,
    reach: r,
    hard: true,
  };
}

/** A trunk: bark around it, rings at its ends, and the stumps of two branches. */
function log(size: number, species: number, variant: number): Solid {
  const r = 1.95 * size;
  const half = (variant === 0 ? 6.3 : 5.3) * size;
  const bark = TREES[species]?.bark ?? 'bark';
  const birch = bark === 'birchBark';
  const palm = TREES[species]?.key === 'palm';
  const stubs: Array<readonly [number, number, number]> = palm || bark === 'cactus' ? [] : [[half * 0.35, 0.7, r + 1.3], [-half * 0.45, 3.6 + variant, r + 0.9]];
  return {
    distance: (u, s, w) => {
      let d = Math.max(Math.hypot(s, w) - r, Math.abs(u) - half);
      for (const [at, a, far] of stubs) {
        const out = s * Math.sin(a) + w * Math.cos(a);
        d = Math.min(d, Math.max(Math.hypot(u - at, s * Math.cos(a) - w * Math.sin(a)) - 0.62, out - far, -out));
      }
      return d;
    },
    paint: (u, s, w) => {
      const far = Math.hypot(s, w);
      if (Math.abs(u) > half - 0.35 && far < r * 1.1) return far < r * 0.4 ? ['plank', -1] : ['plank', 1];
      if (far > r * 1.25) return [bark, 1];
      const at = Math.floor(((Math.atan2(s, w) / Math.PI + 1) * 7) / 2);
      if (birch) return roll(at, u * 0.8, 31) < 0.15 ? ['ash', 1] : [bark, 0];
      if (palm) return [bark, Math.floor(u + 30) % 3 === 0 ? -1 : 0];
      return [bark, roll(at, u * 0.45, 37) < 0.42 ? -1 : roll(at, u * 0.45, 41) > 0.84 ? 1 : 0];
    },
    rest: r,
    reach: half + 1.2,
  };
}

function plank(variant: number): Solid {
  const half = [5.2, 4, 5.8][variant];
  const wide = [1.35, 1.6, 1.1][variant];
  return {
    // One end is splintered.
    distance: (u, s, w) => Math.max(Math.abs(s) - wide, Math.abs(w) - 0.5, -u - half, u - half + (variant === 2 ? 0 : (s + wide) * 0.8)),
    paint: (u, s) => (Math.abs(u) > half - 1.1 && Math.abs(s) < 0.5 && variant !== 1 ? ['iron', -1] : ['plank', roll(u * 0.4, s, 53) < 0.3 ? -1 : 0]),
    rest: 0.5,
    reach: half + 0.4,
    hard: true,
  };
}

function barrel(variant: number): Solid {
  const half = 3.1;
  const radius = (u: number): number => 2.55 - 0.055 * u * u;
  return {
    distance: (u, s, w) => Math.max(Math.hypot(s, w) - radius(u), Math.abs(u) - half) * 0.95,
    paint: (u, s, w) => {
      const far = Math.hypot(s, w);
      if (Math.abs(u) > half - 0.35 && far < 1.7) return ['plank', Math.abs(s) < 0.5 ? -1 : 0];
      if (Math.abs(Math.abs(u) - 1.9) < 0.5) return [variant === 0 ? 'iron' : 'bronze', 0];
      const stave = Math.floor((Math.atan2(s, w) / Math.PI + 1) * 5);
      // The bung shows that it rolls.
      if (Math.abs(u) < 0.7 && stave === 5) return ['bark', -1];
      return [variant === 0 ? 'timber' : 'plank', stave % 2 === 0 ? 0 : -1];
    },
    rest: 2.45,
    reach: half + 1,
  };
}

function crate(variant: number): Solid {
  const [a, b, c] = variant === 0 ? [3.1, 2.8, 2.6] : [3.5, 2.5, 2.1];
  const [frame, board]: readonly RampId[] = variant === 0 ? ['plank', 'timber'] : ['driftwood', 'plank'];
  return {
    distance: (u, s, w) => Math.max(Math.abs(u) - a, Math.abs(s) - b, Math.abs(w) - c),
    paint: (u, s, w) => {
      // On which of its faces is it? The frame runs around each of them.
      const [du, ds, dw] = [a - Math.abs(u), b - Math.abs(s), c - Math.abs(w)];
      const edges = [du, ds, dw].sort((p, q) => p - q);
      if (edges[1] < 0.85) return [frame, 0];
      const along = dw === edges[0] ? s : w;
      return [board, Math.floor((along + 20) / 1.4) % 2 === 0 ? 0 : -1];
    },
    rest: c,
    reach: a + b * 0.6,
    hard: true,
  };
}

function thatch(variant: number): Solid {
  const [a, b, c] = [[3.4, 2.1, 1], [2.7, 2.4, 1.2], [3.8, 1.6, 0.9]][variant];
  return {
    distance: (u, s, w) => (Math.hypot(u / a, s / b, w / c) - 1 - (roll(s * 2, 1, 61 + variant) - 0.5) * 0.35) * c * 0.8,
    paint: (u, s) => ['thatch', roll(s * 2.4, u * 0.35, 67) < 0.3 ? -1 : roll(s * 2.4, u * 0.3, 71) > 0.8 ? 1 : 0],
    rest: c * 0.8,
    reach: a + 0.8,
  };
}

/** A sheet of ice with broken sides. */
function floe(size: number, variant: number): Solid {
  const r = 5.3 * size;
  const sides: Array<readonly [number, number, number]> = [];
  for (let k = 0; k < 7; k++) {
    const a = ((k + roll(k, variant, 73) * 0.7) * Math.PI * 2) / 7;
    sides.push([Math.cos(a), Math.sin(a), r * (0.72 + roll(k, variant, 79) * 0.28)]);
  }
  const thick = 1.5 * Math.sqrt(size);
  return {
    distance: (u, s, w) => {
      let d = Math.abs(w) - thick;
      for (const [a, b, far] of sides) d = Math.max(d, u * a + s * b - far);
      return d;
    },
    paint: (u, s, w) => (w > thick - 0.4 ? ['snow', roll(u * 0.6, s * 0.6, 83 + variant) < 0.16 ? -1 : 0] : ['foam', w < 0 ? -2 : -1]),
    rest: thick,
    reach: r + 0.5,
    hard: true,
  };
}

function wheel(): Solid {
  const r = 3.3;
  return {
    distance: (u, s, w) => {
      const far = Math.hypot(s, w);
      const spokes = Math.min(Math.abs(s), Math.abs(w)) - 0.45;
      return Math.max(Math.abs(u) - 0.55, far - r, Math.min(r - 1.05 - far, spokes, far - 0.9));
    },
    paint: (_, s, w) => {
      const far = Math.hypot(s, w);
      return far > r - 0.25 ? ['iron', 1] : far < 0.9 ? ['bark', 0] : ['timber', s > 0 && w > 0 ? 1 : 0];
    },
    rest: r,
    reach: r + 0.4,
  };
}

function hay(): Solid {
  const r = 3.1;
  const half = 2.9;
  return {
    distance: (u, s, w) => Math.max(Math.hypot(s, w) - r - (roll(u * 2, Math.atan2(s, w) * 3, 89) - 0.5) * 0.4, Math.abs(u) - half) * 0.9,
    paint: (u, s, w) => {
      const far = Math.hypot(s, w);
      // Wound up like a carpet.
      if (Math.abs(u) > half - 0.4) return ['thatch', (far + (Math.atan2(s, w) / Math.PI) * 0.8 + 9) % 1.6 < 0.7 ? -1 : 1];
      const at = Math.atan2(s, w) * 3.2;
      return ['thatch', Math.abs(Math.abs(u) - 1.4) < 0.35 ? -2 : roll(at, u, 97) < 0.3 ? -1 : 0];
    },
    rest: r,
    reach: half + r * 0.55,
  };
}

/** The same body, lying on its side: a wheel that has fallen over. */
const toppled = (solid: Solid, rest: number): Solid => ({
  ...solid, rest,
  distance: (u, s, w) => solid.distance(w, u, s),
  paint: (u, s, w) => solid.paint(w, u, s),
});

/** The shape of a body. `flat` = a wheel that no longer rolls. */
export function shapeOf(kind: number, size: number, look: number, variant: number, flat: boolean): Solid {
  switch (kind) {
    case THING.boulder: return stone(size, look, variant);
    case THING.plank: return plank(variant);
    case THING.barrel: return barrel(variant);
    case THING.crate: return crate(variant);
    case THING.thatch: return thatch(variant);
    case THING.floe: return floe(size, variant);
    case THING.wheel: return flat ? toppled(wheel(), 0.55) : wheel();
    case THING.hay: return hay();
    default: return log(size, look, variant);
  }
}

/** Seen from above, where one is only a dot. */
export const DOTS: readonly [RampId, number][] = THINGS.map((key) => ({
  log: ['bark', 3], boulder: ['rock', 4], plank: ['plank', 3], barrel: ['timber', 3], crate: ['plank', 4],
  thatch: ['thatch', 3], floe: ['snow', 4], wheel: ['timber', 3], hay: ['thatch', 4],
} as const)[key] as [RampId, number]);
