import { BUILDING, BUILDINGS, FIRE, isRampart, ROAD, STAGE, STRUCTURE, TICKS_PER_SECOND, TICKS_PER_YEAR, WATER, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { passable, unsafe } from '../sim/Ground';
import { clearTree } from '../sim/Trees';
import { phaseOf, STAND, type Building } from '../world/Building';
import type { World } from '../world/World';
import { inWork } from './Bill';
import { wipeTraces } from './Traffic';

export interface Plot {
  type: number;
  race: number;
  look: number;
  color: number;
  /** North-west tile. */
  x: number;
  y: number;
  city: number;
}

/** How a building can end. */
export type Ruin = 'fire' | 'blast' | 'land' | 'erased' | 'time' | 'flood' | 'quake' | 'lava' | 'storm';

const DECAY = (STRUCTURE.decay * STRUCTURE.every) / TICKS_PER_YEAR;
const FIRE_DAMAGE = (STRUCTURE.fire * FIRE.every) / TICKS_PER_SECOND;
/** Rings searched for free ground around a house. */
const BESIDE = 8;

/** Everything people have built, from the first stake to the last ember. */
export class Buildings implements System {
  readonly id = 'buildings';
  readonly every = STRUCTURE.every;
  /** Standing or being built, without gaps, oldest first. */
  readonly list: Building[] = [];
  /** Somebody else wants to know when one is gone: its settlement. */
  onLost: (s: Sim, b: Building) => void = () => {};
  private readonly free: number[] = [];
  private readonly ruins: Building[] = [];

  init(): void {
    this.list.length = this.free.length = this.ruins.length = 0;
  }

  tick(s: Sim): void {
    const { ruins } = this;
    for (let k = ruins.length - 1; k >= 0; k--) {
      if (s.tick < ruins[k].until) continue;
      const b = ruins[k];
      ruins.splice(k, 1);
      this.vacate(s.world, b);
    }
    // Nobody looks after these any more.
    for (let k = this.list.length - 1; k >= 0; k--) {
      const b = this.list[k];
      if (b.city === 0) this.damage(s, b, DECAY * BUILDINGS[b.type].health, 'time');
    }
  }

  /** The building on a tile, or null. */
  at(world: World, tile: number): Building | null {
    return tile < 0 ? null : world.buildings[world.building[tile]];
  }

  /** Is there level, dry and free ground? Trees do not count: they can be felled. */
  fits(world: World, type: number, x: number, y: number): boolean {
    const { w, h } = BUILDINGS[type];
    if (x < 1 || y < 1 || x + w >= world.w || y + h + 1 >= world.h) return false;
    if (type === BUILDING.dock) return this.fitsPier(world, x, y);
    const land = world.landmass[y * world.w + x];
    if (land <= 0) return false;
    let low = Infinity;
    let high = -Infinity;
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        const i = ty * world.w + tx;
        if (world.building[i] !== 0 || world.field[i] !== 0 || world.road[i] >= ROAD.road || world.water[i] !== WATER.none || world.landmass[i] !== land || unsafe(world, i)) return false;
        low = Math.min(low, world.height[i]);
        high = Math.max(high, world.height[i]);
      }
    }
    if (high - low > STRUCTURE.slope) return false;
    return passable(world, (y + h) * world.w + x + (w >> 1), false);
  }

  /** A pier stands on piles in the water; only its foot is on the shore. */
  private fitsPier(world: World, x: number, y: number): boolean {
    const { w, h } = BUILDINGS[BUILDING.dock];
    let wet = 0;
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        const i = ty * world.w + tx;
        if (world.building[i] !== 0 || world.field[i] !== 0 || world.road[i] !== ROAD.none) return false;
        if (world.water[i] !== WATER.none) wet++;
      }
    }
    const foot = (y + h) * world.w + x + (w >> 1);
    return wet >= w && world.landmass[foot] > 0 && world.water[foot] === WATER.none && passable(world, foot, false);
  }

  /** Could a piece of a wall stand on this tile? Walls climb hills, but keep to dry land and off the doorsteps. */
  fitsWall(world: World, i: number): boolean {
    const house = this.at(world, i - world.w);
    if (house && house.door === i && !isRampart(house.type)) return false;
    return world.building[i] === 0 && world.water[i] === WATER.none && !unsafe(world, i) && passable(world, i, false);
  }

  /** Marks out a building site. Trees must be gone from the plot before the work begins. */
  begin(s: Sim, plot: Plot): Building {
    const { world } = s;
    const { w, h } = BUILDINGS[plot.type];
    const id = this.free.pop() ?? world.buildings.length;
    const b: Building = {
      ...plot, id, w, h, variant: s.rng.int(0, 7), door: (plot.y + h) * world.w + plot.x + (w >> 1),
      stand: STAND.site, next: -1, progress: 0, wood: 0, stone: 0, health: 1, shut: false, inside: 0, people: 0, land: [], busyAt: -1e9, until: 0,
    };
    world.buildings[id] = b;
    this.list.push(b);
    this.eachTile(world, b, (i) => {
      world.building[i] = id;
      // The way through a gate was there before it.
      if (b.type !== BUILDING.gate) wipeTraces(s, i);
      world.grass[i] = 0;
      world.touchGrass(i);
    });
    this.join(world, b);
    this.redraw(world, b);
    return b;
  }

  /** A stroke of work; `share` of the whole. Returns true when the building is finished. */
  build(s: Sim, b: Building, share: number): boolean {
    if (!inWork(b)) return true;
    const phase = phaseOf(b);
    b.progress = Math.min(1, b.progress + share);
    b.busyAt = s.tick;
    // Many small parts never add up to exactly one.
    if (b.progress > 0.999) b.next >= 0 ? this.unveil(s, b) : this.finish(s, b);
    else if (phaseOf(b) !== phase) this.redraw(s.world, b);
    return !inWork(b);
  }

  /** Scaffolds go up around a house that is to look like its time. People go on living in it. */
  renew(s: Sim, b: Building, look: number): void {
    if (b.stand !== STAND.whole || b.next >= 0 || b.look === look) return;
    b.next = look;
    b.progress = b.wood = b.stone = 0;
    this.redraw(s.world, b);
  }

  private unveil(s: Sim, b: Building): void {
    const { effects, world } = s;
    const look = b.next;
    b.next = -1;
    b.progress = b.health = 1;
    this.refit(world, b, look, b.color);
    const x = b.x + b.w / 2;
    const y = b.y + b.h;
    effects.burst('raise', x, y - 0.3, b.w / 2, isRampart(b.type) ? 0.4 : 1);
    effects.sound('chime', x, y, isRampart(b.type) ? 0.25 : 0.6);
  }

  finish(s: Sim, b: Building): void {
    const { world, effects } = s;
    const burns = burnsOf(b) * 255;
    b.stand = STAND.whole;
    b.progress = 1;
    this.eachTile(world, b, (i) => {
      clearTree(world, i);
      world.solid[i] = OPEN[b.type] === 1 ? 0 : 1;
      world.timber[i] = burns;
    });
    this.redraw(world, b);
    s.animals.paths.forget();
    const x = b.x + b.w / 2;
    const y = b.y + b.h;
    effects.burst('raise', x, y - 0.3, b.w / 2, isRampart(b.type) ? 0.5 : 1);
    effects.sound('chime', x, y, isRampart(b.type) ? 0.3 : 0.8);
    s.events.emit('building.finished', 0, { type: b.type, race: b.race, city: b.city }, x, y);
  }

  /** Mends what fire and stones have done. */
  repair(s: Sim, b: Building, share: number): void {
    const before = phaseOf(b);
    b.health = Math.min(1, b.health + share);
    if (phaseOf(b) !== before) this.redraw(s.world, b);
  }

  damage(s: Sim, b: Building, amount: number, cause: Ruin): void {
    if (b.stand === STAND.ruin) return;
    const before = phaseOf(b);
    b.health -= amount / BUILDINGS[b.type].health;
    if (b.health <= 0) this.collapse(s, b, cause);
    else if (phaseOf(b) !== before) this.redraw(s.world, b);
  }

  /** One burning tile gnaws at the house that stands on it. */
  scorch(s: Sim, id: number): void {
    const b = s.world.buildings[id];
    if (b) this.damage(s, b, FIRE_DAMAGE * (isRampart(b.type) && b.look > 0 ? 0.1 : 0.35 + burnsOf(b)), 'fire');
  }

  /** A meteor: nothing is left inside `radius`, and the force fades toward `reach`. */
  blast(s: Sim, x: number, y: number, radius: number, reach: number): void {
    for (let k = this.list.length - 1; k >= 0; k--) {
      const b = this.list[k];
      const d = Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y) - b.w / 2;
      if (d > reach) continue;
      this.damage(s, b, d < radius ? 1e3 : STRUCTURE.blast * (1 - (d - radius) / (reach - radius)) ** 2, 'blast');
    }
  }

  /** The land moved under these tiles: what no longer stands on level, dry ground breaks. */
  shaken(s: Sim, x0: number, y0: number, x1: number, y1: number): void {
    const { world } = s;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const b = this.list[k];
      if (b.x >= x1 || b.y >= y1 || b.x + b.w <= x0 || b.y + b.h <= y0) continue;
      let low = Infinity;
      let high = -Infinity;
      let wet = b.type === BUILDING.dock && (world.isDeep(b.door) || world.water[b.y * world.w + b.x] === WATER.none);
      const piles = b.type === BUILDING.dock;
      this.eachTile(world, b, (i) => {
        low = Math.min(low, world.height[i]);
        high = Math.max(high, world.height[i]);
        wet ||= !piles && world.isDeep(i);
      });
      if (wet || (!piles && high - low > STRUCTURE.breaks)) this.damage(s, b, 1e3, 'land');
    }
  }

  erase(s: Sim, id: number, buried = false): void {
    const b = s.world.buildings[id];
    if (!b) return;
    if (b.stand === STAND.ruin) this.ruins.splice(this.ruins.indexOf(b), 1);
    else this.damage(s, b, 1e3, 'erased');
    const k = this.ruins.indexOf(b);
    if (k >= 0) this.ruins.splice(k, 1);
    this.vacate(s.world, b);
    if (!buried) s.effects.burst('poof', b.x + b.w / 2, b.y + b.h / 2, 1.5, 0.5);
  }

  private collapse(s: Sim, b: Building, cause: Ruin): void {
    const { world, effects } = s;
    const x = b.x + b.w / 2;
    const y = b.y + b.h / 2;
    b.health = 0;
    b.shut = false;
    b.next = -1;
    b.stand = STAND.ruin;
    b.until = s.tick + yearsToTicks(STRUCTURE.ruinYears);
    this.list.splice(this.list.indexOf(b), 1);
    this.ruins.push(b);
    this.fallow(world, b);
    this.join(world, b);
    this.eachTile(world, b, (i) => {
      world.solid[i] = 0;
      world.timber[i] >>= 2;
    });
    this.redraw(world, b);
    s.animals.paths.forget();
    if (cause === 'time' || isRampart(b.type)) effects.burst('collapse', x, y, b.w / 4, 0.4);
    else if (cause !== 'erased') {
      effects.burst('collapse', x, y, b.w / 2, 0.4);
      effects.sound('rumble', x, y, 0.8);
      effects.shake(0.12, x, y);
      s.events.emit('building.lost', 1, { type: b.type, race: b.race, city: b.city, cause }, x, y);
    }
    this.onLost(s, b);
  }

  /** The tiles belong to nature again. */
  private vacate(world: World, b: Building): void {
    this.fallow(world, b);
    this.eachTile(world, b, (i) => {
      if (world.building[i] !== b.id) return;
      world.building[i] = world.solid[i] = world.timber[i] = 0;
    });
    this.join(world, b);
    this.redraw(world, b);
    world.buildings[b.id] = null;
    this.free.push(b.id);
  }

  /** Taken down stone by stone, to be used elsewhere. */
  dismantle(s: Sim, b: Building): void {
    this.list.splice(this.list.indexOf(b), 1);
    this.vacate(s.world, b);
    s.animals.paths.forget();
    s.effects.burst('dust', b.x + b.w / 2, b.y + b.h / 2, 0.6);
    this.onLost(s, b);
  }

  /** Pieces of a wall reach out to each other: works out the joints around one. */
  private join(world: World, b: Building): void {
    if (!isRampart(b.type)) return;
    const { w } = world;
    const i = b.y * w + b.x;
    for (const j of [i, i - w, i + 1, i + w, i - 1]) {
      const piece = world.buildings[world.building[j]];
      if (!piece || !isRampart(piece.type) || piece.stand === STAND.ruin) continue;
      const joints = jointsAt(world, j, piece.type);
      if (piece.variant === joints) continue;
      piece.variant = joints;
      this.redraw(world, piece);
    }
  }

  /** Its fields go back to grass. */
  private fallow(world: World, b: Building): void {
    for (const i of b.land) {
      if (world.field[i] !== b.id) continue;
      world.field[i] = 0;
      world.crop[i] = 0;
      world.touchGrass(i);
    }
    b.land.length = 0;
  }

  /** Is this the step before somebody's door? */
  isDoor(world: World, tile: number): boolean {
    const b = tile < world.w ? null : world.buildings[world.building[tile - world.w]];
    return b !== null && b.door === tile;
  }

  /** The nearest tile around a building where somebody can stand, or -1. */
  beside(world: World, tile: number): number {
    if (tile < 0) return -1;
    const cx = tile % world.w;
    const cy = (tile / world.w) | 0;
    for (let r = 1; r < BESIDE; r++) {
      let best = -1;
      let bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !world.inside(cx + dx, cy + dy)) continue;
          // South first: that is where the doors are.
          const d = dx * dx + dy * dy - (dy > 0 ? 0.5 : 0);
          const i = tile + dy * world.w + dx;
          if (d >= bestD || !passable(world, i, false)) continue;
          bestD = d;
          best = i;
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** Another color or a newer look. */
  refit(world: World, b: Building, look: number, color: number): void {
    if (b.look === look && b.color === color) return;
    b.look = look;
    b.color = color;
    if (b.stand === STAND.whole) this.eachTile(world, b, (i) => (world.timber[i] = burnsOf(b) * 255));
    this.redraw(world, b);
  }

  eachTile(world: World, b: Building, visit: (i: number) => void): void {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) visit(y * world.w + x);
  }

  /** Pictures of the land that show it are out of date. */
  redraw(world: World, b: Building): void {
    world.touchTree(b.y * world.w + b.x);
    world.touchTree((b.y + b.h - 1) * world.w + b.x + b.w - 1);
    // Roofs reach far up.
    world.touchTree(Math.max(0, b.y - 6) * world.w + b.x);
  }
}

