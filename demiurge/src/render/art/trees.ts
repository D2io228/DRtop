import { FOLIAGE, LEAF_TURNS, STAGE, TREE, TREES } from '../../engine/config';
import { hash01, Rng } from '../../engine/Rng';
import { buildRamp, mixRamp, ramp, SNOW, type Pixel, type Ramp } from '../Palette';
import { boughs, type Wood } from './boughs';
import { Easel, type TreeImage } from './Easel';

export const TREE_VARIANTS = 4;
/** Slot after the life stages: berry bushes with ripe fruit. */
export const RIPE = 7;
export const TREE_SLOTS = 8;

/** What the year makes of a tree. The shape of the crown stays the same in all looks that have leaves. */
export const CROWN = { summer: 0, spring: 1, turning: 2, autumn: 3, bare: 4, dusted: 5, snowy: 6 } as const;
export const CROWNS = 7;

const berry = ramp('berry').pixels;
const ember = ramp('ember').pixels;

/** Trees that shed their leaves. The berry bush keeps them, like everything green in winter. */
const SHEDS = TREES.map(({ leaf }, species) => species !== TREE.berry && leaf in LEAF_TURNS);
export const sheds = (species: number): boolean => SHEDS[species];

/** The look a plant really has a picture for: evergreens and dead wood know only summer and snow. */
export const crownFor = (species: number, slot: number, look: number): number =>
  look >= CROWN.dusted || (sheds(species) && slot <= STAGE.old) ? look : CROWN.summer;

/** `bare` = the wood of a tree that has shed its leaves, null while it has some. */
type Painter = (easel: Easel, size: number, leaf: Uint32Array, bark: Uint32Array, bare: Wood | null) => void;

