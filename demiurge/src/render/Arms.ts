import { hash2 } from '../engine/Rng';
import { toDataUrl, type IconUrls } from './IconSheet';
import { kingdomRamp, ramp, type Pixel } from './Palette';

/** Width and height of a coat of arms in art pixels: the same as an icon. */
export const ARMS_SIZE = 16;

/** The shield: '#' = field. */
const SHIELD = [
  '.##############.', '################', '################', '################', '################', '################', '################', '################',
  '################', '################', '.##############.', '.##############.', '..############..', '...##########...', '.....######.....', '.......##.......',
];

/** What is painted on it, 8 × 8. */
const CHARGES = {
  sword: ['...##...', '...##...', '...##...', '...##...', '.######.', '...##...', '...##...', '...##...'],
  tower: ['#.#..#.#', '########', '.######.', '.######.', '.##..##.', '.##..##.', '.######.', '########'],
  star: ['...##...', '...##...', '########', '.######.', '..####..', '.######.', '.##..##.', '##....##'],
  key: ['..###...', '.#...#..', '.#...#..', '..###...', '...#....', '...###..', '...#....', '...###..'],
  leaf: ['.....###', '...####.', '..#####.', '.######.', '.#####..', '.####...', '.##.....', '#.......'],
  moon: ['..####..', '.###....', '###.....', '###.....', '###.....', '.###...#', '..#####.', '...###..'],
  tree: ['...##...', '..####..', '.######.', '..####..', '.######.', '########', '...##...', '...##...'],
  hammer: ['.#####..', '#######.', '#######.', '.#####..', '...#....', '...#....', '...#....', '...#....'],
  flame: ['...#....', '...##...', '..###.#.', '.####.#.', '.######.', '.######.', '.##..##.', '..####..'],
  wolf: ['#......#', '##....##', '########', '#.####.#', '########', '.######.', '..####..', '...##...'],
  skull: ['.######.', '########', '#..##..#', '#..##..#', '########', '.##..##.', '.######.', '..#..#..'],
  fang: ['##....##', '##....##', '###..###', '.##..##.', '.##..##.', '.#....#.', '.#....#.', '........'],
} as const;

const OF_RACE: ReadonlyArray<ReadonlyArray<keyof typeof CHARGES>> = [
  ['sword', 'tower', 'star', 'key', 'wolf'], ['leaf', 'moon', 'tree', 'star'], ['hammer', 'tower', 'flame', 'key'], ['skull', 'fang', 'flame', 'wolf', 'sword'],
];

/** How the field is divided: 0 = the first color, 1 = the second. */
const FIELDS: ReadonlyArray<(x: number, y: number) => number> = [
  () => 0,
  (x) => (x < 8 ? 0 : 1),
  (_, y) => (y < 7 ? 0 : 1),
  (x, y) => (x + y < 15 ? 0 : 1),
  (x, y) => ((x < 8) === (y < 7) ? 0 : 1),
  (x) => (x >= 4 && x < 12 ? 0 : 1),
  (_, y) => (y < 3 || y > 10 ? 1 : 0),
  (x, y) => (Math.abs(x - 7.5) + 3 > y && y > Math.abs(x - 7.5) - 3 ? 0 : 1),
];

/** Colors and signs of a house, drawn from its number. Light comes from the upper left, as everywhere. */
export function drawArms(seed: number, race: number): Uint32Array {
  const pixels = new Uint32Array(ARMS_SIZE * ARMS_SIZE);
  const n = hash2(seed, 1, 6151);
  const colors = [kingdomRamp(n % 24), kingdomRamp((n % 24) + 5 + ((n >>> 8) % 13))];
  const field = FIELDS[(n >>> 12) % FIELDS.length];
  const signs = OF_RACE[race];
  const charge = CHARGES[signs[(n >>> 16) % signs.length]];
  const metal = ramp((n >>> 20) % 3 === 0 ? 'snow' : 'gold');
  const inside = (x: number, y: number): boolean => SHIELD[y]?.[x] === '#';
  for (let y = 0; y < ARMS_SIZE; y++) {
    for (let x = 0; x < ARMS_SIZE; x++) {
      if (!inside(x, y)) continue;
      const { pixels: tones } = colors[field(x, y)];
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const lit = !inside(x - 1, y - 1) || !inside(x - 2, y) || !inside(x, y - 2);
      let color: Pixel = edge ? tones[0] : lit ? tones[3] : x + y > 19 ? tones[1] : tones[2];
      const [cx, cy] = [x - 4, y - 3];
      if (!edge && charge[cy]?.[cx] === '#') color = metal.pixels[cy < 3 ? 4 : cy > 5 ? 2 : 3];
      else if (!edge && charge[cy - 1]?.[cx] === '#') color = tones[0];
      pixels[y * ARMS_SIZE + x] = color;
    }
  }
  return pixels;
}

const cache = new Map<number, IconUrls>();

/** Painted when they are first shown. */
export function armsUrls(seed: number, race: number): IconUrls {
  const key = seed * 8 + race;
  let urls = cache.get(key);
  if (!urls) {
    const image = { w: ARMS_SIZE, h: ARMS_SIZE, pixels: drawArms(seed, race) };
    urls = { url2x: toDataUrl(image, 2), url4x: toDataUrl(image, 4) };
    cache.set(key, urls);
  }
  return urls;
}
