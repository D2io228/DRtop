import { BIOMES, SHADING, type BiomeKey } from '../engine/config';
import { hash01, Rng } from '../engine/Rng';

/** Textures tile every 64 native pixels and hold shade offsets in ramp steps. */
export const TEX_SIZE = 64;
export const TEX_MASK = TEX_SIZE - 1;
const AREA = TEX_SIZE * TEX_SIZE;
/** Art, not world data: always the same, whatever the seed of the world. */
const ART_SEED = 20;

const at = (x: number, y: number): number => ((y & TEX_MASK) << 6) | (x & TEX_MASK);

/** Value noise that repeats after `size` pixels; `cell` must divide it. Returns 0..1. */
export function tiledNoise(x: number, y: number, cell: number, salt: number, size: number = TEX_SIZE): number {
  const n = size / cell;
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const u = x / cell - gx;
  const v = y / cell - gy;
  const su = u * u * (3 - 2 * u);
  const sv = v * v * (3 - 2 * v);
  const node = (i: number, j: number): number => hash01(((i % n) + n) % n, ((j % n) + n) % n, salt);
  const top = node(gx, gy) * (1 - su) + node(gx + 1, gy) * su;
  const bottom = node(gx, gy + 1) * (1 - su) + node(gx + 1, gy + 1) * su;
  return top * (1 - sv) + bottom * sv;
}

type Painter = (tex: Int8Array, rng: Rng) => void;

function fill(tex: Int8Array, shade: (x: number, y: number) => number): void {
  for (let y = 0; y < TEX_SIZE; y++) for (let x = 0; x < TEX_SIZE; x++) tex[at(x, y)] = shade(x, y);
}

/** Drops `count` marks at least `gap` pixels apart (dart throwing), so they look scattered, not random. */
function scatter(rng: Rng, count: number, gap: number, mark: (x: number, y: number) => void): void {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let tries = 0; tries < count * 12 && xs.length < count; tries++) {
    const x = rng.int(0, TEX_MASK);
    const y = rng.int(0, TEX_MASK);
    const free = xs.every((px, i) => {
      const dx = Math.min(Math.abs(px - x), TEX_SIZE - Math.abs(px - x));
      const dy = Math.min(Math.abs(ys[i] - y), TEX_SIZE - Math.abs(ys[i] - y));
      return dx * dx + dy * dy >= gap * gap;
    });
    if (!free) continue;
    xs.push(x);
    ys.push(y);
    mark(x, y);
  }
}

const grass: Painter = (tex, rng) => {
  scatter(rng, 170, 3.6, (x, y) => {
    // A tuft: two or three light blades over a dark foot.
    tex[at(x, y)] = -1;
    tex[at(x + 1, y)] = -1;
    tex[at(x, y - 1)] = 1;
    tex[at(x + 1, y - 1)] = 0;
    if (rng.chance(0.6)) tex[at(x + 2, y - 1)] = 1;
    if (rng.chance(0.45)) tex[at(x, y - 2)] = 1;
  });
};

const dryGrass: Painter = (tex, rng) => {
  fill(tex, (x, y) => (tiledNoise(x, y, 4, 7) < 0.24 ? -1 : 0));
  scatter(rng, 90, 5, (x, y) => {
    tex[at(x, y)] = -2;
    for (let k = 1; k <= 3; k++) tex[at(x + (k === 3 ? 1 : 0), y - k)] = k === 3 ? 2 : 1;
    if (rng.chance(0.5)) tex[at(x + 2, y - 1)] = 1;
  });
};

const sand: Painter = (tex, rng) => {
  scatter(rng, 120, 3, (x, y) => (tex[at(x, y)] = rng.chance(0.55) ? -1 : 1));
};

const dunes: Painter = (tex, rng) => {
  fill(tex, (x, y) => {
    // Wind ripples: warped diagonal waves with one light crest and one dark trough.
    const bend = tiledNoise(x, y, 16, 13) * 9 + tiledNoise(x, y, 8, 14) * 3;
    const phase = (((y * 2 + x + bend * 2) % 16) + 16) % 16;
    if (tiledNoise(x, y, 8, 15) < 0.34) return 0;
    return phase < 2 ? 1 : phase >= 7 && phase < 9 ? -1 : 0;
  });
  scatter(rng, 40, 5, (x, y) => (tex[at(x, y)] = -1));
};

const soil: Painter = (tex, rng) => {
  fill(tex, (x, y) => (tiledNoise(x, y, 4, 17) < 0.3 ? -1 : 0));
  scatter(rng, 90, 4, (x, y) => {
    tex[at(x, y)] = 1;
    tex[at(x + 1, y)] = 1;
    tex[at(x, y + 1)] = -1;
    tex[at(x + 1, y + 1)] = -2;
  });
};

