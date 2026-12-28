import { BIOME, BIOMES, FALL, GROUNDS, LOST_WOOD, SLOPES, SNOWPACK, SPARK, STAGE, TICKS_PER_YEAR, WATER, YEAR } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { isTreeAlive, treesAround } from '../sim/Trees';
import type { World } from '../world/World';

/** Kinds of ground as numbers: index in GROUND_KEYS. */
export const GROUND_KEYS = ['sand', 'soil', 'rock', 'ash'] as const;
const GROUND_LIST = GROUND_KEYS.map((key) => GROUNDS[key]);
const [SAND, SOIL, ROCK, ASH] = [0, 1, 2, 3];
const OF_BIOME = Uint8Array.from(BIOMES, ({ key, material }) => (key === 'ashland' ? ASH : material === 'sand' ? SAND : material === 'rock' || material === 'snow' ? ROCK : SOIL));

/** Steps of `firm` per unit of strength. */
const FINE = 200;
const LOOKS_PER_YEAR = TICKS_PER_YEAR / SLOPES.round;
/** Side of the cells that remember what became of a wood. */
const CELL = 8;
const SALT = 1301;

/** What holds one slope and what pulls at it, as shares of the weight. Reused. */
export interface Weighing {
  /** Safety of the ground alone; below 1 it gives way. */
  safety: number;
  /** Tangent of its angle. */
  grade: number;
  ground: number;
  /** Water in the ground, 0..1, and the strength it takes away. */
  soak: number;
  water: number;
  /** Strength by friction, by what sticks together, by roots; and what frost takes. */
  rub: number;
  stick: number;
  roots: number;
  frost: number;
  /** What pulls. */
  pull: number;
  /** Safety of the snow on it, Infinity if there is none to speak of, its depth and how far it has thawed. */
  snow: number;
  depth: number;
  thaw: number;
}

/**
 * The factor of safety of slopes: what holds a tile of ground, divided by what pulls at it. A slope of
 * a new world has proven itself in all the years before: it is as firm as its steepness asks for in the
 * wettest year it knows. More water than that, lost roots, frost, ash and shaking bring it down.
 */
export class Steadiness {
  readonly now: Weighing = { safety: 9, grade: 0, ground: SOIL, soak: 0, water: 0, rub: 0, stick: 0, roots: 0, frost: 0, pull: 0, snow: Infinity, depth: 0, thaw: 0 };
  /** Strength a slope has proven beyond that of its kind of ground, and how full of roots it is. */
  private firm = new Uint8Array(0);
  private roots = new Uint8Array(0);
  /** By cell: the year in which its wood was lost, plus 1, and why. */
  private lostIn = new Int16Array(0);
  private lostWhy = new Uint8Array(0);
  private cols = 0;
  private scale = 1;
  /** Is the snowline falling back uphill? Then the snow at its edge is melting. */
  private thawing = false;
  private line = 0;

  init(world: World): void {
    this.scale = SLOPES.grade * Math.sqrt(Math.min(world.w, world.h) / SLOPES.side);
    this.firm = new Uint8Array(world.size);
    this.roots = new Uint8Array(world.size);
    this.cols = Math.ceil(world.w / CELL);
    const cells = this.cols * Math.ceil(world.h / CELL);
    this.lostIn = new Int16Array(cells);
    this.lostWhy = new Uint8Array(cells);
  }

  /** Once per run: which way the snowline moves. */
  follow({ seasons }: Sim): void {
    if (seasons.line !== this.line) this.thawing = seasons.line < this.line;
    this.line = seasons.line;
  }

  /** Tangent of the slope for a difference of heights over one tile. */
  tangent(fall: number): number {
    return fall * this.scale;
  }

