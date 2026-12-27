import { INK } from '../engine/config';

export type Sign = readonly string[];

/** A crown for the seat of a kingdom. */
export const CROWN: Sign = ['#..#..#', '##.#.##', '#######', '#######'];
/** Crossed swords where people fight. */
export const SWORDS: Sign = ['#.....#', '##...##', '.##.##.', '..###..', '#.###.#', '.##.##.', '##...##'];
/** The banner of an enemy over a city that they hold. */
export const PENNANT: Sign = ['#......', '####...', '#######', '####...', '#......', '#......'];
/** Raised fists over a city that has had enough of its crown. */
export const FIST: Sign = ['.#.#.#.', '######.', '#######', '#######', '.#####.', '..###..', '..###..'];

/** Somebody on the road with a pack, and a sail: caravans and trade ships on the map of trade. */
export const WALKER: Sign = ['.###...', '#####..', '#####.#', '#######', '######.', '#...#..', '#...#..'];
export const SAIL: Sign = ['...#...', '..##...', '.###.#.', '####.##', '...#...', '#######', '.#####.'];

/** Two bones over a city with the plague. */
export const BONES: Sign = ['##...##', '###.###', '..###..', '...#...', '..###..', '###.###', '##...##'];
/** A lock on a city that lets no stranger in. */
export const LOCK: Sign = ['..###..', '.##.##.', '.#...#.', '#######', '###.###', '###.###', '#######'];

/** Draws a sign with a dark edge of one dot. `left` and `top` belong to the sign without its edge. */
export function drawSign(ctx: CanvasRenderingContext2D, sign: Sign, left: number, top: number, dot: number, color: string): void {
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? INK : color;
    for (let y = 0; y < sign.length; y++) {
      for (let x = 0; x < sign[y].length; x++) {
        if (sign[y][x] !== '#') continue;
        if (pass === 0) ctx.fillRect(left + (x - 1) * dot, top + (y - 1) * dot, dot * 3, dot * 3);
        else ctx.fillRect(left + x * dot, top + y * dot, dot, dot);
      }
    }
  }
}
