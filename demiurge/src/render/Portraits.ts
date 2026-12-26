import { FIRST_RACE, JOB, JOBS, PORTRAIT, RACES, type RampId } from '../engine/config';
import { hash2 } from '../engine/Rng';
import { GOLDEN, type Likeness } from '../folk/Guise';
import { bakeAscii, type PixelImage } from './ascii';
import { CAPE_ART, CROWN_ART, HELMET_ART, WEAPON_ART } from './art/arms';
import { HOLD, TOOL_ART, type Grip, type ToolArt } from './art/gear';
import { bakePerson, jointsOf, paletteOf, personAnchor, personFrames } from './art/people';
import { FRAME } from './art/poses';
import { BAYER_4 } from './dither';
import { METALS } from './Gear';
import { toDataUrl, type IconUrls } from './IconSheet';
import { kingdomRamp, mixRamp, ramp } from './Palette';

const { size: SIZE, feet: FEET, ground: GROUND, sun: SUN } = PORTRAIT;
const MIDDLE = SIZE >> 1;

/** A step between two tones without a third color. */
const dithered = (x: number, y: number, share: number): boolean => (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 < share;

/** The colors of the kingdom behind the living, night behind the dead, and a golden sun behind a legend. */
function backdrop({ banner, gone, legend, looks }: Likeness): PixelImage {
  const pixels = new Uint32Array(SIZE * SIZE);
  const night = ramp('voidMist');
  const wall = gone ? night.pixels : mixRamp(banner > 0 ? kingdomRamp(banner - 1) : ramp('driftwood'), night, PORTRAIT.shade).pixels;
  const floor = ramp(gone ? 'ash' : 'grassland').pixels;
  const [sun, glow] = [ramp('gold').pixels, mixRamp(ramp('gold'), night, PORTRAIT.dusk).pixels];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const at = y * SIZE + x;
      if (y >= GROUND) {
        pixels[at] = floor[y === GROUND ? 2 : dithered(x, y, 0.4) ? 0 : 1];
        continue;
      }
      pixels[at] = wall[dithered(x, y, y / GROUND) ? 1 : 0];
      const r = Math.hypot(x - SUN[0], y - SUN[1]);
      if (legend && r < SUN[2]) pixels[at] = r > SUN[2] - 1.2 ? sun[2] : glow[dithered(x, y, r / SUN[2]) ? 2 : 1];
      else if (gone && hash2(x, y, 977 + looks) % PORTRAIT.stars === 0) pixels[at] = night.pixels[4];
    }
  }
  return { w: SIZE, h: SIZE, pixels };
}

/** Lays a picture over another one, with its own point (`ax`, `ay`) at `x`, `y`. */
function lay(under: PixelImage, over: PixelImage, ax: number, ay: number, x: number, y: number): void {
  for (let row = 0; row < over.h; row++) {
    for (let column = 0; column < over.w; column++) {
      const { [row * over.w + column]: color } = over.pixels;
      const [tx, ty] = [x - ax + column, y - ay + row];
      if (color !== 0 && tx >= 0 && ty >= 0 && tx < under.w && ty < under.h) under.pixels[ty * under.w + tx] = color;
    }
  }
}

/** What somebody would have in their hands on a picture: the sign of what they are. */
function toolOf({ race, job, bow }: Likeness): ToolArt | undefined {
  const { key } = RACES[race];
  if (bow && key !== 'elf') return TOOL_ART.hunter;
  return job === JOB.soldier ? WEAPON_ART[key] : TOOL_ART[JOBS[job]];
}

/** Somebody as they stand in the world: the same body, clothes and gear, in front of a small scene. */
export function paintPortrait(of: Likeness): PixelImage {
  const { race, age, female, looks, banner, metal, helmet, job, sick } = of;
  const { key } = RACES[race];
  const image = backdrop(of);
  const { hand, back, head } = jointsOf(key, age, female, FRAME.idle);
  const add = (primary: RampId, secondary: RampId, { rows, x, y }: Grip, [dx, dy]: readonly [number, number]): void =>
    lay(image, bakeAscii({ primary, secondary, rows }, 1), x + 1, y + 1, MIDDLE + dx, FEET + dy);
  const tool = age === 1 ? undefined : toolOf(of);
  const hold = (): void => {
    if (tool) add(tool.ramp ?? METALS[metal], tool.handle, tool.holds[HOLD.carry], tool.slung ? back : hand);
  };
  if (metal === GOLDEN) add('danger', 'danger', CAPE_ART[0], back);
  if (tool?.slung) hold();
  const body = bakePerson(personFrames(key, age, female)[FRAME.idle], paletteOf(FIRST_RACE + race, looks, age, banner, sick));
  lay(image, body, Math.floor(personAnchor(key)), body.h - 1, MIDDLE, FEET);
  if (helmet) add(METALS[metal], HELMET_ART[key].handle, HELMET_ART[key].rows, head);
  if (job === JOB.ruler) add(CROWN_ART[key].ramp, CROWN_ART[key].jewels, CROWN_ART[key].grip, head);
  if (!tool?.slung) hold();
  return image;
}

const kept = new Map<string, IconUrls>();

/** Painted when somebody first looks at it. */
export function portraitUrls(of: Likeness): IconUrls {
  const key = [of.race, of.age, of.female, of.looks, of.banner, of.job, of.bow, of.helmet, of.metal, of.sick, of.gone, of.legend].join();
  let urls = kept.get(key);
  if (!urls) {
    const [oldest = ''] = kept.keys();
    if (kept.size >= PORTRAIT.kept) kept.delete(oldest);
    const image = paintPortrait(of);
    urls = { url2x: toDataUrl(image, 2), url4x: toDataUrl(image, 4) };
    kept.set(key, urls);
  }
  return urls;
}
