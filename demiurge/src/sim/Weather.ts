import { BIOMES, CYCLONE, DRIFTS, MICROCLIMATE, RAIN, REFERENCE_AREA, SHOWER, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER, WEATHER, WORLD_SIZES } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { landHeight, type World } from '../world/World';
import { Drifts, frostOf } from './Drifts';
import { coverOfSky, densityOf, rainOf, reachOf, smooth, type Front, type FrontKind, type Swirl } from './Fronts';

const { every: RUN, cell: CELL } = WEATHER;
const mix = ([from, to]: readonly [number, number], t: number): number => from + (to - from) * t;

/** Wishes about a front that is called, by a god or by a disaster. */
export interface Call {
  /** Half its length and depth in tiles. */
  length?: number;
  depth?: number;
  /** Degrees by which it cools the air below. */
  chill?: number;
  /** Ticks until it is there. */
  growing?: number;
  /** Share of the pace of the air at which it goes, and how much harder it falls. */
  pace?: number;
  dense?: number;
}

/**
 * The weather of the whole map. Fronts are born over the windward edge, travel with the wind to the
 * other one, rain more where the air has to climb and hardly at all over deserts, and die of it.
 * What is above and below them lies in two coarse maps, so that asking for it costs nothing.
 */
export class Weather implements System {
  readonly id = 'weather';
  readonly every = RUN;
  readonly fronts: Front[] = [];
  /** 0 = as always, 1 = not a drop falls anywhere. Droughts set it. */
  dryness = 0;
  /** Where all fronts are going, in tiles per tick. */
  vx = 0;
  vy = 0;
  /** Tick of the last run. */
  at = 0;
  /** One value per cell of 4×4 tiles: share of the sky under clouds of fronts, how hard rain or snow falls and how thick thunderclouds are (0..1), and by how many degrees the clouds cool the air. */
  cols = 0;
  rows = 0;
  cloud = new Float32Array(0);
  rain = new Float32Array(0);
  thunder = new Float32Array(0);
  chill = new Float32Array(0);
  /** Share of the rain that reaches the ground, by how humid the land is; and the mean height of the land. */
  damp = new Float32Array(0);
  private lofty = new Float32Array(0);
  private readonly drifts = new Drifts();
  private nextId = 1;
  /** Fronts of large worlds are deeper and faster. */
  private scale = 1;
  /** Some cloud is still in the maps. */
  private overcast = false;

  init(s: Sim): void {
    const { world } = s;
    this.fronts.length = 0;
    this.dryness = 0;
    this.overcast = false;
    this.nextId = 1;
    this.at = s.tick;
    this.scale = Math.sqrt(world.w / WEATHER.side);
    this.cols = Math.ceil(world.w / CELL);
    this.rows = Math.ceil(world.h / CELL);
    const n = this.cols * this.rows;
    for (const key of ['cloud', 'rain', 'thunder', 'chill', 'damp', 'lofty'] as const) this[key] = new Float32Array(n);
    this.drifts.init(this);
    this.survey(world);
    this.steer(s, 1);
  }

  /** Snow lies on a tile that no front has brought there: from now on the air takes it. */
  lie(x: number, y: number): void {
    this.drifts.lie(((y / CELL) | 0) * this.cols + ((x / CELL) | 0));
  }

  tick(s: Sim): void {
    // The land changes slowly, and so does the climate.
    if (s.tick % TICKS_PER_SEASON < RUN) this.survey(s.world);
    this.steer(s, WEATHER.turn * RUN);
    this.arrive(s);
    this.travel(s);
    this.at = s.tick;
    if (this.fronts.length > 0 || this.overcast) this.paint(s);
    this.overcast = this.fronts.length > 0;
    this.drifts.tick(s, this);
    if (this.overcast) this.douse(s);
  }

  /** How hard rain or snow falls at a place, 0..1. The cloud of the player is not a front. */
  rainAt(x: number, y: number): number {
    return this.sample(this.rain, x, y);
  }

  /** Share of the sky that clouds of a front cover, 0..1. */
  cloudAt(x: number, y: number): number {
    return this.sample(this.cloud, x, y);
  }

  /** How thick the clouds of a thunderstorm are, 0..1. */
  thunderAt(x: number, y: number): number {
    return this.sample(this.thunder, x, y);
  }

  /** Degrees by which the clouds above a place cool its air. */
  chillAt(x: number, y: number): number {
    return this.sample(this.chill, x, y);
  }

