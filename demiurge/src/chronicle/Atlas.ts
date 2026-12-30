import { ATLAS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';

/** A town as it stood when a plate was drawn. */
export interface Town {
  readonly id: number;
  readonly realm: number;
  readonly culture: number;
  readonly faith: number;
  /** Counted from 0. */
  readonly race: number;
  readonly people: number;
  readonly x: number;
  readonly y: number;
}

/** Who held which land at one moment. */
export interface Plate {
  readonly tick: number;
  /** Town, number of cells, town, number of cells … from the north-west to the south-east; town 0 = nobody's land. */
  readonly runs: Uint16Array;
  readonly towns: ReadonlyMap<number, Town>;
}

const { side: SIDE } = ATLAS;
export const CELLS = SIDE * SIDE;
const LONGEST = 65535;

/** The tile a cell stands for. */
export const cellAt = ({ w, h }: Pick<World, 'w' | 'h'>, x: number, y: number): number => ((((y + 0.5) * h) / SIDE) | 0) * w + ((((x + 0.5) * w) / SIDE) | 0);

/** Draws the borders of this moment. */
export function draw(s: Sim): Plate {
  const { world } = s;
  const runs: number[] = [];
  let [held, length] = [-1, 0];
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const town = world.owner[cellAt(world, x, y)];
      if (town === held && length < LONGEST) {
        length++;
        continue;
      }
      if (length > 0) runs.push(held, length);
      [held, length] = [town, 1];
    }
  }
  runs.push(held, length);
  const towns = new Map(s.cities.list.map((c) => [c.id, { id: c.id, realm: c.realm, culture: c.culture, faith: c.faith, race: c.race, people: c.members.length, x: c.x, y: c.y }]));
  return { tick: s.tick, runs: Uint16Array.from(runs), towns };
}

/** The town of every cell of a plate. */
export function unroll({ runs }: Plate): Uint16Array {
  const cells = new Uint16Array(CELLS);
  for (let k = 0, at = 0; k < runs.length; k += 2) {
    cells.fill(runs[k], at, at + runs[k + 1]);
    at += runs[k + 1];
  }
  return cells;
}

/** Plates of the past, a few for every year: the further back, the fewer. */
export class Atlas {
  /** Oldest first. */
  plates: Plate[] = [];
  private looks = 0;

  init(s: Sim): void {
    this.looks = 0;
    this.plates = [draw(s)];
  }

  look(s: Sim): void {
    if (++this.looks % ATLAS.every !== 0) return;
    this.plates.push(draw(s));
    if (this.plates.length > ATLAS.most) this.plates = this.plates.filter((_, k) => k >= ATLAS.most / 2 || k % 2 === 0);
  }

  /** Number of the last plate that is not younger than a moment. */
  at(tick: number): number {
    let k = this.plates.length - 1;
    while (k > 0 && this.plates[k].tick > tick) k--;
    return k;
  }

  /** Cells a kingdom held on a plate. */
  landOf({ runs, towns }: Plate, realm: number): number {
    let cells = 0;
    for (let k = 0; k < runs.length; k += 2) if (towns.get(runs[k])?.realm === realm) cells += runs[k + 1];
    return cells;
  }
}