const litter: Painter = (tex, rng) => {
  fill(tex, (x, y) => (tiledNoise(x, y, 4, 19) < 0.26 ? -1 : 0));
  scatter(rng, 170, 3, (x, y) => {
    tex[at(x, y)] = rng.chance(0.5) ? 1 : -1;
    if (rng.chance(0.5)) tex[at(x + 1, y)] = tex[at(x, y)];
  });
};

/** Facets: each pixel belongs to the nearest seed point (Worley, 1996); borders become cracks. */
const rock: Painter = (tex, rng) => {
  const n = 26;
  const px = Array.from({ length: n }, () => rng.range(0, TEX_SIZE));
  const py = Array.from({ length: n }, () => rng.range(0, TEX_SIZE));
  const tone = Array.from({ length: n }, () => rng.int(-1, 1));
  fill(tex, (x, y) => {
    let first = Infinity;
    let second = Infinity;
    let cell = 0;
    for (let i = 0; i < n; i++) {
      const ax = Math.abs(px[i] - x);
      const ay = Math.abs(py[i] - y);
      const dx = Math.min(ax, TEX_SIZE - ax);
      const dy = Math.min(ay, TEX_SIZE - ay) * 1.35;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < first) {
        second = first;
        first = d;
        cell = i;
      } else if (d < second) second = d;
    }
    if (second - first < 0.85) return -2;
    // The north-west flank of every facet catches light.
    const wx = ((x - px[cell] + TEX_SIZE * 1.5) % TEX_SIZE) - TEX_SIZE / 2;
    const wy = ((y - py[cell] + TEX_SIZE * 1.5) % TEX_SIZE) - TEX_SIZE / 2;
    return Math.max(-1, Math.min(1, tone[cell] + (wx + wy < -4 ? 1 : wx + wy > 5 ? -1 : 0)));
  });
};

const snow: Painter = (tex, rng) => {
  fill(tex, (x, y) => {
    const drift = tiledNoise(x, y, 8, 23) * 0.6 + tiledNoise(x, y, 4, 24) * 0.4;
    return drift > 0.74 ? 1 : 0;
  });
  scatter(rng, 26, 8, (x, y) => (tex[at(x, y)] = 2));
};

/** Old ice: it bends where its middle runs ahead of its edges, and splits there. */
const glacier: Painter = (tex) => {
  fill(tex, (x, y) => {
    const bend = y + Math.round(7 * Math.sin((x / TEX_SIZE) * Math.PI * 2) + 2 * Math.sin((x / TEX_SIZE) * Math.PI * 6));
    const line = ((bend % 16) + 16) % 16;
    const open = tiledNoise(x, y, 16, 61) > 0.54;
    if (open && line === 0) return -2;
    if (open && line === 1) return 1;
    return tiledNoise(x, y, 8, 62) > 0.66 ? 1 : 0;
  });
};

/** Reeds and moss; the pools between them come from the patch pattern. */
const marsh: Painter = (tex, rng) => {
  litter(tex, rng);
  scatter(rng, 60, 6, (x, y) => {
    tex[at(x, y)] = -2;
    tex[at(x, y - 1)] = 1;
    tex[at(x, y - 2)] = 2;
  });
};

/** Cooled lava: ropes that were pushed together while they set, broken into slabs, with the bubbles of its gas. */
const slag: Painter = (tex, rng) => {
  fill(tex, (x, y) => {
    const bend = tiledNoise(x, y, 16, 43) * 15 + tiledNoise(x, y, 8, 44) * 5;
    const rope = (((y * 2 + x + bend) % 8) + 8) % 8;
    const slab = tiledNoise(x, y, 16, 45);
    // The seams between two slabs stay open and dark.
    if (Math.abs(slab - 0.5) < 0.022) return -2;
    if (tiledNoise(x, y, 8, 46) < 0.36) return slab > 0.5 ? 0 : -1;
    return rope < 2 ? 1 : rope >= 5 && rope < 7 ? -1 : 0;
  });
  scatter(rng, 54, 6, (x, y) => {
    tex[at(x, y)] = -2;
    tex[at(x + 1, y + 1)] = 1;
  });
};

const PAINTERS = { grass, dryGrass, sand, dunes, soil, litter, rock, snow, marsh, slag, glacier } as const;
export type TextureId = keyof typeof PAINTERS;
const ORDER = Object.keys(PAINTERS) as TextureId[];

/** All textures one after another: offset = TEXTURES[tex * 4096 + index]. */
export const TEXTURES = new Int8Array(ORDER.length * AREA);
for (let i = 0; i < ORDER.length; i++) {
  PAINTERS[ORDER[i]](TEXTURES.subarray(i * AREA, (i + 1) * AREA), new Rng(ART_SEED + i));
}

