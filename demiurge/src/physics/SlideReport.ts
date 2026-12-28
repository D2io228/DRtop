import { FALLS, LOST_WOODS, SLIDE, SPARKS, type FallId, type LostWoodId, type SparkId } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAGE_OF_SLIDE, type Slide } from './Slide';

/** What is remembered of a slide. */
export interface SlideRecord {
  readonly id: number;
  readonly kind: FallId;
  readonly tick: number;
  readonly x: number;
  readonly y: number;
  readonly toX: number;
  readonly toY: number;
  /** Tiles of the scar, and height units on one tile that came down. */
  readonly tiles: number;
  readonly volume: number;
  /** What set it off, and the wood that had held it, lost in this year. */
  readonly spark: SparkId;
  readonly wood: LostWoodId;
  readonly year: number;
  readonly trees: number;
  readonly roads: number;
  /** River tile that it blocks, or -1. */
  readonly dam: number;
  dead: number;
  beasts: number;
  ruined: number;
}

export function recordOf(slide: Slide): SlideRecord {
  const { id, kind, born, x, y, toX, toY, scar, volume, gained, reason, trees, roads, toll } = slide;
  return {
    id, kind: FALLS[kind], tick: born, x, y, toX, toY, tiles: scar.length, volume: volume + gained, spark: SPARKS[reason.spark], wood: LOST_WOODS[reason.wood], year: reason.year,
    trees, roads, dam: slide.dammed >= SLIDE.dam ? slide.dam : -1, dead: toll.dead, beasts: toll.beasts, ruined: toll.ruined,
  };
}

/** Everybody has been dug out, or given up: what it has cost is known. Harmless ones are only counted. */
export function report(s: Sim, slide: Slide, records: SlideRecord[]): void {
  slide.stage = STAGE_OF_SLIDE.over;
  const { toll } = slide;
  let record = recordOf(slide);
  const known = records.find(({ id }) => id === slide.id);
  if (known) {
    Object.assign(known, { dead: toll.dead, beasts: toll.beasts, ruined: toll.ruined });
    record = known;
  }
  const { kind, spark, wood, year, tiles, trees, roads, dam } = record;
  const blocks = roads >= SLIDE.blocks ? 1 : 0;
  const fields = slide.fields >= SLIDE.blocks ? 1 : 0;
  const harm = toll.dead + toll.ruined > 0 || blocks + fields > 0;
  const { worst } = toll;
  s.events.emit('slide.fell', harm ? 2 : dam >= 0 ? 1 : 0, {
    id: slide.id, kind, spark, wood, year, tiles, trees, roads: blocks, fields, dam: dam >= 0 ? 1 : 0, wave: slide.splash > SLIDE.waves ? 1 : 0,
    dead: toll.dead, beasts: toll.beasts, ruined: toll.ruined, city: worst?.name ?? '', cityId: worst?.city ?? 0,
  }, slide.toX, slide.toY);
}
