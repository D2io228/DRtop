import { ARM, ERAS, FIRST_RACE, GOODS, JOB, JOBS, NP_NEAR, RACES, type RampId } from '../engine/config';
import { GOLDEN, hasBow, wearsHelmet } from '../folk/Guise';
import { ACTION, FLAG, STATE, type Creatures } from '../sim/Creatures';
import { bakeAscii } from './ascii';
import { CAPE_ART, CROWN_ART, GUN_ART, HELMET_ART, PIKE_ART, STANDARD_ART, WEAPON_ART } from './art/arms';
import { HOLD, LOAD_ART, TOOL_ART, type Grip, type ToolArt } from './art/gear';
import { AGES, jointsOf, PERSON_FRAMES, WORK } from './art/people';
import { mirrored } from './art/poses';
import type { FrameView } from './Renderer';
import type { SpriteAtlas } from './SpriteAtlas';

/** What the working end of a tool is made of in each age, and what heroes carry (`GOLDEN`). */
export const METALS: readonly RampId[] = [...ERAS.map(({ metal }) => metal), 'gold'];
const HOLDS = 4;
/** Numbers per frame in `joints`. */
const SPOTS = 6;
/** What people hold: the tool of their trade, a bucket when it burns, the weapon of their people, or its banner. */
const TOOLS: ReadonlyArray<ToolArt | undefined> = [
  ...[...JOBS, 'bucket' as const].map((key) => TOOL_ART[key]), ...RACES.map(({ key }) => WEAPON_ART[key]), ...RACES.map(({ key }) => STANDARD_ART[key]),
  PIKE_ART, GUN_ART,
];
const BUCKET = JOBS.length;
const WEAPONS = BUCKET + 1;
const STANDARDS = WEAPONS + RACES.length;
const PIKES = STANDARDS + RACES.length;
const GUNS = PIKES + 1;
/** The people whose own weapon is a bow. */
const ARCHERS = FIRST_RACE + RACES.findIndex(({ key }) => key === 'elf');
/** Trades that hold their tool out instead of swinging it. */
const AIMS = Uint8Array.from(TOOLS, (art) => (art && art.holds[HOLD.aim] !== art.holds[HOLD.carry] ? 1 : 0));
/** Middle of a load, relative to the back between the shoulders, in native pixels. */
export const HANG = { x: -1, y: 3 } as const;

/** Tools in the hands and goods on the backs of people: small pictures laid over the body. */
export class Gear {
  /** First sprite per trade and per good, or -1. */
  private readonly tools = new Int32Array(TOOLS.length).fill(-1);
  private readonly loads = new Int32Array(GOODS.length).fill(-1);
  /** First helmet per race. */
  private readonly helmets = new Int32Array(RACES.length);
  /** Crown per race. */
  private readonly crowns = new Int32Array(RACES.length);
  /** First cape. */
  private readonly capes: number;
  private readonly slung: Uint8Array;
  /** Tools that look different in every age. */
  private readonly forged: Uint8Array;
  /** Hand, back and head per race, age, sex and frame, in tiles: x, y, x, y, x, y. */
  private readonly joints: Float32Array;

  constructor(private readonly atlas: SpriteAtlas) {
    this.slung = Uint8Array.from(TOOLS, (art) => (art?.slung ? 1 : 0));
    this.forged = Uint8Array.from(TOOLS, (art) => (art && !art.ramp ? 1 : 0));
    for (const [job, art] of TOOLS.entries()) {
      if (!art) continue;
      this.tools[job] = atlas.count;
      for (const metal of art.ramp ? [art.ramp] : METALS) {
        for (const hold of art.holds) this.add(metal, art.handle, hold);
      }
    }
    for (const [good, { key, ramp }] of GOODS.entries()) {
      const art = LOAD_ART[key];
      if (!art) continue;
      this.loads[good] = atlas.count;
      this.add(ramp, art.wrap, { rows: art.rows, x: art.rows[0].length >> 1, y: art.rows.length - 1 });
    }
    for (const [race, { key }] of RACES.entries()) {
      this.helmets[race] = atlas.count;
      for (const metal of METALS) this.add(metal, HELMET_ART[key].handle, HELMET_ART[key].rows);
      this.crowns[race] = atlas.count;
      this.add(CROWN_ART[key].ramp, CROWN_ART[key].jewels, CROWN_ART[key].grip);
    }
    this.capes = atlas.count;
    for (const cape of CAPE_ART) this.add('danger', 'danger', cape);
    this.joints = new Float32Array(RACES.length * AGES * 2 * PERSON_FRAMES * SPOTS);
    let at = 0;
    for (const { key } of RACES) {
      for (let age = 0; age < AGES; age++) {
        for (let female = 0; female < 2; female++) {
          for (let frame = 0; frame < PERSON_FRAMES; frame++) {
            const { hand, back, head } = jointsOf(key, age, female === 1, frame);
            for (const [x, y] of [hand, back, head]) {
              this.joints[at++] = x / NP_NEAR;
              this.joints[at++] = y / NP_NEAR;
            }
          }
        }
      }
    }
  }

