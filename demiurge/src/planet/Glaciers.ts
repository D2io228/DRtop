import { GLACIER as G, ICE, ROCKS, SEA, STAGE, TICKS_PER_YEAR, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { floesIn } from '../physics/Keeping';
import { clearTree } from '../sim/Trees';
import type { World } from '../world/World';

const { cell: CELL } = G;
const SOFT = Float32Array.from(ROCKS, ({ hard }) => (1 - hard) / 0.88);

/**
 * Ice that outlives the summer. It grows where the year is cold enough, flows downhill under its own weight, scours the
 * rock it slides over and leaves it as a moraine where it melts. What it holds is missing in the sea (`Hydrosphere`).
 */
export class Glaciers implements System {
  readonly id = 'glaciers';
  readonly every = G.every;
  wide = 0;
  high = 0;
  /** Mean thickness of the ice in every cell, and the rubble in it, both in height units. */
  thick = new Float32Array(0);
  private rubble = new Float32Array(0);
  /** All ice (height units × tiles), rock it has scoured away, and ice that has broken off into the sea. */
  volume = 0;
  scoured = 0;
  calved = 0;
  /** Ice that has not yet made a whole mountain. */
  private loose = 0;
  private row = 0;

  init(s: Sim): void {
    const { world } = s;
    this.wide = Math.ceil(world.w / CELL);
    this.high = Math.ceil(world.h / CELL);
    this.thick = new Float32Array(this.wide * this.high);
    this.rubble = new Float32Array(this.wide * this.high);
    this.volume = this.scoured = this.calved = this.loose = this.row = 0;
    // The ice is as old as the mountains: it has had time to come down its valleys.
    for (let c = 0; c < this.thick.length; c++) {
      const i = this.tileOf(world, c);
      if (world.water[i] !== WATER.ocean) this.thick[c] = Math.max(0, Math.min(G.most, (G.line - world.temperature[i]) * G.perDegree));
    }
    for (let n = 0; n < 130; n++) for (let y = 0; y < this.high; y++) this.live(s, y, 0.35, false);
    this.calved = 0;
    this.weigh();
    for (let y = 0; y < this.high; y++) this.lay(world, y);
  }

  /** Where a glacier reaches the sea its front breaks off, and mountains of ice drift away. */
  private calve(s: Sim, c: number, ice: number, real: boolean): void {
    this.calved += ice;
    if (!real || (this.loose += ice) < G.berg) return;
    this.loose = 0;
    if (floesIn(s) >= ICE.breaks.most) return;
    const { rng, world } = s;
    const i = this.tileOf(world, c);
    const [x, y] = [(i % world.w) + 0.5, Math.floor(i / world.w) + 0.5];
    s.things.drop(s, 'floe', x, y, 0, 0, 0, 0, { size: rng.range(G.bergs[0], G.bergs[1]), source: 'ice', look: rng.int(0, 2) });
    s.effects.sound('icebreak', x, y, 0.7, 0.6);
    s.effects.burst('snow', x, y, 0.6, 1.4);
  }

  /** What of it is seen on the tiles of one row of cells. */
  private lay(world: World, row: number): void {
    const { w, h, glacier, water, treeStage } = world;
    const { wide, high, thick } = this;
    for (let cx = 0, c = row * wide; cx < wide; cx++, c++) {
      const near = thick[c] + (cx > 0 ? thick[c - 1] : 0) + (cx < wide - 1 ? thick[c + 1] : 0) + (row > 0 ? thick[c - wide] : 0) + (row < high - 1 ? thick[c + wide] : 0) > 0;
      for (let y = row * CELL; y < Math.min(h, (row + 1) * CELL); y++) {
        for (let i = y * w + cx * CELL, end = Math.min(y * w + w, i + CELL); i < end; i++) {
          const ice = near && water[i] !== WATER.ocean ? Math.min(255, Math.round(this.over(world, i) * G.shows)) : 0;
          // A picture is painted again only when anybody would see the difference.
          if (Math.abs(ice - glacier[i]) < (ice === 0 ? 1 : 14)) continue;
          glacier[i] = ice;
          // No tree keeps its hold in moving ice.
          if (ice > G.bares && treeStage[i] !== STAGE.none) clearTree(world, i);
          world.touch(i);
        }
      }
    }
  }

  private weigh(): void {
    let sum = 0;
    for (let c = 0; c < this.thick.length; c++) sum += this.thick[c];
    this.volume = sum * CELL * CELL;
  }

  tick(s: Sim): void {
    const rows = Math.ceil(this.high / G.parts);
    const years = (G.every * Math.ceil(this.high / rows)) / TICKS_PER_YEAR;
    for (let n = 0; n < rows; n++) {
      this.live(s, this.row, years, true);
      this.lay(s.world, this.row);
      if (++this.row < this.high) continue;
      this.row = 0;
      this.weigh();
      return;
    }
  }

  /** Thickness of the ice over a tile: it fills the hollows and leaves the ridges bare. */
  over(world: World, i: number): number {
    const { w, height } = world;
    const { wide, high, thick } = this;
    const c = (((i / w) | 0) >> 2) * wide + ((i % w) >> 2);
    if (thick[c] === 0) return 0;
    const u = ((i % w) + 0.5) / CELL - 0.5;
    const v = (((i / w) | 0) + 0.5) / CELL - 0.5;
    const cx = Math.max(0, Math.min(wide - 2, Math.floor(u)));
    const cy = Math.max(0, Math.min(high - 2, Math.floor(v)));
    const fx = Math.max(0, Math.min(1, u - cx));
    const fy = Math.max(0, Math.min(1, v - cy));
    const k = cy * wide + cx;
    const mean = (thick[k] * (1 - fx) + thick[k + 1] * fx) * (1 - fy) + (thick[k + wide] * (1 - fx) + thick[k + wide + 1] * fx) * fy;
    const ground = this.bed(world, c);
    return Math.max(0, mean + (ground - height[i]) * 0.5);
  }

  /** The tile in the middle of a cell. */
  tileOf(world: World, c: number): number {
    return Math.min(world.h - 1, ((c / this.wide) | 0) * CELL + 2) * world.w + Math.min(world.w - 1, (c % this.wide) * CELL + 2);
  }

  /** Mean height of the ground of a cell, from four places in it. */
  private bed(world: World, c: number): number {
    const { height, w } = world;
    const i = this.tileOf(world, c) - w - 1;
    return (height[i] + height[i + 2] + height[i + 2 * w] + height[i + 2 * w + 2]) / 4;
  }

  /** One row of cells lives through so many years. */
  private live(s: Sim, y: number, years: number, real: boolean): void {
    const { world } = s;
    const { wide, high, thick, rubble } = this;
    const ahead = s.climes.ahead(s);
    for (let x = 0, c = y * wide; x < wide; x++, c++) {
      const i = this.tileOf(world, c);
      const air = world.temperature[i] + ahead;
      const { [c]: before } = thick;
      if (before === 0 && air >= G.line) continue;
      if (world.water[i] === WATER.ocean) {
        thick[c] = rubble[c] = 0;
        continue;
      }
      let ice = before;
      if (air < G.line) {
        const goal = Math.min(G.most, (G.line - air) * G.perDegree);
        if (goal > ice) ice += (goal - ice) * Math.min(1, (years / G.grows) * (0.5 + world.moisture[i]));
      } else {
        const melts = Math.min(ice, (G.melts[0] + G.melts[1] * (air - G.line)) * years);
        if (real && rubble[c] > 0) this.drop(s, c, i, ice > melts ? rubble[c] * (melts / ice) : rubble[c]);
        ice -= melts;
      }
      thick[c] = ice;
      if (ice === 0) continue;
      const bed = this.bed(world, c);
      const top = bed + ice;
      let passes = 0;
      for (let d = 0; d < 4; d++) {
        const n = d === 0 ? c - 1 : d === 1 ? c + 1 : d === 2 ? c - wide : c + wide;
        if (d === 0 ? x === 0 : d === 1 ? x === wide - 1 : d === 2 ? y === 0 : y === high - 1) continue;
        const j = this.tileOf(world, n);
        const sea = world.water[j] === WATER.ocean;
        const falls = top - (sea ? SEA : this.bed(world, n) + thick[n]);
        if (falls <= 0) continue;
        const flows = Math.min(thick[c] * G.share, falls * G.share, G.creep * ice * ice * ice * falls * years);
        if (flows <= 0) continue;
        const carried = rubble[c] * (flows / thick[c]);
        thick[c] -= flows;
        rubble[c] -= carried;
        passes += flows;
        if (sea) this.calve(s, n, flows * CELL * CELL, real);
        else {
          thick[n] += flows;
          rubble[n] += carried;
        }
      }
      if (!real) continue;
      if (passes > 0 && years > 0) this.scour(s, c, i, passes);
      if (thick[c] >= G.heavy) this.crush(s, c);
    }
  }

  /** Ice that slides takes the rock with it, the soft one first. */
  private scour(s: Sim, c: number, i: number, passes: number): void {
    const { world } = s;
    const takes = Math.min(0.0006, passes * G.scours * SOFT[world.rock[i]]);
    if (takes < 1e-7) return;
    this.rubble[c] += takes;
    this.scoured += takes * CELL * CELL;
    this.lift(s, c, -takes);
  }

  private drop(s: Sim, c: number, i: number, rubble: number): void {
    this.rubble[c] -= rubble;
    if (s.world.water[i] === WATER.none) this.lift(s, c, rubble * G.moraine);
  }

  private lift({ world, land }: Sim, c: number, by: number): void {
    const { height, w, h, water } = world;
    const x0 = (c % this.wide) * CELL;
    const y0 = ((c / this.wide) | 0) * CELL;
    for (let y = y0; y < Math.min(h, y0 + CELL); y++) {
      for (let x = x0; x < Math.min(w, x0 + CELL); x++) {
        const i = y * w + x;
        if (water[i] !== WATER.ocean) land.settle(i, Math.max(SEA + 0.0006, height[i] + by));
      }
    }
  }

  /** Nothing that stands is stronger than a glacier. */
  private crush(s: Sim, c: number): void {
    const { world, buildings } = s;
    const x0 = (c % this.wide) * CELL;
    const y0 = ((c / this.wide) | 0) * CELL;
    for (let y = y0; y < Math.min(world.h, y0 + CELL); y++) {
      for (let x = x0; x < Math.min(world.w, x0 + CELL); x++) {
        const i = y * world.w + x;
        if (world.treeStage[i] !== 0) {
          clearTree(world, i);
          world.touchTree(i);
        }
        if (world.grass[i] > 0) world.grass[i] = 0;
        const b = world.building[i] === 0 ? null : world.buildings[world.building[i]];
        if (b) buildings.damage(s, b, 40, 'land');
      }
    }
  }
}
