import { STAGE, STAGE_KEYS, TREE, TREES } from '../engine/config';
import { t, type StrKey } from '../engine/strings';
import { POSE } from './art/Easel';
import { CROWN, crownFor, RIPE, TREE_SLOTS, TREE_VARIANTS } from './art/trees';
import { type Cell, sprite } from './GalleryCells';
import { sprites } from './Sprites';

const LOOK_KEYS = Object.keys(CROWN) as Array<keyof typeof CROWN>;
/** In the order of the year, from the first leaf to deep snow. */
const YEAR = [CROWN.spring, CROWN.summer, CROWN.turning, CROWN.autumn, CROWN.bare, CROWN.dusted, CROWN.snowy];
/** Seconds each look is shown where one plant goes through the year. */
const STAY = 1.4;
const W = 24;
const H = 26;

const lookAt = (time: number): number => YEAR[Math.floor(time / STAY) % YEAR.length];
const sway = (time: number, v: number): number => (Math.sin(time * 1.6 + v) > 0.35 ? POSE.east : POSE.rest);

/** All plants: a grown one of each kind in every look side by side, then all stages of its life going through the year. */
export function treeCells(): Cell[] {
  const { grove } = sprites();
  const cells: Cell[] = [];
  for (let species = 1; species < TREES.length; species++) {
    const name = t(`tree.${TREES[species].key}`);
    const grown = species === TREE.berry ? RIPE : STAGE.mature;
    for (const look of YEAR) {
      if (crownFor(species, grown, look) !== look) continue;
      for (let v = 0; v < 2; v++) {
        const label = v === 0 ? `${name} · ${t(`gallery.look.${LOOK_KEYS[look]}` as StrKey)}` : '';
        cells.push(sprite(label, W, H, (time) => grove.tree(species, grown, v, sway(time, v), look)));
      }
    }
    for (let slot = 1; slot < TREE_SLOTS; slot++) {
      if (slot === RIPE && species !== TREE.berry) continue;
      const stage = slot === RIPE ? t('gallery.ripe') : t(`treeStage.${STAGE_KEYS[slot]}`);
      for (let v = 0; v < TREE_VARIANTS; v++) {
        cells.push(sprite(v === 0 ? `${name} · ${stage}` : '', W, H, (time) => grove.tree(species, slot, v, sway(time, v), lookAt(time))));
      }
    }
    cells.push(sprite(t('gallery.fall'), 38, H, (time) => {
      const step = Math.floor((time * 2) % 4);
      const look = YEAR[Math.floor(time / 2) % YEAR.length];
      if (step === 3) return grove.tree(species, STAGE.log, 0, POSE.rest, look);
      return grove.tree(species, STAGE.mature, 0, step === 0 ? POSE.rest : POSE.fallEast + step - 1, look);
    }));
  }
  return cells;
}