  /** Tangent of the steepest line through a tile. */
  gradeOf({ w, h, height }: World, i: number): number {
    const x = i % w;
    const y = (i / w) | 0;
    const dx = height[x < w - 1 ? i + 1 : i] - height[x > 0 ? i - 1 : i];
    const dy = height[y < h - 1 ? i + w : i] - height[y > 0 ? i - w : i];
    return (Math.sqrt(dx * dx + dy * dy) / 2) * this.scale;
  }

  /** How much a tile leans the way another one does, -1 … 1: a slide does not break through a ridge. */
  along({ w, height }: World, i: number, other: number): number {
    const [ax, ay] = [height[i + 1] - height[i - 1], height[i + w] - height[i - w]];
    const [bx, by] = [height[other + 1] - height[other - 1], height[other + w] - height[other - w]];
    return (ax * bx + ay * by) / (Math.sqrt((ax * ax + ay * ay) * (bx * bx + by * by)) + 1e-9);
  }

  /** The slope has held so far: makes it as firm as it must have been, with the wood that stands there now. */
  prove(world: World, i: number, wetter: number = SLOPES.wetter): void {
    const wood = woodAt(world, i);
    this.roots[i] = Math.round(wood * 255);
    this.firm[i] = 0;
    const { ground, pull, rub, stick, roots } = this.weigh(world, i, Math.min(1, world.soak[i] / 255 + wetter), 0, 0);
    if (ground === ASH) return;
    this.firm[i] = Math.min(255, Math.max(0, Math.ceil(((SLOPES.proven + SLOPES.spare * wood) * pull - rub - stick - roots) * FINE)));
  }

  /** The balance of a tile with so much water in it (0..1), a push from the side, and air of a temperature that splits rock, 0..1. */
  private weigh(world: World, i: number, soak: number, push: number, frost: number): Weighing {
    const { now } = this;
    const grade = this.gradeOf(world, i);
    const cos = 1 / Math.sqrt(1 + grade * grade);
    now.ground = world.ash[i] >= SLOPES.ash ? ASH : OF_BIOME[world.biome[i]];
    const kind = GROUND_LIST[now.ground];
    now.grade = grade;
    now.soak = soak;
    now.water = cos * kind.rub * kind.float * soak;
    now.rub = cos * kind.rub - now.water;
    now.stick = kind.stick + this.firm[i] / FINE;
    now.roots = (this.roots[i] / 255) * SLOPES.roots;
    now.pull = grade * cos + push * cos;
    now.frost = now.ground === ROCK ? frost * SLOPES.frost.takes : 0;
    now.safety = now.pull < 0.02 ? 9 : Math.min(9, ((now.rub + now.stick + now.roots) * (1 - now.frost)) / now.pull);
    return now;
  }

  /** The whole balance of a tile now. `push` = shaking as a share of the weight. */
  balance(s: Sim, i: number, push = 0): Weighing {
    const { world, seasons } = s;
    const chill = Math.max(0, 1 - Math.abs(world.temperature[i] + seasons.swing) / SLOPES.frost.within);
    const now = this.weigh(world, i, world.soak[i] / 255, push, chill);
    now.snow = Infinity;
    now.depth = now.thaw = 0;
    if (now.grade < SLOPES.snowy || world.water[i] !== WATER.none) return now;
    const season = Math.max(0, (seasons.line - world.temperature[i]) / YEAR.snow.soft) * (1 - world.swept[i] / 255);
    now.depth = Math.min(SNOWPACK.season, season) + (world.drift[i] / 255) * SNOWPACK.fresh;
    if (now.depth < SNOWPACK.least) return now;
    now.thaw = this.thawing ? Math.max(0, 1 - season / 1.6) : 0;
    const cos = 1 / Math.sqrt(1 + now.grade * now.grade);
    now.snow = ((SNOWPACK.stick * (1 - SNOWPACK.thaw * now.thaw)) / now.depth + cos * SNOWPACK.rub) / ((now.grade + push) * cos);
    return now;
  }

