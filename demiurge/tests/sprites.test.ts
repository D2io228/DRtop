import { describe, expect, it } from 'vitest';
import { SPECIES, STAGE, TREE, TREES } from '../src/engine/config';
import { bakeAscii } from '../src/render/ascii';
import { carveRock, ROCK_VARIANTS } from '../src/render/art/rocks';
import { CURSORS } from '../src/render/art/cursors';
import { CREATURE_ART } from '../src/render/art/creatures';
import { bakeCreature, FRAMES, framesOf, haloed, mirrored, whitened } from '../src/render/art/poses';
import { TREE_POSES } from '../src/render/art/Easel';
import { RIPE, TREE_SLOTS, TREE_VARIANTS, TreeArt } from '../src/render/art/trees';
import { ICON_SIZE, ICONS } from '../src/render/icons';

const opaque = (pixels: Uint32Array): number => pixels.reduce((n, p) => n + (p >>> 24 === 255 ? 1 : 0), 0);
const shape = (pixels: Uint32Array): string => Array.from(pixels, (p) => (p === 0 ? '.' : '#')).join('');

describe('creature art', () => {
  it('has every frame for adults and young, with even rows', () => {
    for (const { key } of SPECIES) {
      for (const young of [false, true]) {
        const frames = framesOf(key, young ? CREATURE_ART[key].young : CREATURE_ART[key].adult, young);
        expect(frames).toHaveLength(FRAMES);
        for (const rows of frames) {
          for (let coat = 0; coat < 3; coat++) expect(opaque(bakeCreature(key, rows, coat).pixels)).toBeGreaterThan(4);
        }
      }
    }
  });

  it('tells species apart by silhouette alone', () => {
    const shapes = SPECIES.map(({ key }) => shape(bakeCreature(key, framesOf(key, CREATURE_ART[key].adult, false)[0], 0).pixels));
    expect(new Set(shapes).size).toBe(SPECIES.length);
  });

  it('keeps the picture when mirrored twice, flashed or outlined', () => {
    const image = bakeCreature('wolf', framesOf('wolf', CREATURE_ART.wolf.adult, false)[0], 0);
    expect(mirrored(mirrored(image)).pixels).toEqual(image.pixels);
    expect(opaque(whitened(image).pixels)).toBe(opaque(image.pixels));
    expect(opaque(haloed(image).pixels)).toBeGreaterThan(opaque(image.pixels));
  });
});

describe('tree art', () => {
  it('grows every species in every stage, variant and pose', () => {
    for (let species = 1; species < TREES.length; species++) {
      for (let slot = 1; slot < TREE_SLOTS; slot++) {
        if (slot === RIPE && species !== TREE.berry) continue;
        for (let v = 0; v < TREE_VARIANTS; v++) {
          const art = new TreeArt(species, slot, v, 1);
          for (let pose = 0; pose < TREE_POSES; pose++) expect(opaque(art.pose(pose).pixels)).toBeGreaterThan(8);
        }
      }
    }
  });

  it('is repeatable, varied, and grows with age', () => {
    const at = (stage: number, v: number): Uint32Array => new TreeArt(TREE.oak, stage, v, 1).pose(0).pixels;
    expect(at(STAGE.mature, 1)).toEqual(at(STAGE.mature, 1));
    expect(new Set([0, 1, 2, 3].map((v) => shape(at(STAGE.mature, v)))).size).toBe(4);
    expect(opaque(at(STAGE.old, 0))).toBeGreaterThan(opaque(at(STAGE.mature, 0)));
    expect(opaque(at(STAGE.mature, 0))).toBeGreaterThan(opaque(at(STAGE.sapling, 0)) * 2);
  });
});

describe('small art', () => {
  it('draws all icons on 16×16 and all cursors with a hot spot inside', () => {
    for (const [id, frame] of Object.entries(ICONS)) {
      const { w, h, pixels } = bakeAscii(frame, 0);
      expect([id, w, h]).toEqual([id, ICON_SIZE, ICON_SIZE]);
      expect(opaque(pixels)).toBeGreaterThan(20);
    }
    for (const art of Object.values(CURSORS)) {
      expect(art.hot[0]).toBeLessThan(art.rows[0].length);
      expect(art.hot[1]).toBeLessThan(art.rows.length);
    }
  });

  it('carves rocks between 4×3 and 7×5 pixels', () => {
    for (let v = 0; v < ROCK_VARIANTS; v++) {
      const { w, h } = carveRock(v, 'peaks');
      expect(w - 2).toBeGreaterThanOrEqual(4);
      expect(w - 2).toBeLessThanOrEqual(7);
      expect(h - 2).toBeGreaterThanOrEqual(3);
      expect(h - 2).toBeLessThanOrEqual(5);
    }
  });
});
