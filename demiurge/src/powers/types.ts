import type { RampId, StrokeSoundId } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { StrKey } from '../engine/strings';
import type { CursorId } from '../render/art/cursors';
import type { IconId } from '../render/icons';
import type { Brush } from './Brush';
import type { Hand } from './Hand';
import type { Stroke } from './Stroke';

export const CATEGORIES = [
  { id: 'terrain', icon: 'mountain' },
  { id: 'nature', icon: 'tree' },
  { id: 'life', icon: 'paw' },
  { id: 'peoples', icon: 'human' },
  { id: 'kingdoms', icon: 'crown' },
  { id: 'disasters', icon: 'fire' },
  { id: 'tools', icon: 'hand' },
] as const satisfies ReadonlyArray<{ id: string; icon: IconId }>;
export type PowerCategory = (typeof CATEGORIES)[number]['id'];

/** What a power may use. One object is reused for all strokes. */
export interface PowerCtx {
  s: Sim;
  readonly brush: Brush;
  readonly stroke: Stroke;
  readonly hand: Hand;
  /** CSS pixels per tile: from far above, a click has to reach farther. */
  zoom: number;
  /** Time stands still, and how many times faster than normal it runs otherwise. */
  paused: boolean;
  pace: number;
  /** The first of two choices, for powers that need both; 0 = none yet. Forgotten when another power is taken up. */
  pick: number;
  /** Words that rise from a place on the map. */
  say(text: string, x: number, y: number, color?: RampId): void;
  /** Does something after a moment of real time. */
  later(ms: number, run: () => void): void;
  /** Opens the Inspector for whatever is at a place. */
  inspect(x: number, y: number): void;
}

/** One piece of work of a stroke. The brush already lies on the tiles around it. */
export interface StrokeSample {
  x: number;
  y: number;
  /** Seconds of work it stands for: a fixed share while moving, real time while held still. */
  dt: number;
  /** First sample of the stroke. */
  first: boolean;
  /** The hand has moved since the last one. */
  moved: boolean;
}

/** What the overlay draws under the cursor. */
export interface Preview {
  /** `area`: outlined and tinted tiles. `target`: a ring. `pick`: brackets around one spot. `realm`: all cities of a kingdom. */
  shape: 'none' | 'area' | 'target' | 'pick' | 'realm';
  x: number;
  y: number;
  /** Of a ring, in tiles. */
  radius: number;
  /** Number of the kingdom under the cursor, and of the one from whose capital an arrow leads there; 0 = none. */
  realm: number;
  from: number;
  /** Where an arrow from the cursor leads, if `radius` is that of a place somewhere else; NaN = nowhere. */
  toX: number;
  toY: number;
  tint: RampId;
  valid: boolean;
  /** Tiles that will change; the others under the brush stay clear. */
  affects: ((i: number) => boolean) | null;
  /** Translucent sprite: a species, or saplings on the tiles that will be planted. */
  ghost: { kind: 'creature'; species: number } | { kind: 'saplings' } | null;
  /** Slots of the creature with a bright outline, and of the one in the hand; -1 = none. */
  halo: number;
  held: number;
  /** A loose body is in the hand. */
  bears: boolean;
  /** Places along the way that something will take: x, y, x, y … so many of them; 0 = none. */
  readonly path: Float32Array;
  way: number;
}

export interface PreviewCtx extends PowerCtx {
  x: number;
  y: number;
  readonly out: Preview;
}

export interface PowerDef {
  id: string;
  category: PowerCategory;
  icon: IconId;
  nameKey: StrKey;
  descKey: StrKey;
  /** `paint` along a stroke, `click` once, `hold` as long as the button is down, `grab` a creature. */
  input: 'paint' | 'click' | 'hold' | 'grab';
  brush?: { min: number; max: number; shapes: ReadonlyArray<'circle' | 'square'>; strength?: boolean };
  cursor: CursorId;
  /** What the size of the brush means for this power, if not tiles. */
  gauge?(size: number): { labelKey: StrKey; descKey: StrKey; readout: string };
  /** A setting of the whole world that is shown beside it. */
  dial?: 'climate';
  /** What the brush sounds like while it works. */
  sound?: StrokeSoundId;
  /** Works steadily while the hand rests. */
  steady?: boolean;
  /** Invalid targets get a red preview and a soft blip. */
  canApply?(ctx: PowerCtx, x: number, y: number): boolean;
  preview(ctx: PreviewCtx): void;
  apply(ctx: PowerCtx, sample: StrokeSample): void;
  end?(ctx: PowerCtx): void;
}
