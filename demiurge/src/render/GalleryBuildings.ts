import { CUSTOMS, BUILDING, BUILDINGS, CHUNK, CROP, CROP_STAGES, isRampart, LOOKS_OF_BUILDINGS, NP_NEAR, RACES } from '../engine/config';
import { parseSeed } from '../engine/Seed';
import { t } from '../engine/strings';
import { defaultParams } from '../engine/WorldFlow';
import { PHASE, STAND, type Building } from '../world/Building';
import { World } from '../world/World';
import { FLAG_FRAMES } from './art/flags';
import { BLANKET } from './art/snowfall';
import { CODE_MASK, SUMMER } from './Codes';
import { paintCrops } from './Crops';
import { still, type Cell } from './GalleryCells';
import { sprites } from './Sprites';

/** Kingdom colors, one per race here. */
const COLORS = [1, 3, 2, 5];
const MARGIN = 6;
/** Tiles of a field in the pictures of crops. */
const FIELD = { w: 4, h: 3 };
/** Pictures of the life of a building, and the state that shows them. */
const LIVES = [
  [PHASE.staked, { stand: STAND.site, progress: 0 }], [PHASE.low, { stand: STAND.site, progress: 0.4 }], [PHASE.high, { stand: STAND.site, progress: 0.8 }],
  [PHASE.renewed, { next: 2 }], [PHASE.worn, { health: 0.3 }], [PHASE.ruin, { stand: STAND.ruin }],
] as const;

function sample(type: number, race: number, look: number, variant: number, change: Partial<Building> = {}): Building {
  const { w, h } = BUILDINGS[type];
  return {
    id: 0, type, race, look, make: 0, color: COLORS[race], variant, x: 0, y: 0, w, h, door: 0, city: 0,
    next: -1, stand: STAND.whole, progress: 1, wood: 0, stone: 0, health: 1, shut: false, inside: 0, owner: 0, quarter: 0, people: 0, land: [], busyAt: 0, until: 0, harm: '', ...change,
  };
}

function cell(label: string, b: Building, blanket: number = BLANKET.none): Cell {
  const w = b.w * 8 + MARGIN * 2;
  const h = b.type === BUILDING.hall || b.type === BUILDING.temple ? 44 : 32;
  return {
    w, h, label,
    draw: (ctx, x, y, scale, time) => {
      const { atlas, masonry } = sprites();
      const picture = masonry.picture(b);
      const { id, flag } = picture;
      ctx.save();
      ctx.translate(x, y);
      atlas.stamp(ctx, id, MARGIN, h - 5, scale);
      if (blanket !== BLANKET.none) atlas.stamp(ctx, masonry.snow(picture, blanket), MARGIN, h - 5, scale);
      if (flag) atlas.stamp(ctx, masonry.flag(b.color, Math.floor(time * 5) % FLAG_FRAMES), MARGIN + flag[0] * 8 + 1, h - 5 - flag[1] * 8, scale);
      ctx.restore();
    },
  };
}

/** A loop of wall with everything that belongs to one: `#` wall, `T` tower, `=` gate. */
const LOOP = ['T###T', '#...=', '#...=', '#...=', 'T==##'];
const PIECES: Readonly<Record<string, number>> = { '#': BUILDING.wall, T: BUILDING.tower, '=': BUILDING.gate };

function stretch(label: string, race: number, look: number, change: Partial<Building> = {}, blanket: number = BLANKET.none): Cell {
  const size = LOOP.length;
  const pieceAt = (x: number, y: number): number => PIECES[LOOP[y]?.[x]] ?? -1;
  const pieces: Building[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const type = pieceAt(x, y);
      if (type < 0) continue;
      let joints = 0;
      for (const [k, o] of [pieceAt(x, y - 1), pieceAt(x + 1, y), pieceAt(x, y + 1), pieceAt(x - 1, y)].entries()) {
        if (o >= 0 && (type !== BUILDING.gate || o === type)) joints |= 1 << k;
      }
      pieces.push({ ...sample(type, race, look, joints, change), x, y });
    }
  }
  const top = 34;
  return {
    w: size * 8 + MARGIN * 2, h: size * 8 + top, label,
    draw: (ctx, x, y, scale, time) => {
      const { atlas, masonry } = sprites();
      ctx.save();
      ctx.translate(x, y);
      for (const b of pieces) {
        const picture = masonry.picture(b);
        const { id, flag } = picture;
        const foot = top + (b.y + 1) * 8 - 4;
        atlas.stamp(ctx, id, MARGIN + b.x * 8, foot, scale);
        if (blanket !== BLANKET.none) atlas.stamp(ctx, masonry.snow(picture, blanket), MARGIN + b.x * 8, foot, scale);
        if (flag) atlas.stamp(ctx, masonry.flag(b.color, Math.floor(time * 5 + b.x) % FLAG_FRAMES), MARGIN + (b.x + flag[0]) * 8 + 1, foot - flag[1] * 8, scale);
      }
      ctx.restore();
    },
  };
}

