import { FALL, GREAT_WAVE, SLIDE, SNOWPACK, TICKS_PER_SECOND, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { isTall } from '../sim/Trees';
import { DX, DY, type World } from '../world/World';
import { CARGO, Clods } from './Clods';
import type { Scars } from './Scars';
import { isSnow, openSlide, RUN_OF, STAGE_OF_SLIDE, type Reason, type Slide } from './Slide';
import { layLoose, meet, sweep } from './SlideHarm';
import type { Steadiness } from './Steadiness';

const DT = 1 / TICKS_PER_SECOND;
/** More slides than this never move together. */
const LANES = 24;
const LONGEST = SLIDE.longest * TICKS_PER_SECOND;

/**
 * Everything that comes down a slope, by one model: the mass is broken into clods that the slope pulls,
 * that push each other apart where they lie thick, and that Voellmy's friction holds back. On their way
 * they pick up what is loose; where it gets flat they lie down and become ground, or a heap of snow.
 */
export class Slides {
  readonly list: Slide[] = [];
  readonly clods = new Clods();
  /** Height units of moving mass on each tile, and tiles on which there is some. */
  thick = new Float32Array(0);
  private readonly under: number[] = [];
  /** What the land still has to follow: laid down is positive, torn out negative. */
  private pending = new Float32Array(0);
  private readonly changed: number[] = [];
  private nextId = 1;
  private readonly grad = { x: 0, y: 0 };

  constructor(
    private readonly hold: Steadiness,
    private readonly scars: Scars,
  ) {}

  init(): void {
    this.list.length = this.under.length = this.changed.length = 0;
    this.clods.count = 0;
    this.thick = new Float32Array(0);
    this.pending = new Float32Array(0);
    this.nextId = 1;
  }

  get busy(): boolean {
    return this.list.length > 0;
  }

  /** Ground breaks loose: `scar` from its foot up, `deep` in height units. */
  begin(s: Sim, kind: number, scar: number[], deep: number[], reason: Reason): Slide | null {
    if (this.list.length >= LANES || scar.length === 0) return null;
    const { w, size } = s.world;
    if (this.thick.length === 0) {
      this.thick = new Float32Array(size);
      this.pending = new Float32Array(size);
    }
    let x = 0;
    let y = 0;
    for (const i of scar) {
      x += (i % w) + 0.5;
      y += ((i / w) | 0) + 0.5;
    }
    const slide = openSlide(this.nextId++, kind, x / scar.length, y / scar.length, s.tick, Math.round(SLIDE.crack * TICKS_PER_SECOND), scar, deep, reason);
    this.list.push(slide);
    s.effects.sound('crack', slide.x, slide.y, 0.6 + Math.min(0.6, scar.length / 90), isSnow(kind) ? 1.35 : 0.9);
    return slide;
  }

  /** Moves everything on by one tick. */
  tick(s: Sim): void {
    const { list, clods } = this;
    for (let k = 0; k < list.length; k++) this.release(s, list[k], k);
    if (clods.count > 0) {
      this.measure();
      for (let k = clods.count - 1; k >= 0; k--) this.run(s, k);
      if ((s.tick & 1) === 0) sweep(s, this);
      this.watch(s);
    }
    if (s.tick % SLIDE.settle === 0) this.settle(s);
  }

  /** Tiles of the scar let go one after another, from the foot up. */
  private release(s: Sim, slide: Slide, of: number): void {
    if (slide.stage > STAGE_OF_SLIDE.runs || s.tick < slide.starts) return;
    if (slide.stage === STAGE_OF_SLIDE.cracks) {
      slide.stage = STAGE_OF_SLIDE.runs;
      s.effects.sound(isSnow(slide.kind) ? 'avalanche' : 'landslide', slide.x, slide.y, Math.min(1.5, 0.5 + slide.scar.length / 60), slide.scar.length > 50 ? 0.85 : 1.05);
    }
    const { world } = s;
    const { w } = world;
    const n = slide.scar.length;
    const until = Math.min(n, Math.ceil((n * (s.tick - slide.starts + 1)) / (SLIDE.release * TICKS_PER_SECOND)));
    const [few, many] = SLIDE.perTile;
    for (; slide.gone < until; slide.gone++) {
      const i = slide.scar[slide.gone];
      const deep = slide.deep[slide.gone];
      const pieces = Math.max(1, Math.min(Math.round(few + (many - few) * hash01(i % w, (i / w) | 0, 1307)), Math.floor((SLIDE.clods - this.clods.count) / 4)));
      const species = isTall(world, i) ? world.treeSpecies[i] : -1;
      meet(s, slide, -1, i, 0);
      if (isSnow(slide.kind)) this.scars.sweep(world, i, 1);
      else {
        this.shift(i, -deep);
        this.scars.bare(s, i, slide.id, false);
      }
      slide.volume += deep;
      for (let p = 0; p < pieces; p++) {
        const x = (i % w) + s.rng.float();
        const y = ((i / w) | 0) + s.rng.float();
        const k = this.clods.add(world, x, y, deep / pieces, of, s.rng.int(0, 255));
        if (k < 0) this.lay(s, slide, x, y, deep / pieces);
        else if (p === 0 && species >= 0) {
          this.clods.cargo[k] = CARGO.trunk;
          this.clods.wood[k] = species;
        } else if (slide.kind === FALL.rock && s.rng.float() < SLIDE.boulders) this.clods.cargo[k] = CARGO.boulder;
      }
    }
  }

  /** How thick the stream lies on each tile now. */
  private measure(): void {
    const { thick, under, clods } = this;
    for (let k = 0; k < under.length; k++) thick[under[k]] = 0;
    under.length = 0;
    const { tile, volume, count } = clods;
    for (let k = 0; k < count; k++) {
      const i = tile[k];
      if (thick[i] === 0) under.push(i);
      thick[i] += volume[k];
    }
  }

  /** One clod: pull, push, friction, a step, and what it meets there. */
  private run(s: Sim, k: number): void {
    const { world } = s;
    const { clods, grad } = this;
    const { x, y, vx, vy, volume, tile } = clods;
    const slide = this.list[clods.of[k]];
    const kind = RUN_OF[slide.kind];
    clods.prevX[k] = x[k];
    clods.prevY[k] = y[k];
    const i = tile[k];
    this.slope(world, x[k], y[k]);
    const tan = Math.sqrt(grad.x * grad.x + grad.y * grad.y);
    const cos = 1 / Math.sqrt(1 + tan * tan);
    const pull = kind.pull * cos * DT;
    vx[k] -= grad.x * pull;
    vy[k] -= grad.y * pull;
    const v = Math.sqrt(vx[k] * vx[k] + vy[k] * vy[k]);
    const deep = world.isDeep(i);
    const wet = isSnow(slide.kind) ? 1 : 1 - (1 - SLIDE.soaked) * (world.soak[i] / 255);
    const layers = Math.min(SLIDE.layers[1], Math.max(SLIDE.layers[0], this.thick[i] / kind.thick));
    let brake = kind.rub * wet * pull + (kind.pull * v * v * DT) / (kind.speed * kind.speed * layers);
    if (deep) brake += SLIDE.drag * v * DT;
    const keep = v > brake ? 1 - brake / v : 0;
    vx[k] *= keep;
    vy[k] *= keep;
    const speed = v * keep;
    clods.age[k]++;
    if (speed < SLIDE.still) clods.rest[k]++;
    else if (clods.rest[k] > 0) clods.rest[k]--;
    if (clods.rest[k] >= SLIDE.stillTicks || clods.age[k] > LONGEST) return this.stop(s, slide, k);
    const nx = x[k] + vx[k] * DT;
    const ny = y[k] + vy[k] * DT;
    if (nx < 1 || ny < 1 || nx >= world.w - 1 || ny >= world.h - 1) return this.stop(s, slide, k);
    const j = world.at(nx, ny);
    if (j !== i) {
      if (!meet(s, slide, k, j, speed)) {
        // It piles up in front of what still stands.
        vx[k] *= -0.15;
        vy[k] *= -0.15;
        return;
      }
      tile[k] = j;
      if (speed > SLIDE.bites && tan > SLIDE.loose && slide.gained < slide.volume * kind.gain) volume[k] += this.tear(s, slide, j, kind.bite * 0.3);
    }
    x[k] = nx;
    y[k] = ny;
  }

  /** Tangent of the slope at a place, between the middles of the four tiles around it: the land, what the land has to follow, snow heaps and the stream itself. */
  private slope(world: World, x: number, y: number): void {
    const { w, height } = world;
    const { pending, thick, grad } = this;
    const { heaps } = this.scars;
    const x0 = Math.floor(x - 0.5);
    const y0 = Math.floor(y - 0.5);
    const u = x - 0.5 - x0;
    const v = y - 0.5 - y0;
    const a = y0 * w + x0;
    const c = a + w;
    const snow = heaps.length > 0;
    const push = SLIDE.spread;
    const nw = height[a] + pending[a] + thick[a] * push + (snow ? heaps[a] : 0);
    const ne = height[a + 1] + pending[a + 1] + thick[a + 1] * push + (snow ? heaps[a + 1] : 0);
    const sw = height[c] + pending[c] + thick[c] * push + (snow ? heaps[c] : 0);
    const se = height[c + 1] + pending[c + 1] + thick[c + 1] * push + (snow ? heaps[c + 1] : 0);
    grad.x = this.hold.tangent((ne - nw) * (1 - v) + (se - sw) * v);
    grad.y = this.hold.tangent((sw - nw) * (1 - u) + (se - ne) * u);
  }

  /** Loose ground or snow comes along. Returns how much. */
  private tear(s: Sim, slide: Slide, i: number, most: number): number {
    const { world } = s;
    if (world.building[i] !== 0 || world.water[i] !== WATER.none) return 0;
    let got = 0;
    if (isSnow(slide.kind)) got = this.scars.sweep(world, i, most * 1.4, s.seasons.snowAt(world, i)) * SNOWPACK.high;
    else if (this.pending[i] > -most * 3) {
      got = most;
      this.shift(i, -got);
      this.scars.bare(s, i, slide.id, false);
    }
    slide.gained += got;
    return got;
  }

  /** A clod lies still and becomes part of the ground. */
  private stop(s: Sim, slide: Slide, k: number): void {
    const { clods } = this;
    const [x, y] = [clods.x[k], clods.y[k]];
    this.lay(s, slide, x, y, clods.volume[k]);
    layLoose(s, clods, k);
    this.scars.rest(x, y, clods.look[k], slide.kind, s.tick);
    clods.remove(k);
  }

  /** Volume comes to rest at a place, spread over the four tiles around it. */
  private lay(s: Sim, slide: Slide, x: number, y: number, volume: number): void {
    const { world } = s;
    const { w } = world;
    const x0 = Math.min(w - 2, Math.max(0, Math.floor(x - 0.5)));
    const y0 = Math.min(world.h - 2, Math.max(0, Math.floor(y - 0.5)));
    const u = Math.min(1, Math.max(0, x - 0.5 - x0));
    const v = Math.min(1, Math.max(0, y - 0.5 - y0));
    const snow = isSnow(slide.kind);
    for (let c = 0; c < 4; c++) {
      const i = (y0 + (c >> 1)) * w + x0 + (c & 1);
      const share = volume * ((c & 1) === 1 ? u : 1 - u) * (c > 1 ? v : 1 - v);
      if (share <= 0) continue;
      if (snow) {
        this.scars.heap(s, i, share, slide.id);
        continue;
      }
      this.shift(i, share);
      if (world.isDeep(i)) continue;
      this.scars.bare(s, i, slide.id, true);
      if (world.water[i] === WATER.river) {
        slide.dammed += share;
        if (slide.dam < 0 || world.flow[i] > world.flow[slide.dam]) slide.dam = i;
      }
    }
    if (Math.hypot(x - slide.x, y - slide.y) > Math.hypot(slide.toX - slide.x, slide.toY - slide.y)) {
      slide.toX = x;
      slide.toY = y;
    }
  }

  private shift(i: number, by: number): void {
    if (this.pending[i] === 0) this.changed.push(i);
    this.pending[i] += by;
    // Exactly nothing would make it forget that it is on the list.
    if (this.pending[i] === 0) this.pending[i] = 1e-9;
  }

  /** The land follows, a batch at a time. */
  settle(s: Sim): void {
    const { changed, pending } = this;
    if (changed.length === 0) return;
    const { world, land } = s;
    for (let k = 0; k < changed.length; k++) {
      const i = changed[k];
      const wanted = world.height[i] + pending[i];
      pending[i] = 0;
      land.lay(i, wanted);
      // No peak grows into the sky: what is too much slips down beside it.
      const over = wanted - world.height[i];
      if (over > 1e-6) this.shift(lowestBeside(world, i), over);
    }
    changed.length = 0;
    land.refresh(s);
  }

  /** Where each slide is, how fast, and how long and wide it has become; waves and noise by the way. */
  private watch(s: Sim): void {
    const { list, clods } = this;
    const { x, y, vx, vy, of, count } = clods;
    for (let n = 0; n < list.length; n++) {
      const slide = list[n];
      if (slide.stage !== STAGE_OF_SLIDE.runs) continue;
      let [m, sx, sy, sx1, sy1] = [0, 0, 0, 0, 0];
      for (let k = 0; k < count; k++) {
        if (of[k] !== n) continue;
        m++;
        sx += x[k];
        sy += y[k];
        sx1 += vx[k];
        sy1 += vy[k];
      }
      slide.moving = m;
      if (m === 0) {
        slide.speed = 0;
        continue;
      }
      slide.mx = sx / m;
      slide.my = sy / m;
      const speed = Math.hypot(sx1, sy1) / m;
      if (speed > 0.2) {
        slide.ux = sx1 / m / speed;
        slide.uy = sy1 / m / speed;
      }
      slide.speed = speed;
      let [ahead, behind, wide] = [0, 0, 1];
      for (let k = 0; k < count; k++) {
        if (of[k] !== n) continue;
        const dx = x[k] - slide.mx;
        const dy = y[k] - slide.my;
        const along = dx * slide.ux + dy * slide.uy;
        ahead = Math.max(ahead, along);
        behind = Math.min(behind, along);
        wide = Math.max(wide, Math.abs(dx * slide.uy - dy * slide.ux));
      }
      slide.ahead = ahead;
      slide.behind = behind;
      slide.wide = wide;
      this.roar(s, slide);
    }
  }

  private roar(s: Sim, slide: Slide): void {
    const since = s.tick - slide.starts;
    const force = Math.min(1, slide.moving / 420) * Math.min(1, slide.speed / 5);
    const [fx, fy] = [slide.mx + slide.ux * slide.ahead * 0.6, slide.my + slide.uy * slide.ahead * 0.6];
    if (since % Math.round(SLIDE.rumble * TICKS_PER_SECOND) === 1 && force > 0.05) {
      s.effects.shake(SLIDE.trauma * force, fx, fy);
      s.effects.sound(isSnow(slide.kind) ? 'avalanche' : slide.kind === FALL.rock ? 'rocks' : 'landslide', fx, fy, 0.35 + force * 0.8, 0.8 + 0.3 * hash01(since, slide.id, 1319));
      s.effects.scatterBirds(fx, fy, 6 + slide.wide * 2);
    }
    if (slide.plunge > 0 && since % SLIDE.wave.every === 0) {
      const root = Math.sqrt(slide.plunge);
      s.waters.heave(s, slide.splashX, slide.splashY, 1.5 + SLIDE.wave.radius * root, SLIDE.wave.height * root);
      s.effects.burst('splash', slide.splashX, slide.splashY, Math.min(2.5, 0.8 + root));
      s.effects.sound('splash', slide.splashX, slide.splashY, Math.min(1.5, 0.6 + root * 0.4), 0.6);
      if (slide.splash <= SLIDE.waves && slide.splash + slide.plunge > SLIDE.waves) s.greatWaves.note(s, slide.splashX, slide.splashY, GREAT_WAVE.slide, 'slide');
      slide.splash += slide.plunge;
      slide.plunge = 0;
    }
  }

  /** Slides with nothing left to move, once the land has followed: true if there was one. */
  finish(s: Sim, done: (slide: Slide) => void): void {
    const { list } = this;
    for (const slide of list) {
      if (slide.stage !== STAGE_OF_SLIDE.runs || slide.gone < slide.scar.length || slide.moving > 0) continue;
      slide.stage = STAGE_OF_SLIDE.digs;
      this.settle(s);
      done(slide);
    }
    // The clods know their slide by its place: only the last ones may leave.
    while (list.length > 0 && list[list.length - 1].stage === STAGE_OF_SLIDE.over) list.pop();
  }
}

function lowestBeside({ w, size, height }: World, i: number): number {
  let best = i;
  for (let d = 0; d < 8; d++) {
    const j = i + DY[d] * w + DX[d];
    if (j >= 0 && j < size && height[j] < height[best]) best = j;
  }
  return best;
}
