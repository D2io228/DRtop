import { CLIMATE_TABLE as TABLE, BANDS, CLIME, TICKS_PER_YEAR, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { climateFertility, deriveBiome } from '../world/Biomes';

export type ClimeCause = 'slider' | 'iceAge' | 'heatwave' | 'ash' | 'star';

/** Something that warms or cools the whole world for a while. */
export interface Clime {
  readonly cause: ClimeCause;
  /** Degrees at its height; it comes and goes softly. */
  readonly degrees: number;
  readonly from: number;
  until: number;
  /** The world has been told that it is there. */
  told: boolean;
}

/** Temperatures at which the climate table changes its mind. */
const EDGES = [TABLE.polar, TABLE.cold, TABLE.mild, TABLE.warm, TABLE.floodWarmth, BANDS.frozenPeak];
/** Below this mean temperature the soil gets poorer. */
const POOR = 4;
/** Keeps soil that has frozen to the bone from forgetting how good it was. */
const ROOT = 0.02;

/**
 * The climate of the whole world: how far it is from what the world was made with. The air follows
 * at once, snow and harvests with it; the land needs years, so forests, grass and deserts move
 * over the map behind it, and come back when it is over.
 */
export class Climes implements System {
  readonly id = 'climes';
  readonly every = 1;
  /** Degrees by which the air is warmer everywhere than the world was made with. */
  offset = 0;
  /** What the player has set the world to, and how far the air has followed. */
  wish = 0;
  slider = 0;
  /** What the land has got used to. */
  private land = 0;
  /** Row that takes the present step next, and the step before it; -1 = the land rests. */
  private row = -1;
  private former = 0;
  readonly list: Clime[] = [];

  init(s: Sim): void {
    this.offset = this.wish = this.slider = this.land = this.former = 0;
    this.row = -1;
    this.list.length = 0;
    s.kit.climate.shift = 0;
  }

  /** `ticks` = how long it lasts, coming and going included. */
  push(s: Sim, cause: ClimeCause, degrees: number, ticks: number): void {
    this.list.push({ cause, degrees, from: s.tick, until: s.tick + ticks, told: false });
  }

  /** The one of a kind that goes on now. */
  now(cause: ClimeCause): Clime | null {
    return this.list.find((c) => c.cause === cause) ?? null;
  }

  /** How strong a clime is at the moment, 0..1. */
  strength({ cause, from, until }: Clime, tick: number): number {
    const { [cause]: [come, go] } = CLIME.shape;
    return Math.max(0, Math.min(1, (tick - from) / ((until - from) * come), (until - tick) / ((until - from) * go)));
  }

  /** Degrees by which the air is ahead of the land: what the season adds to the mean of a tile, and takes from the snowline. */
  ahead(s: Sim): number {
    const { shift } = s.kit.climate;
    return this.offset - (this.row < 0 ? shift : this.former + ((shift - this.former) * this.row) / s.world.h);
  }

  tick(s: Sim): void {
    const pace = CLIME.slider.perYear / TICKS_PER_YEAR;
    this.slider += Math.min(pace, Math.max(-pace, this.wish - this.slider));
    let sum = this.slider;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const { [k]: clime } = this.list;
      if (s.tick >= clime.until) {
        this.list.splice(k, 1);
        this.tell(s, 'climate.over', clime);
      } else {
        sum += clime.degrees * this.strength(clime, s.tick);
        if (!clime.told) {
          clime.told = true;
          this.tell(s, 'climate.turned', clime);
        }
      }
    }
    this.offset = sum;
    this.follow(s);
  }

  private tell(s: Sim, type: 'climate.turned' | 'climate.over', { cause, degrees, from, until }: Clime): void {
    if (cause !== 'iceAge' && cause !== 'heatwave') return;
    s.events.emit(type, type === 'climate.turned' ? 3 : 2, { cause, degrees: Math.round(degrees), years: Math.round((until - from) / TICKS_PER_YEAR) });
  }

  /** The land goes after the air in small steps, each of them from the north to the south. */
  private follow(s: Sim): void {
    const { climate } = s.kit;
    const rate = CLIME.land.perYear / TICKS_PER_YEAR;
    this.land += Math.min(rate, Math.max(-rate, this.offset - this.land));
    if (this.row < 0) {
      const far = Math.abs(this.land - climate.shift);
      if (far < CLIME.land.step && (far === 0 || this.land !== this.offset)) return;
      this.former = climate.shift;
      climate.shift = this.land;
      this.row = 0;
    }
    const rows = Math.ceil(s.world.h / CLIME.land.ticks);
    for (let n = 0; n < rows && this.row < s.world.h; n++) this.move(s, this.row++);
    if (this.row >= s.world.h) this.row = -1;
  }

  /** One row of the land gets another mean temperature. Only what lies on an edge of the climate table changes its face. */
  private move({ world, kit: { climate } }: Sim, y: number): void {
    const { w, temperature, fertility } = world;
    for (let i = y * w, end = i + w; i < end; i++) {
      const before = temperature[i];
      const after = climate.temperatureAt(i);
      if (after === before) continue;
      if (world.isDeep(i)) {
        temperature[i] = after;
        continue;
      }
      const turns = crosses(before, after);
      if (!turns && before > POOR && after > POOR) {
        temperature[i] = after;
        continue;
      }
      const soil = climateFertility(world, i);
      temperature[i] = after;
      if (turns) deriveBiome(world, i);
      fertility[i] = Math.min(1, (fertility[i] * (climateFertility(world, i) + ROOT)) / (soil + ROOT));
    }
  }
}

function crosses(before: number, after: number): boolean {
  const low = Math.min(before, after);
  const high = Math.max(before, after);
  for (const edge of EDGES) if (low < edge && high >= edge) return true;
  return false;
}

/** Whole degrees of an ice age or a heatwave called with a brush of this size. */
export const degreesOf = (cause: 'iceAge' | 'heatwave', size: number): number => Math.round(CLIME[cause].base + CLIME[cause].perSize * size);

/** The player calls an ice age or a heatwave. */
export function callClime(s: Sim, cause: 'iceAge' | 'heatwave', size: number): void {
  s.climes.push(s, cause, degreesOf(cause, size), yearsToTicks(CLIME[cause].years));
}
