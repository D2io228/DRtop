import type { Blaze } from '../sim/Fire';
import type { World } from '../world/World';

/** Memory of one stroke, from pressing the button to letting go. */
export class Stroke {
  /** Stamps per tile: which stroke touched it last. */
  private seen = new Uint32Array(0);
  private id = 0;
  /** Height under the first sample. */
  height = 0;
  /** Share of an animal that is still owed, animals made, and their herd. */
  owed = 0;
  made = 0;
  group = 0;
  groupLeft = 0;
  /** All tiles set on fire by one stroke are one fire. */
  blaze: Blaze | null = null;
  /** The last spring placed. */
  springX = -100;
  springY = -100;
  /** Where a line of the hand began (NaN = no line), and how far it has come. */
  startX = Number.NaN;
  startY = Number.NaN;
  lastX = 0;
  lastY = 0;
  /** Seconds since the last sound of a repeating kind. */
  quiet = 1;
  /** A refusal was already heard. */
  refused = false;

  begin(world: World, x: number, y: number): void {
    if (this.seen.length !== world.size) this.seen = new Uint32Array(world.size);
    this.id++;
    this.height = world.height[Math.max(0, world.at(x, y))];
    this.owed = this.made = this.group = this.groupLeft = 0;
    this.blaze = null;
    this.springX = this.springY = -100;
    this.startX = this.startY = Number.NaN;
    this.quiet = 1;
    this.refused = false;
  }

  /** True for the first visit of a tile in this stroke. */
  fresh(i: number): boolean {
    if (this.seen[i] === this.id) return false;
    this.seen[i] = this.id;
    return true;
  }

  isFresh(i: number): boolean {
    return this.seen[i] !== this.id;
  }

  /** Lets something repeat at most every `seconds`. */
  pace(dt: number, seconds: number): boolean {
    this.quiet += dt;
    if (this.quiet < seconds) return false;
    this.quiet = 0;
    return true;
  }
}