  /** How much weaker than its neighborhood a place is in these years, 0..1. */
  static flaw(world: World, i: number, tick: number): number {
    const x = (i % world.w) >> 2;
    const y = ((i / world.w) | 0) >> 2;
    const roll = hash01(x, y, SALT + Math.floor(tick / TICKS_PER_YEAR / SLOPES.flawYears));
    return SLOPES.flaw * roll * roll;
  }

  /** Roots follow what grows there, slowly. Remembers when a wood was lost. */
  root(s: Sim, i: number): void {
    const { world } = s;
    const has = this.roots[i];
    const wants = Math.round(woodAt(world, i) * 255);
    if (wants >= has) {
      this.roots[i] = Math.min(wants, has + 12);
      return;
    }
    if (has - wants > SLOPES.bared * 255) {
      const cell = this.cellOf(world, i);
      const year = Math.floor(s.tick / TICKS_PER_YEAR);
      if (this.lostIn[cell] === 0 || year + 1 - this.lostIn[cell] > SLOPES.rot + 1) {
        this.lostIn[cell] = year + 1;
        this.lostWhy[cell] = whyBare(world, i);
      }
    }
    this.roots[i] = Math.max(wants, has - Math.ceil(255 / SLOPES.rot / LOOKS_PER_YEAR));
  }

  /** It has stood more than it was made for, or none of that for a long time. */
  age(s: Sim, i: number, safety: number): void {
    const { firm } = this;
    if (safety < 1) firm[i] = Math.min(255, firm[i] + Math.ceil((1 - safety) * this.now.pull * SLOPES.firmer * FINE));
    else if (firm[i] > 0 && s.rng.float() < FINE / 100 / SLOPES.ripen / LOOKS_PER_YEAR) firm[i]--;
  }

  /** When the wood on a slope was lost, and why: [year, reason], or null if nobody remembers one. */
  lost(world: World, i: number, tick: number): readonly [year: number, why: number] | null {
    const cell = this.cellOf(world, i);
    const year = this.lostIn[cell] - 1;
    return year < 0 || tick / TICKS_PER_YEAR - year > SLOPES.remembered || this.roots[i] > 255 * (1 - SLOPES.bared) ? null : [year, this.lostWhy[cell]];
  }

  private cellOf(world: World, i: number): number {
    return (((i / world.w) | 0) / CELL | 0) * this.cols + (((i % world.w) / CELL) | 0);
  }

  /** What comes down when this ground gives way. */
  fallOf({ ground, soak }: Weighing): number {
    if (ground === ROCK) return FALL.rock;
    if (ground === ASH) return soak > 0.35 ? FALL.lahar : FALL.earth;
    return ground === SOIL && soak > 0.42 ? FALL.mud : FALL.earth;
  }

  /** The reason that weighs most, given that it was not shaken. */
  sparkOf(world: World, i: number, tick: number, now: Weighing): number {
    if (now.ground === ASH) return SPARK.ash;
    if (now.frost > 0.02) return SPARK.frost;
    if (now.soak > 0.42 || world.wet[i] > 24) return SPARK.rain;
    return this.lost(world, i, tick) ? SPARK.bare : SPARK.steep;
  }
}

/** Share of the ground that living roots hold. */
function woodAt(world: World, i: number): number {
  const trees = treesAround(world, i % world.w, (i / world.w) | 0) + (isTreeAlive(world, i) ? 1 : 0);
  return Math.min(1, trees / SLOPES.wood);
}

function whyBare(world: World, i: number): number {
  const { w, size, scorch, ash, treeStage } = world;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const j = i + dy * w + dx;
      if (j >= 0 && j < size && (scorch[j] > 0 || ash[j] > 0 || treeStage[j] === STAGE.charred)) return LOST_WOOD.burned;
    }
  }
  return world.owner[i] !== 0 || world.biome[i] === BIOME.soil ? LOST_WOOD.felled : LOST_WOOD.died;
}