/** `size` 0 = sapling, 1 = mature, 2 = old. */
const PAINTERS: readonly Painter[] = [
  () => undefined,
  function oak(e, size, leaf, bark, bare) {
    const { rng } = e;
    if (size === 0) return sprout(e, leaf, bark, 2.1, bare);
    e.column(-1, 0, bare ? 4 : 6, bark);
    const r = size === 2 ? 3.9 : 3.3;
    const discs = [0, size === 2 ? 11 : 9.4, r];
    for (let n = 0; n < (size === 2 ? 5 : 4); n++) {
      const a = (n / (size === 2 ? 5 : 4)) * Math.PI * 2 + rng.float();
      discs.push(Math.cos(a) * r * 0.85, discs[1] + Math.sin(a) * r * 0.55 - 0.6, r * rng.range(0.6, 0.82));
    }
    if (bare) boughs(e, discs, 4.5, bare);
    else e.foliage(discs, leaf);
  },
  function birch(e, size, leaf, bark, bare) {
    const { rng } = e;
    if (size === 0) return sprout(e, leaf, bark, 1.7, bare);
    e.column(-1, 0, bare ? 6 : 8, bark);
    const dark = ramp('skinDark').pixels[1];
    for (let y = 1; y < 6; y += 2) e.dot(e.trunk, -1 + (y & 2 ? 1 : 0), y, dark);
    const top = size === 2 ? 13.6 : 11.6;
    const discs = [0, top, 2.5, rng.range(-1.6, -0.6), top - 3, 2.9, rng.range(0.8, 1.9), top - 4, 2.8, 0, top - 6, 2.4 + size * 0.2];
    if (bare) boughs(e, discs, 6.5, bare);
    else e.foliage(discs, leaf);
  },
  function pine(e, size, leaf, bark) {
    conifer(e, size, leaf, bark);
  },
  function palm(e, size, leaf, bark) {
    const { rng, k } = e;
    const lean = rng.chance(0.5) ? 3 : -3;
    const tall = size === 0 ? 3 : size === 1 ? 10 : 12;
    e.column(-1, 0, tall, bark, size === 0 ? 0 : lean);
    for (let y = 2; y < tall - 1; y += 3) e.dot(e.trunk, -k + lean * (y / tall) ** 2 * k, y * k, bark[1]);
    const cx = (size === 0 ? 0 : lean) - 0.5;
    const reach = size === 0 ? 3 : size === 1 ? 5.4 : 6.2;
    for (const angle of [-0.15, 0.55, 1.25, 1.9, 2.6, 3.3]) {
      const a = angle + rng.range(-0.12, 0.12);
      for (let s = 0; s <= reach * 2; s++) {
        const t = s / (reach * 2);
        const x = (cx + Math.cos(a) * reach * t) * k;
        const y = (tall + 0.6 + Math.sin(a) * reach * 0.55 * t - t * t * 3.6) * k;
        const lit = Math.cos(a) < 0.2 ? 1 : 0;
        e.leaf(x, y, leaf, t > 0.8 ? 1 : 2 + lit, 0.9 - t * 0.5);
        if (t < 0.75) e.leaf(x, y - 1, leaf, 1 + lit, 0.2);
      }
    }
    if (size > 0) for (let n = 0; n < 2; n++) e.dot(e.crown, (cx + n) * k, (tall - 1) * k, bark[2]);
  },
  function jungle(e, size, leaf, bark) {
    const { rng } = e;
    if (size === 0) return sprout(e, leaf, bark, 2.3);
    const top = size === 2 ? 14 : 12;
    e.column(-1, 0, top - 3, bark);
    e.foliage(
      [-3.2, top - 1, 3, 3, top - 0.6, 3.1, 0, top + 1, 3.4 + (size - 1) * 0.4, rng.range(-5.4, -4.4), top - 2.6, 2.1, rng.range(4.2, 5.2), top - 2.8, 2.2, 0, top - 2.4, 2.8],
      leaf,
    );
    e.fringe(leaf, 9, 4);
  },
  function swamp(e, size, leaf, bark) {
    const { rng } = e;
    if (size === 0) return sprout(e, leaf, bark, 1.9);
    e.column(-1, 0, 8, bark);
    e.dot(e.trunk, -2, 0, bark[1]);
    e.dot(e.trunk, 1, 0, bark[1]);
    const top = size === 2 ? 11.6 : 10;
    e.foliage([-2.4, top - 1, 3, 2.2, top - 0.4, 3.1, rng.range(-1, 1), top + 0.8, 2.9, -4, top - 2.6, 1.9, 4, top - 2.4, 1.9], leaf);
    e.fringe(ramp('tundra').pixels, 13, 5);
  },
  function snowyPine(e, size, leaf, bark) {
    conifer(e, size, leaf, bark, true);
  },
  function cactus(e, size, leaf) {
    const { rng } = e;
    const tall = size === 0 ? 3 : size === 1 ? 7 : 9;
    e.column(-1, 0, tall, leaf);
    const spine = ramp('bone').pixels[4];
    if (size > 0) {
      const left = rng.int(3, tall - 3);
      const right = rng.int(2, tall - 3);
      for (const [side, at] of [[-1, left], [1, right]] as const) {
        if (size === 1 && rng.chance(0.25)) continue;
        const x = side < 0 ? -3 : 2;
        e.dot(e.trunk, side < 0 ? -2 : 1, at, leaf[2]);
        for (let y = at; y < at + 3; y++) e.dot(e.trunk, x * e.k, y * e.k, leaf[side < 0 ? 3 : 1]);
      }
      e.dot(e.trunk, -1, tall * e.k, rng.chance(0.4) ? ramp('blossom').pixels[3] : leaf[4]);
    }
    for (let y = 1; y < tall; y += 3) e.dot(e.trunk, 0, y * e.k, spine);
  },
  function berry(e, size, leaf) {
    if (size === 0) return e.foliage([0, 1.6, 1.8], leaf);
    const r = size === 2 ? 0.4 : 0;
    e.foliage([-1.9, 1.9, 2 + r, 1.8, 1.7, 2.1 + r, 0, 3, 2.2 + r], leaf);
  },
];

