import { GALE, STAGE, TIMBER, TREES, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { setTree } from '../sim/Trees';
import type { World } from '../world/World';
import type { Push } from './Push';
import { gradeAt } from './Rolling';

const HOLD = Float32Array.from(TREES, (def) => TIMBER[def.key].hold);
const SAIL = Float32Array.from(TREES, (def) => TIMBER[def.key].sail);
const SHEDS = Uint8Array.from(TREES, (def) => (TIMBER[def.key].sheds ? 1 : 0));

const slope: Push = { x: 0, y: 0 };

const isGrown = (stage: number): boolean => stage === STAGE.mature || stage === STAGE.old;

/** Load a trunk stands in its ground: its kind, its age, its own roots, and how wet it is around them. */
export function holdOf(world: World, i: number): number {
  const stage = world.treeStage[i];
  const own = GALE.own[0] + GALE.own[1] * hash01(i % world.w, Math.floor(i / world.w), 7121);
  const health = isGrown(stage) ? (stage === STAGE.old ? GALE.old : 1) : GALE.dead;
  const wet = Math.max(0, world.soak[i] - GALE.wetFrom) / (255 - GALE.wetFrom);
  if (wet > 0) gradeAt(world, i, slope);
  // On a slope soft ground lets go sooner.
  const steep = wet > 0 ? Math.min(GALE.steep[1], Math.hypot(slope.x, slope.y) * GALE.steep[0]) : 0;
  return HOLD[world.treeSpecies[i]] * own * health * (1 - GALE.soaked * wet) * (1 - steep * wet);
}

/** Share of the wind that gets to a trunk past the trees that stand upwind of it: all of it at the edge of a wood. */
export function exposureOf(world: World, x: number, y: number, dirX: number, dirY: number): number {
  let shelter = 0;
  for (let k = 1; k <= GALE.screen; k++) {
    const i = world.at(x + 0.5 - dirX * k, y + 0.5 - dirY * k);
    if (i >= 0 && (isGrown(world.treeStage[i]) || world.building[i] !== 0)) shelter++;
  }
  return 1 - (GALE.screened * shelter) / GALE.screen;
}

/** Load on a trunk in a gust of this force. `cold` = the crowns of those that shed their leaves are bare. */
export function loadOf(world: World, i: number, gust: number, exposure: number, cold: boolean): number {
  const stage = world.treeStage[i];
  const species = world.treeSpecies[i];
  const size = stage === STAGE.mature ? GALE.slim + (1 - GALE.slim) * Math.min(1, world.treeAge[i] / GALE.full) : 1;
  const crown = isGrown(stage) ? (cold && SHEDS[species] === 1 ? GALE.bare : 1) : GALE.deadSail;
  return gust * gust * SAIL[species] * size * crown * exposure;
}

/** Whether a tile bears a trunk that a gale can bring down. */
export const stands = (world: World, i: number): boolean => {
  const stage = world.treeStage[i];
  return isGrown(stage) || stage === STAGE.snag || stage === STAGE.charred;
};

/** It comes down with the wind, and the way the ground falls: roots and all where the ground is soft, or it breaks and leaves a stump that stands. */
export function bringDown(s: Sim, i: number, wind: Push, force: number): void {
  const { world, effects, rng, things } = s;
  const { w } = world;
  const x = i % w;
  const y = Math.floor(i / w);
  const stage = world.treeStage[i];
  const species = world.treeSpecies[i];
  gradeAt(world, i, slope);
  const wayX = wind.x / Math.max(0.1, force) - slope.x * GALE.downhill;
  const wayY = wind.y / Math.max(0.1, force) - slope.y * GALE.downhill;
  const way = Math.max(0.1, Math.hypot(wayX, wayY));
  const side = wayX === 0 ? 1 : Math.sign(wayX);
  effects.fell(x, y, species, stage, side);
  effects.sound('treefall', x, y, 0.5 + stage * 0.1);
  effects.burst('leaves', x + 0.5, y + 0.4, 1, 1.4, wind.x * 3, wind.y * 3);
  const wet = Math.max(0, world.soak[i] - GALE.wetFrom) / (255 - GALE.wetFrom);
  const breaks = isGrown(stage) && rng.float() < GALE.breaks * (1 - wet);
  if (breaks) {
    setTree(world, i, species, STAGE.snag);
    return;
  }
  const loose = isGrown(stage) && rng.float() < GALE.loose && things.drop(s, 'log', x + 0.5 + side * 0.6, y + 0.5, 0.3, (wayX / way) * 1.5, (wayY / way) * 1.5) >= 0;
  if (loose || world.water[i] !== WATER.none) setTree(world, i, species, STAGE.none);
  else setTree(world, i, species, STAGE.log);
}
