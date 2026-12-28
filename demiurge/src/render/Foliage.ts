import { FOLIAGE, STAGE, TURNING } from '../engine/config';
import { hash2 } from '../engine/Rng';
import { depthOn } from '../sim/Seasons';
import type { Building } from '../world/Building';
import type { World } from '../world/World';
import { BLANKET } from './art/snowfall';
import { CROWN, sheds, TREE_VARIANTS } from './art/trees';
import { leafTimes } from './Codes';
import type { SeasonLook } from './Tint';
import { variantAt } from './TreeSpot';

/** Different days on which trees of the same variant turn. */
const DAYS = 32;
/** Steps of a fade. */
const FULL = 64;

/** The turns of a year: when each of them happens for a variant, and what it leads to. */
const TURNS = Array.from({ length: TREE_VARIANTS }, (_, v) => {
  const { open, green, turning, red, bare } = leafTimes(v);
  const quarter = (red - turning) / 4;
  return [
    [open, CROWN.spring], [green, CROWN.summer], [turning + quarter, CROWN.turning], [red - quarter, CROWN.autumn], [bare, CROWN.bare],
  ] as const;
});

/**
 * What a tree or a roof looks like is one number: the picture that is there, the one that fades in or
 * out above it, and how strong that one is (0 = there is none). When the first snow meets the last
 * leaves there is one more between the two.
 */
export const underOf = (seen: number): number => seen & 7;
export const overOf = (seen: number): number => (seen >> 3) & 7;
export const shareOf = (seen: number): number => ((seen >> 6) & 127) / FULL;
export const middleOf = (seen: number): number => (seen >> 13) & 7;
export const middleShareOf = (seen: number): number => (seen >> 16) / FULL;
/** The one that is seen most. */
export const mainOf = (seen: number): number => (shareOf(seen) > 0.5 ? overOf(seen) : middleShareOf(seen) > 0.5 ? middleOf(seen) : underOf(seen));

/** Does the tree on a tile ever shed its leaves? Where it is always warm it keeps them; the border is a wide one. */
export function shedsAt(world: World, i: number, x: number, y: number, species: number = world.treeSpecies[i]): boolean {
  if (!sheds(species)) return false;
  const own = ((hash2(x, y, 179) >>> 12) & 63) / 63 - 0.5;
  return world.temperature[i] + own * FOLIAGE.border < FOLIAGE.evergreen;
}

/**
 * Chooses the look of every single tree and roof: leaves by the time of the year, snow by the snow on
 * its tile. Each has a day of its own, so a forest turns tree by tree, in step with the coarser tiers.
 */
export class Foliage {
  private year = 0;
  private line = 0;
  /** What the leaves of each variant look like on each of the days. */
  private readonly leaves = new Uint16Array(TREE_VARIANTS * DAYS);
  /** Changes fade; from far away they do not have to. */
  private soft = true;

  begin(look: SeasonLook): void {
    this.year = look.year;
    this.line = look.line;
    this.turn();
  }

  /** Follows the season of the ground without jumps. */
  update(look: SeasonLook, dtMs: number, soft: boolean): void {
    const pull = 1 - Math.exp(-dtMs / TURNING.easeMs);
    this.line += (look.line - this.line) * pull;
    // The shorter way around the circle of the year.
    const ahead = ((look.year - this.year + 1.5) % 1) - 0.5;
    if (Math.abs(ahead) < 1e-6 && soft === this.soft) return;
    this.year = (this.year + ahead * pull + 1) % 1;
    this.soft = soft;
    this.turn();
  }

  /** The look of the tree on tile i, or of another one that would stand there; see `underOf`. */
  tree(world: World, i: number, x: number, y: number, species: number = world.treeSpecies[i], stage: number = world.treeStage[i]): number {
    const roll = hash2(x, y, 181);
    const leaves = stage <= STAGE.old && shedsAt(world, i, x, y, species) ? this.leaves[variantAt(x, y) * DAYS + (roll & (DAYS - 1))] : CROWN.summer;
    // Nothing stays white in flames.
    const cover = world.fire[i] === 0 ? depthOn(world, i, this.line) : 0;
    return this.snow(cover, ((roll >>> 6) & 63) / 63, leaves, CROWN.dusted, CROWN.snowy);
  }

  /** How much snow lies on a building: a number like that of a tree, with values of BLANKET. */
  roof(world: World, b: Building): number {
    const i = (b.y + (b.h >> 1)) * world.w + b.x + (b.w >> 1);
    if (world.fire[i] !== 0) return BLANKET.none;
    return this.snow(depthOn(world, i, this.line), (hash2(b.id, 0, 191) & 63) / 63, BLANKET.none, BLANKET.dust, BLANKET.thick);
  }

  /** Snow on something small that lies on a tile: from 0 to 1, a number like that of a tree. */
  cover(world: World, i: number, id: number): number {
    return this.snow(depthOn(world, i, this.line), (hash2(id, 0, 193) & 63) / 63, 0, 1, 1);
  }

  /** From `clear` to a dusting to a thick cover. `late` 0..1 = how long this one waits for it. */
  private snow(cover: number, late: number, clear: number, dusted: number, snowy: number): number {
    const { snowFade: fade } = TURNING;
    const first = TURNING.dusted[0] + TURNING.dusted[1] * late;
    if (cover <= first - fade) return clear;
    if (cover < first + fade) return this.whiten(clear, dusted, (cover - first + fade) / (2 * fade));
    const second = TURNING.snowy[0] + TURNING.snowy[1] * late;
    if (cover <= second - fade) return dusted;
    if (cover < second + fade) return this.between(dusted, snowy, (cover - second + fade) / (2 * fade));
    return snowy;
  }

  /** The first snow on a tree that may be changing its leaves at the same time. `share` 0..1 of the way to `dusted`. */
  private whiten(clear: number, dusted: number, share: number): number {
    const leaves = shareOf(clear);
    if (leaves === 0) return this.between(clear, dusted, share);
    const under = underOf(clear);
    const over = (overOf(clear) << 3) | (Math.round(leaves * (1 - share) * FULL) << 6);
    // Snow comes to the twigs while the leaves above them fade; or it takes the place of all leaves.
    if (under === CROWN.bare) return under | over | (dusted << 13) | (Math.round((share / (share + (1 - leaves) * (1 - share))) * FULL) << 16);
    return dusted | over | (under << 13) | (Math.round((1 - share) * FULL) << 16);
  }

  private turn(): void {
    const time = this.year * 4;
    for (let v = 0; v < TREE_VARIANTS; v++) {
      for (let day = 0; day < DAYS; day++) this.leaves[v * DAYS + day] = this.leavesAt(v, time - ((day + 0.5) / DAYS - 0.5) * TURNING.delay);
    }
  }

  private leavesAt(variant: number, time: number): number {
    const { fade } = TURNING;
    let before: number = CROWN.bare;
    for (const [at, after] of TURNS[variant]) {
      if (time <= at - fade) return before;
      if (time < at + fade) return this.between(before, after, (time - at + fade) / (2 * fade));
      before = after;
    }
    return before;
  }

  /** `share` 0..1 of the way from one look to the next. */
  private between(from: number, to: number, share: number): number {
    if (from === to || !this.soft) return share < 0.5 ? from : to;
    const step = Math.round(share * FULL);
    if (step <= 0) return from;
    if (step >= FULL) return to;
    // Leaves cover the twigs behind them, not the other way round: when they go, they fade above the bare crown.
    return from < CROWN.bare && to >= CROWN.bare ? to | (from << 3) | ((FULL - step) << 6) : from | (to << 3) | (step << 6);
  }
}