export const textureIndex = (id: TextureId): number => ORDER.indexOf(id);

const BIOME_TEXTURE: Record<BiomeKey, TextureId> = {
  none: 'soil', deepOcean: 'sand', ocean: 'sand', shallows: 'sand', lake: 'sand', beach: 'sand',
  desert: 'dunes', savanna: 'dryGrass', grassland: 'grass', forest: 'litter', jungle: 'litter', swamp: 'marsh',
  taiga: 'litter', tundra: 'grass', snow: 'snow', hills: 'grass', mountains: 'rock', peaks: 'snow', soil: 'soil', crater: 'rock', ashland: 'soil', basalt: 'slag',
};
export const BIOME_TEX = Uint8Array.from(BIOMES, (b) => textureIndex(BIOME_TEXTURE[b.key]));

/** Threshold pattern 0..255 for patchy cover: bare soil, ash, pools, foam segments. 256×256. */
export const PATCH_SHIFT = 8;
export const PATCH_MASK = 255;
export const PATCHES = new Uint8Array(1 << (2 * PATCH_SHIFT));
for (let y = 0; y <= PATCH_MASK; y++) {
  for (let x = 0; x <= PATCH_MASK; x++) {
    const v =
      tiledNoise(x, y, 16, 31, 256) * 0.55 + tiledNoise(x, y, 8, 32, 256) * 0.3 + tiledNoise(x, y, 2, 33, 256) * 0.15;
    PATCHES[(y << PATCH_SHIFT) | x] = Math.max(1, Math.min(254, (v - 0.5) * 420 + 128));
  }
}

/** Plates of ice, on the same grid: how far a pixel lies from the edge of its plate, 0 = right at it. */
export const PLATES = new Uint8Array(PATCHES.length);
{
  const cells = 8;
  const size = (PATCH_MASK + 1) / cells;
  const wrap = (n: number): number => (n + cells) % cells;
  for (let y = 0; y <= PATCH_MASK; y++) {
    for (let x = 0; x <= PATCH_MASK; x++) {
      const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
      let [first, second] = [Infinity, Infinity];
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          const d = Math.hypot((gx + 0.1 + 0.8 * hash01(wrap(gx), wrap(gy), 34)) * size - x, (gy + 0.1 + 0.8 * hash01(wrap(gx), wrap(gy), 35)) * size - y);
          if (d < first) [first, second] = [d, first];
          else if (d < second) second = d;
        }
      }
      // Edges are a little ragged.
      PLATES[(y << PATCH_SHIFT) | x] = Math.min(255, Math.max(0, (second - first) * 9 + (hash01(x >> 1, y >> 1, 36) - 0.5) * 9));
    }
  }
}

export const MASK_VARIANTS = 4;

/**
 * Dual-grid masks: which pixels of a cell are covered when the corners in `bits` are (top left 1,
 * top right 2, bottom left 4, bottom right 8). Bilinear coverage plus value noise gives rounded,
 * organic edges. Noise fades out at the border, so neighboring cells always meet.
 * Index: ((bits * 4 + variant) * np + y) * np + x.
 */
export function buildMasks(np: number): Uint8Array {
  const masks = new Uint8Array(16 * MASK_VARIANTS * np * np);
  let i = 0;
  for (let bits = 0; bits < 16; bits++) {
    const corner = (b: number): number => ((bits >> b) & 1) as number;
    for (let variant = 0; variant < MASK_VARIANTS; variant++) {
      for (let y = 0; y < np; y++) {
        const v = (y + 0.5) / np;
        for (let x = 0; x < np; x++) {
          const u = (x + 0.5) / np;
          const top = corner(0) * (1 - u) + corner(1) * u;
          const bottom = corner(2) * (1 - u) + corner(3) * u;
          const cover = top * (1 - v) + bottom * v;
          const calm = Math.min(1, 6 * Math.min(u, v, 1 - u, 1 - v));
          const noise = blot(u * 3, v * 3, 41 + variant) - 0.5;
          masks[i++] = cover + noise * SHADING.maskNoise * 1.6 * calm > 0.5 ? 1 : 0;
        }
      }
    }
  }
  return masks;
}

function blot(x: number, y: number, salt: number): number {
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  const u = x - gx;
  const v = y - gy;
  const top = hash01(gx, gy, salt) * (1 - u) + hash01(gx + 1, gy, salt) * u;
  const bottom = hash01(gx, gy + 1, salt) * (1 - u) + hash01(gx + 1, gy + 1, salt) * u;
  return top * (1 - v) + bottom * v;
}
