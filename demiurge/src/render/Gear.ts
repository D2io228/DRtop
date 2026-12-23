import { ERAS, FIRST_RACE, GOODS, JOB, JOBS, NP_NEAR, RACES, type RampId } from '../engine/config';
import { ACTION, FLAG, STATE, type Creatures } from '../sim/Creatures';
import { bakeAscii } from './ascii';
import { HOLD, LOAD_ART, TOOL_ART, type Grip } from './art/gear';
import { AGES, jointsOf, PERSON_FRAMES, WORK } from './art/people';
import { mirrored } from './art/poses';
import type { FrameView } from './Renderer';
import type { SpriteAtlas } from './SpriteAtlas';

/** What the working end of a tool is made of in each age. */
const METALS = ERAS.map(({ metal }) => metal);
const HOLDS = 4;
/** What people hold: the tool of their trade, or a bucket when it burns. */
const TOOLS = [...JOBS, 'bucket'] as const;
const BUCKET = JOBS.length;
/** Middle of a load, relative to the back between the shoulders, in native pixels. */
export const HANG = { x: -1, y: 3 } as const;

/** Tools in the hands and goods on the backs of people: small pictures laid over the body. */
export class Gear {
  /** First sprite per trade and per good, or -1. */
  private readonly tools = new Int32Array(TOOLS.length).fill(-1);
  private readonly loads = new Int32Array(GOODS.length).fill(-1);
  private readonly slung: Uint8Array;
  /** Tools that look different in every age. */
  private readonly forged: Uint8Array;
  /** Hand and back per race, age, sex and frame, in tiles: x, y, x, y. */
  private readonly joints: Float32Array;

  constructor(private readonly atlas: SpriteAtlas) {
    this.slung = Uint8Array.from(TOOLS, (key) => (TOOL_ART[key]?.slung ? 1 : 0));
    this.forged = Uint8Array.from(TOOLS, (key) => (TOOL_ART[key] && !TOOL_ART[key].ramp ? 1 : 0));
    for (const [job, key] of TOOLS.entries()) {
      const art = TOOL_ART[key];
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
    this.joints = new Float32Array(RACES.length * AGES * 2 * PERSON_FRAMES * 4);
    let at = 0;
    for (const { key } of RACES) {
      for (let age = 0; age < AGES; age++) {
        for (let female = 0; female < 2; female++) {
          for (let frame = 0; frame < PERSON_FRAMES; frame++) {
            const { hand, back } = jointsOf(key, age, female === 1, frame);
            for (const [x, y] of [hand, back]) {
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

  /** Draws what belongs behind the body, or in front of it. `metal` = age of the tools. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView, pool: Creatures, i: number, age: number, frame: number, metal: number, x: number, y: number, behind: boolean): void {
    const job = pool.action[i] === ACTION.quench ? BUCKET : pool.state[i] === STATE.work ? pool.task[i] : JOB.none;
    const good = pool.load[i] > 0 ? pool.carry[i] : -1;
    if (job === JOB.none && good < 0) return;
    const left = (pool.flags[i] & FLAG.left) !== 0 ? 1 : 0;
    const at = ((((pool.species[i] - FIRST_RACE) * AGES + age) * 2 + (pool.flags[i] & FLAG.female)) * PERSON_FRAMES + frame) * 4;
    const side = left === 1 ? -1 : 1;
    const { atlas, joints } = this;
    if (behind && good >= 0 && this.loads[good] >= 0) {
      atlas.draw(ctx, view, this.loads[good] + left, x + side * (joints[at + 2] + HANG.x / NP_NEAR), y + joints[at + 3] + HANG.y / NP_NEAR);
    }
    if (job === JOB.none || this.tools[job] < 0) return;
    const hold = frame === WORK.raise ? HOLD.raise : frame === WORK.strike ? HOLD.strike : frame === WORK.aim ? HOLD.aim : HOLD.carry;
    const slung = this.slung[job] === 1 && hold !== HOLD.aim;
    if (slung !== behind) return;
    const from = slung ? at + 2 : at;
    atlas.draw(ctx, view, this.tools[job] + (this.forged[job] * metal * HOLDS + hold) * 2 + left, x + side * joints[from], y + joints[from + 1]);
  }

  /** Number of a tool's sprite, for the gallery. */
  tool(job: number, hold: number, metal = 0): number {
    return this.tools[job] < 0 ? -1 : this.tools[job] + (this.forged[job] * metal * HOLDS + hold) * 2;
  }

  load(good: number): number {
    return this.loads[good];
  }
}