/** Fires, stalls and gates are walked through. */
const OPEN = Uint8Array.from(BUILDINGS, ({ key }) => (key === 'hearth' || key === 'market' || key === 'gate' ? 1 : 0));

const burnsOf = (b: Building): number =>
  isRampart(b.type) ? (b.look > 0 ? STRUCTURE.rampart : STRUCTURE.palisade) : STRUCTURE.burns[b.race][b.look];

/** Sides on which a piece of a wall goes on: 1 north, 2 east, 4 south, 8 west. A gate is only joined to its other half. */
function jointsAt(world: World, i: number, type: number): number {
  const { w } = world;
  let bits = 0;
  for (const [k, j] of [i - w, i + 1, i + w, i - 1].entries()) {
    const o = world.buildings[world.building[j]];
    if (!o || !isRampart(o.type) || o.stand === STAND.ruin || (type === BUILDING.gate && o.type !== BUILDING.gate)) continue;
    bits |= 1 << k;
  }
  return bits;
}

/** Has a tree to be felled before building can start? Returns its tile, or -1. */
export function treeInTheWay(world: World, b: Building): number {
  for (let y = b.y; y < b.y + b.h; y++) {
    for (let x = b.x; x < b.x + b.w; x++) {
      const i = y * world.w + x;
      if (world.treeStage[i] !== STAGE.none) return i;
    }
  }
  return -1;
}
