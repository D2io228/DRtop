import { STAGE, TREE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';

const isAlive = (stage: number): boolean => stage >= STAGE.sapling && stage <= STAGE.old;

/** The one way to change a tree: keeps the count and the pictures in step. */
export function setTree(world: World, i: number, species: number, stage: number, age = 0): void {
  const before = isAlive(world.treeStage[i]) ? 1 : 0;
  world.treeStage[i] = stage;
  world.treeSpecies[i] = stage === STAGE.none ? TREE.none : species;
  world.treeAge[i] = age;
  world.berries[i] = 0;
  world.treeCount += (isAlive(stage) ? 1 : 0) - before;
  world.touchTree(i);
}

export function clearTree(world: World, i: number): void {
  if (world.treeStage[i] !== STAGE.none) setTree(world, i, TREE.none, STAGE.none);
}

/** A trunk falls to one side and is gone. */
export function uproot({ world, effects }: Sim, i: number, x: number, y: number, side: number): void {
  effects.fell(x, y, world.treeSpecies[i], world.treeStage[i], side);
  effects.sound('treefall', x, y, 0.5 + world.treeStage[i] * 0.1);
  clearTree(world, i);
}

export const isTreeAlive = (world: World, i: number): boolean => isAlive(world.treeStage[i]);

/** Trunks tall enough to be struck, climbed over or uprooted. */
export const isTall = (world: World, i: number): boolean => {
  const stage = world.treeStage[i];
  return stage === STAGE.mature || stage === STAGE.old || stage === STAGE.snag;
};

/** Living trees around a tile, itself not counted. */
export function treesAround(world: World, x: number, y: number): number {
  const { w, h, treeStage } = world;
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      if ((dx === 0 && dy === 0) || nx < 0 || nx >= w) continue;
      if (isAlive(treeStage[ny * w + nx])) n++;
    }
  }
  return n;
}
