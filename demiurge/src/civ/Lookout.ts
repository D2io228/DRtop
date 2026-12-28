import { COURAGE, DEAD_WALK, isPerson, KIND_COUNT, MIND, UNDEAD } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, NONE, STATE } from '../sim/Creatures';
import { dares } from '../dragon/Slayers';
import { dread, feelHeat, type Heat } from '../sim/Heat';
import { DEFS } from '../sim/Kinds';
import { HUNTS } from '../sim/Senses';
import { DEAD } from '../sim/SpatialHash';
import type { City } from './City';
import { hostile, minds, restless } from './Foes';
import { within } from './Ring';

const VISION = Float32Array.from(DEFS, (d) => d.vision);
/** Others within this distance stand by each other. */
const RALLY = 5;
/** Square of the speed at which a hunter gives itself away. */
const SPRINT = 4;

/** The wall around somebody whose city has shut its gates: enemies on the other side of it frighten nobody. */
function shelter(s: Sim, i: number): City['ring'] {
  if (s.sieges.list.length === 0) return null;
  const { pool } = s.animals;
  const c = s.cities.get(pool.city[i]);
  return c?.ring && s.sieges.shut(c.id) && within(c.ring, pool.x[i], pool.y[i]) ? c.ring : null;
}

/** What one person notices. One object is refilled for every thought. */
export class Lookout implements Heat {
  /** Slot of the nearest danger, or -1, and its distance in tiles. */
  threat = NONE;
  threatAt = Infinity;
  /** Armed or willing people within reach of a shout. */
  friends = 0;
  /** Enemies among people within the same distance; the dead count for less, they do not think. */
  foes = 0;
  /** The nearest person of the same race, for those who live without a settlement. */
  companion = NONE;
  companionAt = Infinity;
  fireAt = Infinity;
  fireX = 0;
  fireY = 0;
  dragon = 0;

  look(s: Sim, i: number, lonely: boolean): void {
    const { pool, hash } = s.animals;
    const { x, y, species, state, action, vx, vy } = pool;
    const own = species[i];
    const px = x[i];
    const py = y[i];
    const vision = VISION[own];
    this.threat = this.companion = NONE;
    this.threatAt = this.companionAt = this.fireAt = Infinity;
    this.friends = this.foes = this.dragon = 0;
    const wary = restless(s);
    const wall = wary && pool.army[i] === 0 ? shelter(s, i) : null;
    const cx0 = hash.low(px, vision);
    const cx1 = hash.highX(px, vision);
    const cy1 = hash.highY(py, vision);
    for (let cy = hash.low(py, vision); cy <= cy1; cy++) {
      const row = cy * hash.cols;
      const end = hash.start[row + cx1 + 1];
      for (let k = hash.start[row + cx0]; k < end; k++) {
        const kind = hash.kind[k];
        if (kind >= DEAD) continue;
        const kin = kind === own;
        const beast = !isPerson(kind);
        if (beast ? HUNTS[kind * KIND_COUNT + own] === 0 : !kin && !wary) continue;
        const dx = hash.x[k] - px;
        const dy = hash.y[k] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 > vision * vision) continue;
        const j = hash.items[k];
        if (j === i) continue;
        if (!beast && wary && hostile(s, i, j)) {
          if (!minds(s, i, j) || state[j] === STATE.sleep || (wall && !within(wall, hash.x[k], hash.y[k]))) continue;
          if (d2 < RALLY * RALLY) this.foes++;
          if (d2 < this.threatAt) {
            this.threat = j;
            this.threatAt = d2;
          }
          continue;
        }
        if (!beast && !kin) continue;
        if (kin) {
          if (d2 < RALLY * RALLY) this.friends++;
          if (lonely && d2 < this.companionAt) {
            this.companion = j;
            this.companionAt = d2;
          }
          continue;
        }
        const dead = kind === UNDEAD;
        if (dead && d2 < RALLY * RALLY) this.foes += DEAD_WALK.dread;
        // An animal that is after somebody else is only watched.
        const prey = action[j] === ACTION.hunt ? pool.resolve(pool.target[j]) : -1;
        const running = vx[j] * vx[j] + vy[j] * vy[j] > SPRINT;
        const limit = dead ? vision : prey < 0 || !isPerson(species[prey]) ? COURAGE.ease : prey === i || running ? vision : vision * MIND.tolerance;
        if (d2 < limit * limit && d2 < this.threatAt && state[j] !== STATE.sleep && state[j] !== STATE.hibernate) {
          this.threat = j;
          this.threatAt = d2;
        }
      }
    }
    this.threatAt = Math.sqrt(this.threatAt);
    this.companionAt = Math.sqrt(this.companionAt);
    if (s.fire.tiles.length > 0) feelHeat(s, px, py, this);
    if (s.dragons.list.length > 0 && !dares(s, i)) s.dragons.scare(px, py, this);
    dread(s, px, py, this);
    s.waterWatch.warn(s, i, this);
  }
}