  /** Share of the rain that gets to the ground, by how dry the land is. */
  dampAt(x: number, y: number): number {
    return this.sample(this.damp, x, y);
  }

  /** 0 = whatever falls at a tile is rain, 1 = snow. */
  snowShare({ world, seasons }: Sim, i: number): number {
    const x = (i % world.w) + 0.5;
    const y = Math.floor(i / world.w) + 0.5;
    return frostOf(seasons.airAt(world, i) - this.sample(this.chill, x, y));
  }

  /** Brings a front that is over a place soon, whatever the season. */
  call(s: Sim, kind: FrontKind, x: number, y: number, { length, depth, chill, growing = WEATHER.called, pace = 1, dense = 1 }: Call = {}): Front {
    const side = s.world.w;
    // It arrives as it grows, and its middle passes over the place soon after.
    const ahead = growing * 0.7 * pace;
    const front = this.add(s, {
      kind, x: x - this.vx * ahead, y: y - this.vy * ahead, growing, pace, dense, yields: 1,
      length: length ?? side * 0.26, depth: depth ?? mix(WEATHER.depth, 0.5) * this.scale, chill: chill ?? (kind === 'snow' ? DRIFTS.called : DRIFTS.chill),
    });
    // Nobody calls a front to stand in a hole of its clouds.
    let thickest = 0;
    let { seed } = front;
    for (let n = 0; n < WEATHER.tries; n++) {
      const other = { ...front, seed: s.rng.range(0, 64), grown: 1, age: growing * 0.7 };
      let sum = 0;
      for (let k = 0; k < 25; k++) sum += densityOf(other, ((k % 5) - 2) * 5, (Math.floor(k / 5) - 2) * 5);
      if (sum <= thickest) continue;
      thickest = sum;
      seed = other.seed;
    }
    front.seed = seed;
    return front;
  }

  /** All fronts dissolve. */
  clear(): void {
    for (const f of this.fronts) f.leaving = true;
  }

  private add(s: Sim, born: Pick<Front, 'kind' | 'x' | 'y' | 'length' | 'depth' | 'growing' | 'yields' | 'chill' | 'pace' | 'dense'>): Front {
    const { rng } = s;
    const pace = Math.max(0.01, Math.hypot(this.vx, this.vy));
    const front: Front = {
      ...born, id: this.nextId++, cos: this.vx / pace, sin: this.vy / pace, bow: born.length * rng.range(WEATHER.bow[0], WEATHER.bow[1]), seed: rng.range(0, 64),
      age: 0, grown: 0, water: 1, vx: this.vx * born.pace, vy: this.vy * born.pace, leaving: false, told: false, charge: 0, hailed: false,
      mass: s.planet.pressure.massOf(this.vx / pace, this.vy / pace, born.kind === 'storm'),
    };
    this.fronts.push(front);
    return front;
  }

  /** The clouds of a great storm. Where they go, and how long they last, `physics/Cyclones` knows. */
  wind(s: Sim, x: number, y: number, swirl: Swirl): Front {
    const length = swirl.radius * CYCLONE.reach;
    const front = { ...this.add(s, { kind: 'tempest', x, y, length, depth: length, growing: CYCLONE.growing, yields: 1, chill: CYCLONE.chill, pace: 0, dense: CYCLONE.dense }), bow: 0, swirl };
    this.fronts[this.fronts.length - 1] = front;
    return front;
  }

  /** The high air follows the wind on the ground, but slowly: a front never turns on the spot. */
  private steer({ wind }: Sim, follow: number): void {
    const now = Math.atan2(this.vy, this.vx);
    const turn = Math.atan2(wind.y, wind.x) - now;
    const angle = now + Math.atan2(Math.sin(turn), Math.cos(turn)) * follow;
    const was = Math.hypot(this.vx, this.vy);
    const pace = was + (mix(WEATHER.pace, wind.strength) * this.scale - was) * follow;
    this.vx = Math.cos(angle) * pace;
    this.vy = Math.sin(angle) * pace;
  }

