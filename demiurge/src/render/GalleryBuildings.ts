import { BUILDING, BUILDINGS, LOOKS_OF_BUILDINGS, RACES } from '../engine/config';
import { t } from '../engine/strings';
import { PHASE, STAND, type Building } from '../world/Building';
import { FLAG_FRAMES } from './art/flags';
import type { Cell } from './GalleryCells';
import { sprites } from './Sprites';

/** Kingdom colors, one per race here. */
const COLORS = [1, 3, 2, 5];
const MARGIN = 6;
/** Pictures of the life of a building, and the state that shows them. */
const LIVES = [
  [PHASE.staked, { stand: STAND.site, progress: 0 }], [PHASE.low, { stand: STAND.site, progress: 0.4 }], [PHASE.high, { stand: STAND.site, progress: 0.8 }],
  [PHASE.worn, { health: 0.3 }], [PHASE.ruin, { stand: STAND.ruin }],
] as const;

function sample(type: number, race: number, look: number, variant: number, change: Partial<Building> = {}): Building {
  const { w, h } = BUILDINGS[type];
  return {
    id: 0, type, race, look, color: COLORS[race], variant, x: 0, y: 0, w, h, door: 0, city: 0,
    stand: STAND.whole, progress: 1, health: 1, inside: 0, busyAt: 0, until: 0, ...change,
  };
}

function cell(label: string, b: Building): Cell {
  const w = b.w * 8 + MARGIN * 2;
  const h = b.type === BUILDING.hall || b.type === BUILDING.temple ? 44 : 32;
  return {
    w, h, label,
    draw: (ctx, x, y, scale, time) => {
      const { atlas, masonry } = sprites();
      const { id, flag } = masonry.picture(b);
      ctx.save();
      ctx.translate(x, y);
      atlas.stamp(ctx, id, MARGIN, h - 5, scale);
      if (flag) atlas.stamp(ctx, masonry.flag(b.color, Math.floor(time * 5) % FLAG_FRAMES), MARGIN + flag[0] * 8 + 1, h - 5 - flag[1] * 8, scale);
      ctx.restore();
    },
  };
}

/** Every building of every race in all looks, and the stages of its life. */
export function buildingCells(): Cell[] {
  const cells: Cell[] = [];
  for (const [race, { key }] of RACES.entries()) {
    for (let type = 0; type < BUILDINGS.length; type++) {
      const name = t(`building.${BUILDINGS[type].key}`);
      for (let look = 0; look < LOOKS_OF_BUILDINGS; look++) {
        cells.push(cell(look === 0 ? `${t(`adjective.${key}`)} · ${name}` : '', sample(type, race, look, look)));
      }
    }
    for (const type of [BUILDING.house, BUILDING.hall]) {
      for (const [phase, change] of LIVES) {
        const label = t(phase === PHASE.worn ? 'gallery.worn' : phase === PHASE.ruin ? 'gallery.ruin' : 'gallery.site');
        cells.push(cell(label, sample(type, race, 1, 1, change)));
      }
    }
  }
  return cells;
}
