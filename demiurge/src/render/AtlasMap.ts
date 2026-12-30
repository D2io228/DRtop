import { ATLAS, type SplitKey } from '../engine/config';
import { GROUND, type AtlasPicture } from '../inspect/atlas';
import { bannerOf } from './MindMap';
import { hexToPixel, kingdomRamp, mixHex, ramp, type Pixel, type Ramp } from './Palette';

const { side: SIDE } = ATLAS;
const PAPER = { sea: ramp('voidMist').hex[1], land: ramp('slate').hex[1], high: ramp('slate').hex[2] } as const;
const DOT = hexToPixel(ramp('foam').hex[4]);
const INK = hexToPixel(ramp('voidMist').hex[0]);

/** The colors of a group, the same as on the maps and in the charts. */
export function groupRamp(split: SplitKey, id: number, color: number): Ramp | null {
  if (color === 0) return null;
  return kingdomRamp(split === 'cultures' ? id + 2 : split === 'faiths' ? bannerOf(id) : color - 1);
}

interface Inks {
  readonly land: Pixel;
  readonly high: Pixel;
  readonly sea: Pixel;
  readonly border: Pixel;
}

const over = (paper: string, color: string, part: number): Pixel => hexToPixel(mixHex(paper, color, part));

function inksOf(colors: Ramp | null): Inks {
  if (!colors) return { land: hexToPixel(PAPER.land), high: hexToPixel(PAPER.high), sea: hexToPixel(PAPER.sea), border: hexToPixel(PAPER.high) };
  return { land: over(PAPER.land, colors.hex[2], ATLAS.veil), high: over(PAPER.high, colors.hex[1], ATLAS.veil), sea: over(PAPER.sea, colors.hex[2], ATLAS.deep), border: over(PAPER.land, colors.hex[0], ATLAS.veil) };
}

/** The land as it was shared at one moment, one pixel per cell. */
export function paintPlate({ split, groups, ground, dots, colors }: AtlasPicture): Uint32Array {
  const wild = inksOf(null);
  const inks = new Map<number, Inks>([[0, wild]]);
  for (const [id, color] of colors) inks.set(id + 1, inksOf(groupRamp(split, id, color)));
  const picture = new Uint32Array(groups.length);
  for (let y = 0, k = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++, k++) {
      const group = groups[k];
      const ink = inks.get(group) ?? wild;
      const edge = group !== 0 && ((x + 1 < SIDE && groups[k + 1] !== group) || (y + 1 < SIDE && groups[k + SIDE] !== group));
      picture[k] = ground[k] === GROUND.sea ? ink.sea : edge ? ink.border : ground[k] === GROUND.high ? ink.high : ink.land;
    }
  }
  for (const { x, y, big } of dots) {
    const wide = big ? 2 : 1;
    for (let dy = -1; dy <= wide; dy++) {
      for (let dx = -1; dx <= wide; dx++) {
        const [px, py] = [x + dx, y + dy];
        if (px < 0 || py < 0 || px >= SIDE || py >= SIDE) continue;
        picture[py * SIDE + px] = dx < 0 || dy < 0 || dx === wide || dy === wide ? INK : DOT;
      }
    }
  }
  return picture;
}