function sprout(e: Easel, leaf: Uint32Array, bark: Uint32Array, r: number, bare: Wood | null = null): void {
  const { k } = e;
  for (let y = 0; y <= 2 * k; y++) e.dot(e.trunk, 0, y, bark[2]);
  const discs = [e.rng.range(-0.4, 0.4), 3.4, r, e.rng.range(-0.9, 0.9), 2.6, r * 0.75];
  if (bare) boughs(e, discs, 2, bare);
  else e.foliage(discs, leaf, 0.4);
}

/** Stacked tiers, each a small roof lit from the left. `frost` silvers the tips. */
function conifer(e: Easel, size: number, leaf: Uint32Array, bark: Uint32Array, frost = false): void {
  const { k, rng } = e;
  const top = size === 0 ? 6 : size === 1 ? 14 : 16.5;
  const tiers = size === 0 ? 2 : size === 1 ? 3 : 4;
  const wide = size === 0 ? 2.2 : size === 1 ? 4.6 : 5.4;
  e.column(-1, 0, size === 0 ? 1 : 4, bark);
  const low = size === 0 ? 1 : 2.4;
  const span = (top - low) / (tiers - 0.35);
  for (let tier = 0; tier < tiers; tier++) {
    const base = low + tier * span * 0.88;
    const reach = wide * (1 - (tier / tiers) * 0.68);
    const high = span * 1.38;
    for (let y = 0; y <= high * k; y++) {
      const half = reach * k * (1 - y / (high * k)) + 0.25;
      const cut = y < 1 ? rng.range(0, 0.7) : 0;
      for (let x = -Math.round(half - cut); x <= Math.round(half - cut) - (k === 1 ? 1 : 0); x++) {
        const side = x / Math.max(1, half);
        const noise = hash01(x + 50, y + tier * 31, 71) - 0.5;
        const step = y < 1 ? 1 : side + noise * 0.7 < -0.25 ? 3 : side + noise * 0.7 < 0.35 ? 2 : 1;
        // Snow slides off the lower edge of a tier, more here and less there.
        const sky = Math.min(0.84, (y / k) * 0.38 + (hash01(x + 9, tier, 83) - 0.5) * 0.34) - Math.max(0, side) * 0.14;
        e.leaf(x, base * k + y, leaf, step === 3 && noise > 0.3 ? 4 : step, y < 1 ? 0 : sky);
        if (frost && y < 1.5 && hash01(x + 50, y + tier * 31, 73) < 0.4 - side * 0.25) e.leaf(x, base * k + y, SNOW.pixels, side < 0.2 ? 1 : 0, 0);
      }
    }
  }
}

/** A dead trunk with a few bare branches; `glow` adds embers. */
function deadwood(e: Easel, colors: Uint32Array, glow: boolean): void {
  const { rng, k } = e;
  const tall = rng.int(8, 11);
  e.column(-1, 0, tall, colors, rng.range(-1, 1));
  for (let n = 0; n < 3; n++) {
    const side = n % 2 === 0 ? -1 : 1;
    const from = tall * rng.range(0.45, 0.9);
    const reach = rng.int(2, 4);
    for (let s = 1; s <= reach * k; s++) e.dot(e.trunk, side * (s + 0.6 * k), from * k + s * 0.7, colors[side < 0 ? 3 : 1]);
  }
  if (!glow) return;
  for (let n = 0; n < 5; n++) e.dot(e.trunk, rng.int(-1, 0), rng.int(1, tall - 1) * k, ember[rng.int(1, 3)]);
}

function fallenLog(e: Easel, colors: Uint32Array, half: number): void {
  const { k } = e;
  for (let x = -half * k; x <= half * k; x++) {
    e.dot(e.trunk, x, 2 * k, colors[3]);
    if (k === 1) e.dot(e.trunk, x, 1, colors[2]);
    e.dot(e.trunk, x, 0, colors[1]);
  }
  const rings = ramp('bone').pixels;
  e.dot(e.trunk, half * k, 2 * k, rings[3]);
  if (k === 1) e.dot(e.trunk, half, 1, rings[1]);
  e.dot(e.trunk, half * k, 0, rings[2]);
  e.dot(e.trunk, -half * 0.4 * k, 3 * k, ramp('grassland').pixels[2]);
}