  /** Both directions, anchored at the outer edge of the pixel that is held. */
  private add(primary: RampId, secondary: RampId, { rows, x, y }: Grip): void {
    const image = bakeAscii({ primary, secondary, rows }, 1);
    this.atlas.add(image, x + 1, y + 1);
    this.atlas.add(mirrored(image), image.w - x - 1, y + 1);
  }

  /** What somebody has in their hands: a soldier is never unarmed, and in need every tool is a weapon. */
  private inHand(pool: Creatures, i: number): number {
    const state = pool.state[i];
    if (pool.action[i] === ACTION.quench) return BUCKET;
    if (state === STATE.dine || state === STATE.eat) return JOB.none;
    if ((pool.arm[i] & ARM.gun) !== 0) return GUNS;
    if ((pool.arm[i] & (ARM.pike | ARM.horse)) !== 0) return PIKES;
    if (hasBow(pool, i) && pool.species[i] !== ARCHERS) return JOB.hunter;
    if (pool.job[i] === JOB.soldier || (pool.job[i] === JOB.ruler && state === STATE.fight)) return WEAPONS + pool.species[i] - FIRST_RACE;
    if (pool.job[i] === JOB.ruler && state !== STATE.sleep) return JOB.ruler;
    return state === STATE.fight ? pool.job[i] : state === STATE.work ? pool.task[i] : JOB.none;
  }

  /** Do they hold it out, like a bow or a rod? */
  aims(pool: Creatures, i: number): boolean {
    return AIMS[this.inHand(pool, i)] === 1;
  }

  /** Draws what belongs behind the body, or in front of it. `metal` = age of the tools, `leads` = carries the banner. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView, pool: Creatures, i: number, age: number, frame: number, metal: number, x: number, y: number, behind: boolean, leads: boolean): void {
    const tool = this.inHand(pool, i);
    const good = pool.load[i] > 0 ? pool.carry[i] : -1;
    if (tool === JOB.none && good < 0 && metal !== GOLDEN) return;
    const race = pool.species[i] - FIRST_RACE;
    const left = (pool.flags[i] & FLAG.left) !== 0 ? 1 : 0;
    const at = (((race * AGES + age) * 2 + (pool.flags[i] & FLAG.female)) * PERSON_FRAMES + frame) * SPOTS;
    const side = left === 1 ? -1 : 1;
    const { atlas, joints } = this;
    if (behind && metal === GOLDEN) {
      const waves = pool.vx[i] !== 0 || pool.vy[i] !== 0 || Math.floor(view.time * 1.6 + i) % 3 === 0 ? 1 : 0;
      atlas.draw(ctx, view, this.capes + waves * 2 + left, x + side * joints[at + 2], y + joints[at + 3]);
    }
    if (behind && leads) atlas.draw(ctx, view, this.tools[STANDARDS + race] + HOLD.carry * 2 + left, x + side * joints[at + 2], y + joints[at + 3]);
    if (behind && good >= 0 && this.loads[good] >= 0) {
      atlas.draw(ctx, view, this.loads[good] + left, x + side * (joints[at + 2] + HANG.x / NP_NEAR), y + joints[at + 3] + HANG.y / NP_NEAR);
    }
    if (!behind && wearsHelmet(pool, i, metal, age)) {
      atlas.draw(ctx, view, this.helmets[race] + metal * 2 + left, x + side * joints[at + 4], y + joints[at + 5]);
    }
    if (!behind && pool.job[i] === JOB.ruler) atlas.draw(ctx, view, this.crowns[race] + left, x + side * joints[at + 4], y + joints[at + 5]);
    if (tool === JOB.none || this.tools[tool] < 0) return;
    const hold = frame === WORK.raise ? HOLD.raise : frame === WORK.strike ? HOLD.strike : frame === WORK.aim ? HOLD.aim : HOLD.carry;
    const slung = this.slung[tool] === 1 && hold !== HOLD.aim;
    if (slung !== behind) return;
    const from = slung ? at + 2 : at;
    atlas.draw(ctx, view, this.tools[tool] + (this.forged[tool] * metal * HOLDS + hold) * 2 + left, x + side * joints[from], y + joints[from + 1]);
  }

  /** Numbers of sprites for the gallery: a tool, the weapon of a race, and its helmet. */
  tool(job: number, hold: number, metal = 0): number {
    return this.tools[job] < 0 ? -1 : this.tools[job] + (this.forged[job] * metal * HOLDS + hold) * 2;
  }

  weapon(race: number): number {
    return WEAPONS + race;
  }

  /** A pike and a gun, for the gallery. */
  get drilled(): readonly [pike: number, gun: number] {
    return [PIKES, GUNS];
  }

  helmet(race: number, metal: number): number {
    return this.helmets[race] + metal * 2;
  }

  crown(race: number): number {
    return this.crowns[race];
  }

  holdsOut(tool: number): boolean {
    return AIMS[tool] === 1;
  }

  load(good: number): number {
    return this.loads[good];
  }
}
