import { FALL, LOOSEN, LOST_WOOD, SLIDE, SLOPES, SNOWPACK, SPARK, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { DREAD, type Heat } from '../sim/Heat';
import { Quakes, type Quake } from '../sim/Quakes';
import type { World } from '../world/World';
import { Burials } from './Burials';
import { Gather } from './Gather';
import { recordOf, report, type SlideRecord } from './SlideReport';
import { Scars } from './Scars';
import { RUN_OF, STAGE_OF_SLIDE, type Reason, type Slide } from './Slide';
import { Slides } from './Slides';
import { Steadiness, type Weighing } from './Steadiness';

/** Ticks between two looks at the ring a wave has just run through. */
const RING = 4;

/** Slopes that hold, and slopes that do not: finds the ones that fail, lets them go and remembers why. */
export class Slopes implements System {
  readonly id = 'slopes';
  readonly every = 1;
  readonly hold = new Steadiness();
  readonly scars = new Scars();
  readonly slides = new Slides(this.hold, this.scars);
  readonly burials = new Burials();
  readonly gather = new Gather(this.hold);
  /** The latest slides, oldest first. */
  readonly records: SlideRecord[] = [];
  /** Tiles steep enough to be watched, row by row, and the list that is being made for the land as it is now. */
  steep: number[] = [];
  private next: number[] = [];
  private row = -1;
  private stale = false;
  private at = 0;
  /** Natural slides of the ground, and of snow, wait until these ticks. */
  private restUntil = 0;
  private snowUntil = 0;
  /** Slides set off by each quake that still runs. */
  private readonly shaken = new Map<number, number>();

  init({ world }: Sim): void {
    this.hold.init(world);
    this.scars.init(world);
    this.slides.init();
    this.burials.init();
    this.records.length = this.next.length = 0;
    this.shaken.clear();
    this.row = -1;
    this.stale = false;
    this.at = this.restUntil = this.snowUntil = 0;
    this.steep = [];
    this.search(world, 0, world.h, this.steep);
    for (const i of this.steep) this.hold.prove(world, i);
  }

  /** The land has changed: steep ground is looked for again, a few rows at a time. */
  onRegionEdited(): void {
    if (this.row < 0) this.row = this.next.length = 0;
    else this.stale = true;
  }

  private search(world: World, from: number, to: number, out: number[]): void {
    const { w } = world;
    for (let i = from * w; i < to * w; i++) if (!world.isDeep(i) && this.hold.gradeOf(world, i) >= SLOPES.steep) out.push(i);
  }

  tick(s: Sim): void {
    if (s.tick % SLOPES.every === 0) {
      this.hold.follow(s);
      if (this.row >= 0) this.renew(s.world);
      this.patrol(s);
      this.scars.heal(s);
    }
    if (s.quakes.list.length > 0 && s.tick % RING === 0) for (const quake of s.quakes.list) this.tremble(s, quake);
    else if (this.shaken.size > 0 && s.quakes.list.length === 0) this.shaken.clear();
    if (!this.slides.busy) return;
    this.slides.tick(s);
    if (this.burials.list.length > 0 && s.tick % TICKS_PER_SECOND === 0) this.burials.tick(s);
    this.slides.finish(s, (slide) => this.settled(s, slide));
    for (const slide of this.slides.list) if (slide.stage === STAGE_OF_SLIDE.digs && !this.burials.holds(slide)) report(s, slide, this.records);
  }

  private renew(world: World): void {
    const to = Math.min(world.h, this.row + SLOPES.rows);
    this.search(world, this.row, to, this.next);
    this.row = to;
    if (to < world.h) return;
    [this.steep, this.next] = [this.next, this.steep];
    this.next.length = 0;
    this.row = this.stale ? 0 : -1;
    this.stale = false;
  }

  /** The steep tiles take turns: does it still hold? */
  private patrol(s: Sim): void {
    const { steep, hold } = this;
    if (steep.length === 0) return;
    let moving = 0;
    for (const slide of this.slides.list) if (slide.stage <= STAGE_OF_SLIDE.runs) moving++;
    const free = moving < SLOPES.most;
    for (let n = Math.ceil((steep.length * SLOPES.every) / SLOPES.round); n > 0; n--) {
      this.at = (this.at + 1) % steep.length;
      const i = steep[this.at];
      hold.root(s, i);
      const now = hold.balance(s, i);
      const safety = now.safety * (1 - Steadiness.flaw(s.world, i, s.tick));
      if (free && now.snow < 1 && s.tick >= this.snowUntil && s.rng.float() < SNOWPACK.gives * (1 - now.snow)) {
        if (this.fail(s, i, FALL.snow, now.thaw > 0.25 ? SPARK.thaw : SPARK.snowfall)) this.snowUntil = s.tick + SNOWPACK.rest;
        continue;
      }
      if (free && safety < 1 && s.tick >= this.restUntil && s.rng.float() < SLOPES.gives * (1 - safety)) {
        if (this.fail(s, i, hold.fallOf(now), hold.sparkOf(s.world, i, s.tick, now))) this.restUntil = s.tick + SLOPES.rest;
        continue;
      }
      hold.age(s, i, safety);
    }
  }

  /** The ground around a tile gives way, as much of it as is about to. Null if that is not worth the name. */
  private fail(s: Sim, i: number, kind: number, spark: number, push = 0): Slide | null {
    const { tiles, rare } = RUN_OF[kind];
    const size = Math.round(tiles[0] * (tiles[1] / tiles[0]) ** (s.rng.float() ** rare));
    const { scar, deep } = this.gather.around(s, i, kind, size, push);
    if (scar.length < tiles[0] * 0.6) return null;
    return this.slides.begin(s, kind, scar, deep, this.reasonOf(s, i, kind, spark));
  }

  private reasonOf(s: Sim, i: number, kind: number, spark: number): Reason {
    const lost = kind === FALL.snow || kind === FALL.rock ? null : this.hold.lost(s.world, i, s.tick);
    return { spark, wood: lost?.[1] ?? LOST_WOOD.none, year: lost?.[0] ?? 0 };
  }

  /** The waves of a quake shake loose what hardly held. */
  private tremble(s: Sim, quake: Quake): void {
    const { world } = s;
    const { w } = world;
    const { steep } = this;
    for (const { at, share } of quake.waves) {
      const far = (quake.age - at) * quake.pace;
      const near = far - RING * quake.pace;
      if (far <= 0 || near > quake.reach) continue;
      for (let k = 0; k < steep.length; k++) {
        const i = steep[k];
        const dy = ((i / w) | 0) + 0.5 - quake.y;
        if (dy > far || dy < -far) continue;
        const dx = (i % w) + 0.5 - quake.x;
        const d2 = dx * dx + dy * dy;
        if (d2 >= far * far || (near > 0 && d2 < near * near)) continue;
        if ((this.shaken.get(quake.id) ?? 0) >= SLOPES.quakeMost) return;
        const push = Quakes.forceAt(quake, Math.sqrt(d2)) * share * SLOPES.shake;
        if (push < 0.02 || !this.jolt(s, i, push, SPARK.quake)) continue;
        this.shaken.set(quake.id, (this.shaken.get(quake.id) ?? 0) + 1);
      }
    }
  }

  private jolt(s: Sim, i: number, push: number, spark: number): boolean {
    const now = this.hold.balance(s, i, push);
    if (Math.min(now.snow, now.safety) >= 1 || s.rng.float() > SLOPES.shaken * (1 - Math.min(now.snow, now.safety))) return false;
    const kind = now.snow < now.safety ? FALL.snow : this.hold.fallOf(now);
    return this.fail(s, i, kind, spark, push) !== null;
  }

  /** A blow, a clap of thunder: pushes all slopes within `radius`, in the middle with `push` as a share of their weight. True if one of them gave way. */
  shock(s: Sim, x: number, y: number, radius: number, push: number, spark: number = SPARK.blast): boolean {
    const { world } = s;
    const x1 = Math.min(world.w - 1, Math.floor(x + radius));
    const y1 = Math.min(world.h - 1, Math.floor(y + radius));
    let gone = 0;
    for (let ty = Math.max(0, Math.floor(y - radius)); ty <= y1; ty++) {
      for (let tx = Math.max(0, Math.floor(x - radius)); tx <= x1; tx++) {
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        const i = ty * world.w + tx;
        if (d >= radius || world.isDeep(i) || this.hold.gradeOf(world, i) < SLOPES.steep) continue;
        if (this.jolt(s, i, push * (1 - d / radius), spark) && ++gone >= 3) return true;
      }
    }
    return gone > 0;
  }

  /** Factor of safety of the ground of a tile, or of the snow on it if that is worse: below 1 it gives way. */
  steadiness(s: Sim, i: number): number {
    const now = this.hold.balance(s, i);
    return Math.min(now.safety * (1 - Steadiness.flaw(s.world, i, s.tick)), now.snow);
  }

  /** The same with everything that holds and pulls. The object is used again by the next caller. */
  weigh(s: Sim, i: number): Weighing {
    return this.hold.balance(s, i);
  }

  /** Brings down what lies loose on the slopes around a place. False if nothing there can fall. */
  loosen(s: Sim, x: number, y: number, radius: number): boolean {
    const found = this.gather.within(s, x, y, radius);
    if (!found) return false;
    const { scar, deep, kind, top } = found;
    return this.slides.begin(s, kind, scar, deep, this.reasonOf(s, top, kind, SPARK.hand)) !== null;
  }

  /** Where that would run to, from its middle: `out` is x, y of its start and of its end. False if nothing there can fall. */
  forecast(s: Sim, x: number, y: number, radius: number, out: { x: number; y: number; toX: number; toY: number; kind: number }): boolean {
    return this.gather.trace(s, x, y, radius, LOOSEN.seconds, out);
  }

  /** What comes down a slope frightens like fire: everybody runs to its side. */
  scare(px: number, py: number, out: Heat): void {
    for (const slide of this.slides.list) {
      if (slide.stage > STAGE_OF_SLIDE.runs) continue;
      const dx = px - slide.mx;
      const dy = py - slide.my;
      const reach = Math.sqrt(slide.scar.length / Math.PI);
      const front = Math.max(reach, slide.ahead) + slide.speed * SLIDE.ahead + SLIDE.fright;
      if (dx * dx + dy * dy > (front + SLIDE.fright) ** 2) continue;
      // The nearest point of the line along which it runs.
      const along = Math.max(slide.behind, Math.min(front - SLIDE.fright, dx * slide.ux + dy * slide.uy));
      const qx = slide.mx + slide.ux * along;
      const qy = slide.my + slide.uy * along;
      const d = Math.max(0, Math.hypot(px - qx, py - qy) - Math.max(slide.wide, slide.moving > 0 ? 0 : reach) * 0.6);
      if (d > SLIDE.fright) continue;
      const at = 0.8 + (3 * d) / SLIDE.fright;
      if (at >= out.fireAt) continue;
      out.fireAt = at;
      out.fireX = qx;
      out.fireY = qy;
      out.dragon = DREAD.slide;
    }
  }

  /** The mass lies still. The ground around the scar has shown now what it can bear. */
  private settled(s: Sim, slide: Slide): void {
    const { world } = s;
    const { w, h } = world;
    for (const i of slide.scar) {
      const [x, y] = [i % w, (i / w) | 0];
      for (let ty = Math.max(0, y - 2); ty <= Math.min(h - 1, y + 2); ty++) for (let tx = Math.max(0, x - 2); tx <= Math.min(w - 1, x + 2); tx++) this.hold.prove(world, ty * w + tx, 0.08);
    }
    if (slide.kind !== FALL.snow) s.land.recount();
    this.records.push(recordOf(slide));
    if (this.records.length > SLIDE.records) this.records.shift();
  }

  /** What is remembered of the slide that marked a tile, or null. */
  recordAt(world: World, i: number): SlideRecord | null {
    const id = this.scars.recordOf(world, i);
    if (id === 0) return null;
    for (let k = this.records.length - 1; k >= 0; k--) if ((this.records[k].id & 0xffff) === id) return this.records[k];
    return null;
  }
}
