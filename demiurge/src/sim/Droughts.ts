import { AQUIFER, CLIME, DROUGHT, REFERENCE_AREA, STAGE, TICKS_PER_YEAR, TREES, WATER, yearsToTicks } from '../engine/config';
import type { City } from '../civ/City';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { setTree } from './Trees';

/** Months without rain over one part of the world. */
export interface Drought {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly from: number;
  readonly until: number;
  readonly strength: number;
  /** The city that suffers most, 0 = none. */
  readonly city: number;
  readonly name: string;
}

const EVERY = 4;

/** Where the ground dries out: under a drought, and everywhere when the whole world is too hot. Rain heals it. */
export class Droughts implements System {
  readonly id = 'droughts';
  readonly every = EVERY;
  readonly list: Drought[] = [];
  private count = 0;
  /** Row the next look begins with, and whether any ground was still dry in this pass, and in the last one. */
  private row = 0;
  private thirst = false;
  private dry = false;
  /** What the sky has been told of the heat. */
  private haze = 0;

  init(): void {
    this.list.length = 0;
    this.count = this.row = this.haze = 0;
    this.thirst = this.dry = false;
  }

  /** How dry the heat alone makes damp ground, 0..1. */
  heat(s: Sim): number {
    const { from, span, most } = CLIME.heat;
    return Math.min(most, Math.max(0, (s.climes.offset - from) / span));
  }

  /** The one that lies over a place, or null. */
  at(x: number, y: number): Drought | null {
    return this.list.find((d) => Math.hypot(d.x - x, d.y - y) < d.radius) ?? null;
  }

  /** How hard droughts hold a place at this moment, 0..1: from there no rain falls either. */
  gripAt(tick: number, x: number, y: number): number {
    let most = 0;
    for (const d of this.list) {
      const off = ((d.x - x) ** 2 + (d.y - y) ** 2) / (d.radius * d.radius);
      if (off >= 1) continue;
      const ramp = (d.until - d.from) * DROUGHT.ramp;
      const pace = Math.min(1, (tick - d.from) / ramp, (d.until - tick) / ramp);
      most = Math.max(most, d.strength * pace * Math.min(1, (1 - off) * 2.2));
    }
    return most;
  }

  begin(s: Sim, x: number, y: number, radius: number, years: number, strength: number): Drought {
    let city: City | null = null;
    for (const c of s.cities.list) if (Math.hypot(c.x - x, c.y - y) < radius * 0.8 && c.members.length > (city?.members.length ?? 0)) city = c;
    const drought = { id: ++this.count, x, y, radius, from: s.tick, until: s.tick + yearsToTicks(years), strength, city: city?.id ?? 0, name: city?.name ?? '' };
    this.list.push(drought);
    s.events.emit('drought.began', city ? 2 : 1, { name: drought.name, city: drought.city }, city?.x ?? x, city?.y ?? y);
    return drought;
  }

  tick(s: Sim): void {
    for (let k = this.list.length - 1; k >= 0; k--) if (s.tick >= this.list[k].until) this.list.splice(k, 1);
    this.chance(s);
    const heat = this.heat(s);
    // Hot years have fewer and thinner clouds.
    if (heat !== this.haze) s.weather.dryness = this.haze = heat;
    if (this.list.length === 0 && heat === 0 && !this.dry && !this.thirst) return;
    const rows = Math.ceil((s.world.h * EVERY) / DROUGHT.pass);
    for (let n = 0; n < rows; n++) {
      this.parch(s, this.row, heat);
      if (++this.row < s.world.h) continue;
      this.row = 0;
      this.dry = this.thirst;
      this.thirst = false;
      return;
    }
  }

  private chance(s: Sim): void {
    const { world, rng } = s;
    if (rng.float() >= ((DROUGHT.perYear * EVERY) / TICKS_PER_YEAR) * (world.size / REFERENCE_AREA)) return;
    const i = rng.int(0, world.size - 1);
    if (world.isDeep(i) || world.moisture[i] > DROUGHT.damp || world.temperature[i] < DROUGHT.warmth[0] || world.temperature[i] > DROUGHT.warmth[1]) return;
    this.begin(s, i % world.w, (i / world.w) | 0, rng.range(DROUGHT.radius[0], DROUGHT.radius[1]), rng.range(DROUGHT.years[0], DROUGHT.years[1]), rng.range(DROUGHT.strength[0], DROUGHT.strength[1]));
  }

  /** One row of the land follows the sky above it. */
  private parch(s: Sim, y: number, heat: number): void {
    const { world, rng } = s;
    const { w, dry, wet, water, moisture, treeStage, treeSpecies } = world;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      if (water[i] !== WATER.none) continue;
      const goal = Math.max(this.gripAt(s.tick, x, y), heat > 0 && moisture[i] < CLIME.heat.damp ? heat * (1.25 - moisture[i]) : 0);
      const now = dry[i];
      // Where there is water below, wells and roots reach it.
      if (now === 0 && goal === 0) continue;
      const next = wet[i] > 0 ? now * DROUGHT.rained : now + (Math.min(1, goal * (1 + AQUIFER.wells * (1 - 2 * world.groundAt(i)))) * 255 - now) * DROUGHT.follows;
      dry[i] = next < 3 && goal === 0 ? 0 : next;
      this.thirst = true;
      // Old trees do not live through it.
      if (next > 200 && treeStage[i] === STAGE.old && TREES[treeSpecies[i]].wetness[0] > 0.2 && rng.float() < 0.02) setTree(world, i, treeSpecies[i], STAGE.snag);
    }
  }
}