/** A small field at every stage of growth, painted by the painter of the world. */
export function cropCells(): Cell[] {
  const seed = parseSeed('field');
  if (!seed) return [];
  const world = new World({ ...defaultParams(seed), size: CHUNK });
  const side = CHUNK * NP_NEAR;
  const cells: Cell[] = [];
  for (const crop of [CROP.tilled, ...CROP_STAGES]) {
    for (let y = 0; y < FIELD.h; y++) {
      for (let x = 0; x < FIELD.w; x++) {
        const i = y * CHUNK + x;
        world.field[i] = 1;
        world.crop[i] = crop;
      }
    }
    const codes = new Uint16Array(side * side);
    paintCrops(world, codes, side, NP_NEAR, 0, 0);
    const w = FIELD.w * NP_NEAR;
    const h = FIELD.h * NP_NEAR;
    const cut = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cut[y * w + x] = SUMMER[codes[y * side + x] & CODE_MASK];
    cells.push(still(crop === CROP.tilled ? t('gallery.field') : '', w, h, cut));
  }
  return cells;
}

/** Every building of every race in all looks, and the stages of its life. */
export function buildingCells(): Cell[] {
  const cells: Cell[] = [];
  for (const [race, { key }] of RACES.entries()) {
    for (let make = 1; make < CUSTOMS[0].choices.length; make++) cells.push(cell(make === 1 ? `${t(`adjective.${key}`)} · ${t('custom.house')}` : '', sample(BUILDING.house, race, 1, make, { make })));
    for (let type = 0; type < BUILDINGS.length; type++) {
      if (isRampart(type)) continue;
      const name = t(`building.${BUILDINGS[type].key}`);
      for (let look = 0; look < LOOKS_OF_BUILDINGS; look++) {
        cells.push(cell(look === 0 ? `${t(`adjective.${key}`)} · ${name}` : '', sample(type, race, look, look)));
      }
    }
    for (const blanket of [BLANKET.dust, BLANKET.thick]) {
      const label = t(blanket === BLANKET.dust ? 'gallery.look.dusted' : 'gallery.look.snowy');
      for (let type = 0; type < BUILDINGS.length; type++) {
        if (type === BUILDING.hearth || isRampart(type)) continue;
        cells.push(cell(type === BUILDING.house ? `${t(`adjective.${key}`)} · ${label}` : '', sample(type, race, type % LOOKS_OF_BUILDINGS, type), blanket));
      }
      cells.push(stretch('', race, 1, {}, blanket));
    }
    const wall = t(`building.${BUILDINGS[BUILDING.wall].key}`);
    for (let look = 0; look < LOOKS_OF_BUILDINGS; look++) cells.push(stretch(look === 0 ? `${t(`adjective.${key}`)} · ${wall}` : '', race, look));
    for (const [, change] of LIVES) cells.push(stretch('', race, 1, change));
    for (const health of [1, 0.3]) cells.push(stretch(t(health === 1 ? 'gallery.shut' : 'gallery.rammed'), race, 1, { shut: true, health }));
    for (const type of [BUILDING.house, BUILDING.hall]) {
      for (const [phase, change] of LIVES) {
        const label = t(phase === PHASE.renewed ? 'gallery.renewed' : phase === PHASE.worn ? 'gallery.worn' : phase === PHASE.ruin ? 'gallery.ruin' : 'gallery.site');
        cells.push(cell(label, sample(type, race, 1, 1, change)));
      }
    }
  }
  return cells;
}
