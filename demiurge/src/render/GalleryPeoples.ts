import { FIRST_RACE, RACES } from '../engine/config';
import { t } from '../engine/strings';
import { AGES, WORK } from './art/people';
import { FRAME } from './art/poses';
import { MOTIONS, sprite, type Cell } from './GalleryCells';
import { LOOK, sprites } from './Sprites';

/** Colors of kingdoms shown side by side. */
const BANNERS = 8;
const SIZE = 18;

/** Every race: both sexes, all ages, skins and hair, what they do, and the colors they wear. */
export function peopleCells(): Cell[] {
  const { wardrobe } = sprites();
  const cells: Cell[] = [];
  for (const [k, race] of RACES.entries()) {
    const kind = FIRST_RACE + k;
    const name = t(`species.${race.key}`);
    const walk = (label: string, age: number, female: number, variant: number, color: number): void => {
      cells.push(sprite(label, SIZE, SIZE, (time) => wardrobe.person(kind, age, female, variant, color, FRAME.walk + (Math.floor(time * 6) % 4), 0, LOOK.plain)));
    };
    for (const [motion, from, count, rate] of MOTIONS) {
      cells.push(sprite(`${name} · ${t(`gallery.${motion}`)}`, SIZE, SIZE, (time) =>
        wardrobe.person(kind, 0, 0, 0, 0, from + (Math.floor(time * rate) % count), 0, LOOK.plain)));
    }
    cells.push(sprite(t('gallery.work'), SIZE, SIZE, (time) => wardrobe.person(kind, 0, 0, 0, 0, time % 0.6 < 0.33 ? WORK.raise : WORK.strike, 0, LOOK.plain)));
    cells.push(sprite(t('gallery.aim'), SIZE, SIZE, () => wardrobe.person(kind, 0, 0, 0, 0, WORK.aim, 0, LOOK.plain)));
    for (let female = 0; female < 2; female++) {
      for (let age = 0; age < AGES; age++) {
        walk(age === 0 ? t(female === 1 ? 'gallery.female' : 'gallery.male') : t(age === 1 ? 'gallery.young' : 'gallery.grey'), age, female, 0, 0);
      }
    }
    for (let v = 1; v < race.skins.length * race.hairs.length; v++) walk(v === 1 ? t('gallery.coat', { n: v + 1 }) : '', 0, v & 1, v, 0);
    for (let color = 1; color <= BANNERS; color++) walk(t('gallery.banner', { n: color }), 0, color & 1, color % 3, color);
    cells.push(sprite(t('gallery.hit'), SIZE, SIZE, (time) => wardrobe.person(kind, 0, 0, 0, 0, 0, 0, time % 1 < 0.15 ? LOOK.flash : LOOK.plain)));
    cells.push(sprite(t('gallery.hover'), SIZE, SIZE, () => wardrobe.person(kind, 0, 0, 0, 0, 0, 0, LOOK.halo)));
  }
  return cells;
}
