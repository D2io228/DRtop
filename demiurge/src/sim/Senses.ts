import { BIOMES, HUNT, MIND, SPECIE, SPECIES, SPECIES_COUNT, type SpeciesDef } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, FLAG, NONE, STATE } from './Creatures';
import { DEAD } from './SpatialHash';

const DEFS: readonly SpeciesDef[] = SPECIES;
/** HUNTS[a * n + b] = 1 when species a eats species b alive. */
export const HUNTS = new Uint8Array(SPECIES_COUNT * SPECIES_COUNT);
for (let a = 0; a < SPECIES_COUNT; a++) {
  for (const prey of DEFS[a].diet.prey ?? []) HUNTS[a * SPECIES_COUNT + SPECIE[prey as keyof typeof SPECIE]] = 1;
}
/** Species that do not matter to each other are skipped before anything is computed. */
const MATTERS = new Uint8Array(SPECIES_COUNT * SPECIES_COUNT);
for (let a = 0; a < SPECIES_COUNT; a++) {
  for (let b = 0; b < SPECIES_COUNT; b++) {
    if (a === b || HUNTS[a * SPECIES_COUNT + b] || HUNTS[b * SPECIES_COUNT + a]) MATTERS[a * SPECIES_COUNT + b] = 1;
  }
}
/** Hunters look at everything, for carrion. */
const EVERYBODY = new Uint8Array(SPECIES_COUNT).fill(1);
export const IS_PREDATOR = Uint8Array.from(DEFS, (d) => (d.diet.prey ? 1 : 0));
const VISION = Float32Array.from(DEFS, (d) => d.vision);
const MEAT = Float32Array.from(DEFS, (d) => d.meat);
const WOODED = Uint8Array.from(BIOMES, (b) => (b.material === 'forest' ? 1 : 0));
const RABBIT = SPECIE.rabbit;
/** Square of the speed at which a hunter gives itself away. */
const SPRINT = 4;
/** Up to this many burning tiles are faster to walk through than the ground around. */
const FEW_FIRES = 60;

/**
 * What one animal notices. A single object is refilled for every thought, so its values are
 * only valid until the next call of `look`.
 */
export class Senses {
  /** Slots, or -1. */
  threat = NONE;
  prey = NONE;
  carcass = NONE;
  partner = NONE;
  /** Someone who could be a partner, though not at this moment. */
  match = NONE;
  /** A herd mate that is running away. */
  alarm = NONE;
  /** Somebody of the same species in another group, or alone. */
  company = NONE;
  /** Distances in tiles. */
  threatAt = Infinity;
  preyAt = Infinity;
  carcassAt = Infinity;
  partnerAt = Infinity;
  /** Nearest burning tile. */
  fireAt = Infinity;
  fireX = 0;
  fireY = 0;
  /** Own kind within sight. */
  kin = 0;