  /** How dry, how high: what the land makes of the rain, cell by cell. */
  private survey(world: World): void {
    const { cols, rows, damp, lofty } = this;
    const [low, high] = WEATHER.thirst;
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        let moisture = 0;
        let height = 0;
        for (let k = 0; k < 4; k++) {
          const x = Math.min(world.w - 1, cx * CELL + (k & 1) * 2);
          const y = Math.min(world.h - 1, cy * CELL + (k >> 1) * 2);
          const i = y * world.w + x;
          moisture += world.water[i] === WATER.ocean ? high : world.moisture[i];
          height += Math.max(0, landHeight(world.height[i]));
        }
        damp[c] = WEATHER.desert + (1 - WEATHER.desert) * smooth((moisture / 4 - low) / (high - low));
        lofty[c] = height / 4;
      }
    }
  }

  /** A new front, now and then, over the edge the wind comes from. */
  private arrive(s: Sim): void {
    const { rng, world } = s;
    const roll = rng.float();
    const size = world.w <= WORLD_SIZES.S ? 0 : world.w <= WORLD_SIZES.M ? 1 : 2;
    const season = Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);
    const births = mix(WEATHER.births, Math.min(1, world.size / REFERENCE_AREA)) * WEATHER.season[season] * (1 - this.dryness);
    if (this.fronts.filter((f) => !f.swirl).length >= WEATHER.most[size] || roll >= (births * RUN) / TICKS_PER_YEAR) return;
    const pace = Math.hypot(this.vx, this.vy);
    const cos = this.vx / pace;
    const sin = this.vy / pace;
    const side = world.w;
    let length = side * rng.range(WEATHER.length[0], WEATHER.length[1]);
    let depth = this.scale * rng.range(WEATHER.depth[0], WEATHER.depth[1]);
    const offset = rng.range(-0.34, 0.34) * side;
    const warm = this.warmth(s, cos, sin, offset);
    const storm = rng.float() < WEATHER.thunder[season] && warm > WEATHER.warm;
    if (storm) {
      length *= WEATHER.storm.length;
      depth *= WEATHER.storm.depth;
    }
    // Its foremost clouds are just beyond the edge.
    const far = ((Math.abs(cos) + Math.abs(sin)) * side) / 2 + depth;
    const yields = storm && rng.float() < WEATHER.drought ? WEATHER.virga : 1;
    this.add(s, {
      kind: storm ? 'storm' : 'rain', x: side / 2 - cos * far - sin * offset, y: side / 2 - sin * far + cos * offset, growing: WEATHER.grow, pace: 1, dense: 1, yields, length, depth, chill: storm ? DRIFTS.chill / 2 : DRIFTS.chill,
    });
  }

  /** Mean temperature of the air over the land on the way of a front. */
  private warmth({ world, seasons }: Sim, cos: number, sin: number, offset: number): number {
    let sum = 0;
    let n = 0;
    for (let k = -4; k <= 4; k++) {
      const i = world.at(world.w / 2 + cos * k * world.w * 0.11 - sin * offset, world.h / 2 + sin * k * world.h * 0.11 + cos * offset);
      if (i < 0 || BIOMES[world.biome[i]].material === 'water') continue;
      sum += seasons.airAt(world, i);
      n++;
    }
    return n === 0 ? -Infinity : sum / n;
  }

  private travel({ world }: Sim): void {
    const { fronts, vx, vy } = this;
    const pace = Math.hypot(vx, vy);
    for (let k = fronts.length - 1; k >= 0; k--) {
      const f = fronts[k];
      if (!f.swirl) {
        f.vx = vx * f.pace;
        f.vy = vy * f.pace;
        f.cos = vx / pace;
        f.sin = vy / pace;
      }
      f.x += f.vx * RUN;
      f.y += f.vy * RUN;
      f.age += RUN;
      const beyond = (f.x - world.w / 2) * f.cos + (f.y - world.h / 2) * f.sin - ((Math.abs(f.cos) + Math.abs(f.sin)) * world.w) / 2;
      if (!f.swirl && (f.water < WEATHER.dry || beyond > f.depth)) f.leaving = true;
      const most = f.swirl ? 1 : 1 - this.dryness * 0.45;
      if (f.leaving) f.grown -= RUN / WEATHER.fade;
      else f.grown = Math.min(most, f.grown + RUN / f.growing);
      if (f.grown <= 0 && f.leaving) fronts.splice(k, 1);
    }
  }

  /** Draws all fronts into the maps of clouds and rain, and settles how much water that has cost them. */
  private paint({ world, droughts, tick, planet: { pressure } }: Sim): void {
    const { cols, rows, cloud, rain, thunder, chill, damp, lofty, fronts, vx, vy } = this;
    cloud.fill(0);
    rain.fill(0);
    thunder.fill(0);
    chill.fill(0);
    // The neighbor from which the air comes, and the one it goes to.
    const pace = Math.hypot(vx, vy);
    let stepX = Math.round(vx / pace);
    let stepY = Math.round(vy / pace);
    const wet = 1 - this.dryness;
    for (const f of fronts) {
      const reach = reachOf(f);
      const x0 = Math.max(0, Math.floor((f.x - reach) / CELL));
      const y0 = Math.max(0, Math.floor((f.y - reach) / CELL));
      const x1 = Math.min(cols - 1, Math.floor((f.x + reach) / CELL));
      const y1 = Math.min(rows - 1, Math.floor((f.y + reach) / CELL));
      const strength = f.yields * wet * smooth(f.water / 0.45) * f.dense;
      let spent = 0;
      let taken = 0;
      let cells = 1;
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const density = densityOf(f, (cx + 0.5) * CELL - f.x, (cy + 0.5) * CELL - f.y);
          if (density <= 0) continue;
          const c = cy * cols + cx;
          cells++;
          // Below a high the clouds dissolve.
          const p = Math.min(pressure.rows - 1, cy >> 1) * pressure.cols + Math.min(pressure.cols - 1, cx >> 1);
          const clear = f.dense > 1 ? 0 : pressure.dry[p];
          const cover = coverOfSky(density) * (1 - clear * 0.8);
          if (cover > cloud[c]) cloud[c] = cover;
          if ((f.kind === 'storm' || f.kind === 'tempest') && cover > thunder[c]) thunder[c] = cover;
          if (cover * f.chill > chill[c]) chill[c] = cover * f.chill;
          const down = rainOf(density) * strength;
          if (f.swirl) {
            // Around an eye the wind climbs other slopes than everywhere else.
            const [ax, ay] = [(cx + 0.5) * CELL - f.x, (cy + 0.5) * CELL - f.y];
            const away = Math.max(1, Math.hypot(ax, ay));
            stepX = Math.round((-ay * f.swirl.spin) / away);
            stepY = Math.round((ax * f.swirl.spin) / away);
          }
          const from = lofty[Math.max(0, Math.min(rows - 1, cy - stepY)) * cols + Math.max(0, Math.min(cols - 1, cx - stepX))];
          const to = lofty[Math.max(0, Math.min(rows - 1, cy + stepY)) * cols + Math.max(0, Math.min(cols - 1, cx + stepX))];
          const lift = Math.max(WEATHER.slope[0], Math.min(WEATHER.slope[1], 1 + (to - from) * WEATHER.lift));
          const held = droughts.list.length === 0 ? 0 : droughts.gripAt(tick, (cx + 0.5) * CELL, (cy + 0.5) * CELL);
          const here = Math.min(1, down * Math.max(damp[c], f.dense - 1) * lift * (1 + pressure.woods[p] * MICROCLIMATE.rain)) * (1 - held) * (1 - clear);
          if (here > rain[c]) rain[c] = here;
          if (lofty[c] > 0) spent += here * lift;
          else taken++;
        }
      }
      f.water = Math.min(1, f.water - (spent / cells) * WEATHER.loss + (taken / cells) * WEATHER.refill);
      if (this.outside(world, f)) f.water = Math.max(f.water, WEATHER.dry);
    }
  }

  /** Nothing of it is over the map yet: it cannot run dry. */
  private outside(world: World, f: Front): boolean {
    return f.age < WEATHER.grow || f.x < 0 || f.y < 0 || f.x > world.w || f.y > world.h;
  }

  /** Rain and snow put out fires. */
  private douse(s: Sim): void {
    const { fire, world, rng, effects } = s;
    for (let k = fire.tiles.length - 1; k >= 0; k--) {
      const i = fire.tiles[k];
      const x = (i % world.w) + 0.5;
      const y = Math.floor(i / world.w) + 0.5;
      const down = this.rainAt(x, y);
      if (down < SHOWER.least || rng.float() > 1 - (1 - RAIN.douse * down) ** RUN) continue;
      fire.extinguish(s, i);
      effects.burst('steam', x, y);
      if (rng.float() < 0.3) effects.sound('hiss', x, y, 0.5);
    }
  }

  /** Between the middles of four cells values change evenly. */
  private sample(map: Float32Array, x: number, y: number): number {
    const { cols, rows } = this;
    const u = Math.max(0, Math.min(cols - 1.001, x / CELL - 0.5));
    const v = Math.max(0, Math.min(rows - 1.001, y / CELL - 0.5));
    const cx = Math.floor(u);
    const cy = Math.floor(v);
    const c = cy * cols + cx;
    const su = u - cx;
    const sv = v - cy;
    return (map[c] * (1 - su) + map[c + 1] * su) * (1 - sv) + (map[c + cols] * (1 - su) + map[c + cols + 1] * su) * sv;
  }
}
