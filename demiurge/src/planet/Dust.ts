import { CROP, DUST } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { Haze } from './Haze';

/** One dust storm, for as long as there is a word to say about it. */
interface Storm {
  readonly from: number;
  /** Most cells it has covered at once, crops it has smothered, and the city it went over. */
  most: number;
  crops: number;
  city: number;
}

/**
 * Dust in the air. A hard wind lifts it from bare dry ground, carries it over the land, dims the light below it, and
 * lets it fall where it grows calm. Rain washes it out. Cells are those of `Pressure`.
 */
export class Dust extends Haze implements System {
  readonly id = 'dust';
  readonly every = DUST.every;
  /** Cells in which it is a storm now. */
  covers = 0;
  storm: Storm | null = null;
  private sand = new Float32Array(0);

  constructor() {
    super(DUST);
  }

  override init(s: Sim): void {
    super.init(s);
    this.covers = 0;
    this.storm = null;
  }

  tick(s: Sim): void {
    if (!this.any && !this.storm && s.air.peak < DUST.from) return;
    this.sand = s.planet.pressure.sand;
    this.drive(s);
    let covers = 0;
    let [sumX, sumY] = [0, 0];
    for (let c = 0; c < this.thick.length; c++) {
      if (this.thick[c] < DUST.storm) continue;
      covers++;
      sumX += ((c % this.cols) + 0.5) * this.side;
      sumY += (Math.floor(c / this.cols) + 0.5) * this.side;
    }
    this.covers = covers;
    this.tell(s, sumX / Math.max(1, covers), sumY / Math.max(1, covers));
    if (covers > 0) this.smother(s);
  }

  /** A hard wind over dry sand. */
  protected source(c: number, force: number, rain: number): number {
    return rain > 0.05 || force <= DUST.from ? 0 : this.sand[c] * ((force - DUST.from) / (1 - DUST.from)) * DUST.lifts;
  }

  /** Degrees that the dust above a cell takes from the day. */
  chill(c: number): number {
    return this.any ? this.thick[c] * DUST.cool : 0;
  }

  /** Share of their pace that is left to walkers. */
  pace(x: number, y: number): number {
    return 1 - this.at(x, y) * (1 - DUST.slow);
  }

  private tell(s: Sim, x: number, y: number): void {
    const { storm, covers } = this;
    if (!storm) {
      if (covers < DUST.worth) return;
      this.storm = { from: s.tick, most: covers, crops: 0, city: 0 };
      s.events.emit('dust.began', 1, {}, x, y);
      s.effects.sound('sandstorm', x, y, 0.9, 1);
      return;
    }
    storm.most = Math.max(storm.most, covers);
    if (covers > 0 && this.runs % 4 === 0) s.effects.sound('sandstorm', x, y, Math.min(1, covers / DUST.worth) * 0.8, s.rng.range(0.85, 1.1));
    if (covers >= DUST.over) return;
    this.storm = null;
    const town = s.cities.get(storm.city);
    if (town) s.events.emit('dust.over', 1, { name: town.name, city: town.id, crops: storm.crops }, town.x, town.y);
  }

  /** Fields below it are buried, here and there. */
  private smother({ world, rng }: Sim): void {
    const { cols, thick, side, storm } = this;
    for (let c = 0; c < thick.length; c++) {
      if (thick[c] < DUST.storm) continue;
      for (let n = 0; n < 8; n++) {
        const x = Math.floor(((c % cols) + rng.float()) * side);
        const y = Math.floor((Math.floor(c / cols) + rng.float()) * side);
        const i = world.at(x, y);
        if (i < 0) continue;
        if (storm && world.owner[i] !== 0) storm.city = world.owner[i];
        if (world.crop[i] < CROP.sown || rng.float() > DUST.smothers * thick[c]) continue;
        world.crop[i] = CROP.tilled;
        world.touch(i);
        if (storm) storm.crops++;
      }
    }
  }
}