  look(s: Sim, i: number): void {
    const { pool, hash } = s.animals;
    const { x, y, species, state, action, group, age, vx, vy } = pool;
    const own = species[i];
    const px = x[i];
    const py = y[i];
    const vision = VISION[own];
    const hunter = IS_PREDATOR[own] === 1;
    const mine = group[i];
    this.threat = this.prey = this.carcass = this.partner = this.match = this.alarm = this.company = NONE;
    this.threatAt = this.preyAt = this.carcassAt = this.partnerAt = this.fireAt = Infinity;
    this.kin = 0;
    const ready = s.animals.brain.isReady(s, i);
    const loner = mine === 0 || s.animals.groups.size[mine] < 2;
    let bestPrey = Infinity;
    let bestCarcass = Infinity;
    // Hunters smell carrion and prey from farther away than anybody can see.
    const reach = hunter ? vision * HUNT.nose : vision;
    const matters = hunter ? EVERYBODY : MATTERS;
    const row0 = hunter ? 0 : own * SPECIES_COUNT;
    const cx0 = hash.low(px, reach);
    const cx1 = hash.highX(px, reach);
    const cy1 = hash.highY(py, reach);
    for (let cy = hash.low(py, reach); cy <= cy1; cy++) {
      const row = cy * hash.cols;
      const end = hash.start[row + cx1 + 1];
      for (let k = hash.start[row + cx0]; k < end; k++) {
        const kind = hash.kind[k];
        if (matters[row0 + (kind & 0x7f)] === 0 || (kind >= DEAD && !hunter)) continue;
        const dx = hash.x[k] - px;
        const dy = hash.y[k] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        const j = hash.items[k];
        const other = species[j];
        if (j === i) continue;
        if (kind >= DEAD) {
          if (other !== own && pool.food[j] > 0.02) {
            const worth = Math.sqrt(d2) - Math.min(1.2, pool.food[j]) * HUNT.carrion;
            if (worth < bestCarcass) {
              bestCarcass = worth;
              this.carcass = j;
              this.carcassAt = d2;
            }
          }
          continue;
        }
        if (other !== own && HUNTS[own * SPECIES_COUNT + other] === 0 && d2 > vision * vision) continue;
        if (other === own) {
          this.kin++;
          if (mine !== 0 && group[j] === mine) {
            // Only those who saw the danger themselves raise the alarm, or a stampede would never end.
            if (action[j] === ACTION.flee && pool.target[j] !== NONE && d2 < MIND.alarm * MIND.alarm) this.alarm = j;
          } else this.company = j;
          if (((pool.flags[i] ^ pool.flags[j]) & FLAG.female) === 0) continue;
          if (ready && d2 < this.partnerAt && s.animals.brain.isReady(s, j)) {
            this.partner = j;
            this.partnerAt = d2;
          } else if (loner && this.match === NONE && s.animals.brain.isSingle(s, j)) this.match = j;
          continue;
        }
        if (HUNTS[other * SPECIES_COUNT + own] === 1) {
          // A predator that is busy with something else is only watched.
          const running = vx[j] * vx[j] + vy[j] * vy[j] > SPRINT;
          const limit = vision * (action[j] !== ACTION.hunt ? MIND.tolerance : running ? 1 : MIND.stealth);
          if (d2 < limit * limit && d2 < this.threatAt && state[j] !== STATE.sleep && state[j] !== STATE.hibernate) {
            this.threat = j;
            this.threatAt = d2;
          }
        } else if (hunter && HUNTS[own * SPECIES_COUNT + other] === 1) {
          if (other === RABBIT && WOODED[s.world.biome[s.world.at(x[j], y[j])]] === 1 && d2 > (vision * MIND.refuge) ** 2) continue;
          // Near, meaty, young and weak animals are the best choice.
          const frail = age[j] < DEFS[other].maturity || age[j] > pool.life[j] * HUNT.oldFrom ? 2 : 0;
          const worth = Math.sqrt(d2) - MEAT[other] * HUNT.appetite - frail + pool.health[j] * 1.5 + s.ecology.rarity(other) * HUNT.habit;
          if (worth < bestPrey) {
            bestPrey = worth;
            this.prey = j;
            this.preyAt = d2;
          }
        }
      }
    }
    this.threatAt = Math.sqrt(this.threatAt);
    this.preyAt = Math.sqrt(this.preyAt);
    this.carcassAt = Math.sqrt(this.carcassAt);
    this.partnerAt = Math.sqrt(this.partnerAt);
    if (s.fire.tiles.length > 0) this.feelHeat(s, px, py);
  }

  /** Is one of a handful of burning tiles close enough? */
  private anyFire(s: Sim, px: number, py: number): boolean {
    const { tiles } = s.fire;
    const { w } = s.world;
    for (let k = 0; k < tiles.length; k++) {
      if (Math.abs((tiles[k] % w) - px) < 6 && Math.abs(((tiles[k] / w) | 0) - py) < 6) return true;
    }
    return false;
  }

  private feelHeat(s: Sim, px: number, py: number): void {
    const { world, fire } = s;
    if (fire.tiles.length < FEW_FIRES && !this.anyFire(s, px, py)) return;
    const x1 = Math.min(world.w - 1, Math.floor(px) + 4);
    const y1 = Math.min(world.h - 1, Math.floor(py) + 4);
    for (let y = Math.max(0, Math.floor(py) - 4); y <= y1; y++) {
      for (let x = Math.max(0, Math.floor(px) - 4); x <= x1; x++) {
        if (world.fire[y * world.w + x] === 0) continue;
        const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
        if (d >= this.fireAt) continue;
        this.fireAt = d;
        this.fireX = x + 0.5;
        this.fireY = y + 0.5;
      }
    }
  }
}