/** Half width of the shadow by life stage. */
const SHADOW_WIDTH = [0, 2.2, 5, 5.8, 2.4, 0, 2.4, 5];

/** Leaves on the ground below it, by look. */
const FALLEN = [0, 0, 4, 11, 13, 0, 0];

/** Colors of the leaves of one tree through the year. */
interface Leaves {
  readonly spring: Ramp;
  readonly turning: Ramp;
  readonly autumn: Ramp;
}
const leaves = new Map<string, Leaves>();
const TWIGS = buildRamp(FOLIAGE.twigs).pixels;

function leavesOf(species: number, variant: number): Leaves {
  const { leaf } = TREES[species];
  const key = `${leaf}${variant}`;
  let found = leaves.get(key);
  if (!found) {
    const [spring, autumn] = LEAF_TURNS[leaf as keyof typeof LEAF_TURNS][variant].map(buildRamp);
    leaves.set(key, (found = { spring, turning: mixRamp(ramp(leaf), autumn, 0.5), autumn }));
  }
  return found;
}

/** One plant, ready to be shown in any pose. The same species, slot and variant always look the same. */
export class TreeArt {
  private readonly easel: Easel;
  private readonly rim: Pixel;
  private readonly shadow: number;

  /** `k`: 1 = eight native pixels per tile (near), 0.5 = four (mid). `look` from CROWN. */
  constructor(species: number, slot: number, variant: number, k: number, look: number = CROWN.summer) {
    const def = TREES[species];
    const small = species === TREE.berry || species === TREE.cactus;
    const e = new Easel(k, new Rng(species * 1009 + (slot === RIPE ? STAGE.mature : slot) * 131 + variant * 17));
    const own = ramp(def.leaf).pixels;
    const alive = slot <= STAGE.old || slot === RIPE;
    const bark = ramp(def.bark).pixels;
    let rim = own[0];
    switch (slot) {
      case STAGE.snag:
        if (small) e.foliage([0, 1.6, 2.2], ramp('bark').pixels);
        else deadwood(e, ramp('driftwood').pixels, false);
        rim = ramp('driftwood').pixels[0];
        break;
      case STAGE.log:
        fallenLog(e, ramp(small ? 'bark' : 'driftwood').pixels, small ? 2 : 4);
        rim = ramp('bark').pixels[0];
        break;
      case STAGE.charred:
        if (small) e.foliage([0, 1.4, 2], ramp('ash').pixels);
        else deadwood(e, ramp('ash').pixels, variant < 2);
        rim = ramp('ash').pixels[0];
        break;
      default: {
        const bare = look >= CROWN.bare && sheds(species) ? { bark, twigs: TWIGS } : null;
        const turned = alive && sheds(species) && look !== CROWN.summer ? leavesOf(species, variant) : null;
        const leaf = look === CROWN.spring && turned ? turned.spring.pixels : look === CROWN.autumn && turned ? turned.autumn.pixels : own;
        PAINTERS[species](e, slot === STAGE.sapling ? 0 : slot === STAGE.old ? 2 : 1, leaf, bark, bare);
        rim = bare ? bark[0] : leaf[0];
        if (look === CROWN.turning && turned) {
          e.turn(own, turned.autumn.pixels, 0.5, 131 + variant);
          rim = turned.turning.pixels[0];
        }
      }
    }
    if (look >= CROWN.dusted) e.snow(look === CROWN.snowy);
    if (alive && FALLEN[look] > 0 && sheds(species)) e.strew(leavesOf(species, variant).autumn.pixels, FALLEN[look], SHADOW_WIDTH[slot] + 1.5);
    if (slot === RIPE) e.speckle(berry[3], k === 1 ? 6 : 2);
    this.easel = e;
    this.rim = rim;
    this.shadow = Math.max(0.1, SHADOW_WIDTH[slot] * (species === TREE.cactus ? 0.5 : species === TREE.berry ? 0.8 : 1));
  }

  pose(pose: number): TreeImage {
    return this.easel.finish(pose, this.rim, this.shadow);
  }
}
