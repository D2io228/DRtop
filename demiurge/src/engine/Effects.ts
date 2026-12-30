import { BURST_PARTS, EFFECT_QUEUE, type BurstId } from './config';

/** Bursts of particles the simulation can ask for; `BURST_PARTS` decides how they look. */
export const BURSTS = Object.keys(BURST_PARTS) as readonly BurstId[];
const BURST_INDEX = Object.fromEntries(BURSTS.map((id, i) => [id, i])) as Record<BurstId, number>;

export const SOUNDS = [
  'ignite', 'crackle', 'thunder', 'whistle', 'boom', 'splash', 'thud', 'whoosh', 'spawn', 'poof',
  'sheep', 'deer', 'rabbit', 'wolf', 'howl', 'bear', 'fish', 'horse', 'hurt', 'hiss', 'chime', 'treefall', 'rumble', 'blip',
  'human', 'elf', 'dwarf', 'orc', 'hit',
  'chop', 'hammer', 'dig', 'rustle', 'bow', 'pick', 'anvil', 'coin', 'horn', 'clash',
  'bless', 'curse', 'fertility', 'gift',
  'bells', 'harp', 'deephorn', 'drums', 'dawn', 'cradle', 'quill', 'door', 'stow',
  'fanfare', 'knell', 'accord', 'spurn', 'warhorn',
  'madness', 'discord', 'calm', 'inspire', 'heroic', 'sermon', 'prayer', 'prophecy', 'schism', 'revelation',
  'roar', 'wingbeat', 'dragonfire', 'snore', 'chomp', 'scales', 'impact',
  'plague', 'cough', 'rise', 'groan', 'bite', 'crumble', 'latch',
  'wardrum', 'warcry', 'cheer', 'wedding', 'quarrel', 'mastery', 'acclaim', 'songs',
  'hymn', 'fading', 'relief',
  'freeze', 'swelter', 'surge',
  'quake', 'crack', 'eruption', 'magma',
  'twister', 'blizzard', 'tempest', 'icebreak',
  'creak', 'gull',
  'roll', 'knock', 'landslide', 'avalanche', 'rocks', 'gust', 'breaker', 'greatWave', 'sandstorm', 'hail',
  'musket', 'cannon',
] as const;
export type SoundId = (typeof SOUNDS)[number];
const SOUND_INDEX = Object.fromEntries(SOUNDS.map((id, i) => [id, i])) as Record<SoundId, number>;

export const EFFECT = { burst: 0, sound: 1, shake: 2, flash: 3, stop: 4, bolt: 5, sway: 6, birds: 7, fell: 8, blast: 9, born: 10, dark: 11, beam: 12 } as const;

/**
 * Wishes of the simulation that mean nothing to the simulation itself: particles, sounds, shakes.
 * A fixed ring filled during ticks and drained once per frame; muted while nobody is watching.
 */
export class Effects {
  muted = false;
  head = 0;
  tail = 0;
  readonly kind = new Uint8Array(EFFECT_QUEUE);
  readonly id = new Uint8Array(EFFECT_QUEUE);
  readonly x = new Float32Array(EFFECT_QUEUE);
  readonly y = new Float32Array(EFFECT_QUEUE);
  /** Height above the ground, amount or strength, and a direction. */
  readonly z = new Float32Array(EFFECT_QUEUE);
  readonly amount = new Float32Array(EFFECT_QUEUE);
  readonly vx = new Float32Array(EFFECT_QUEUE);
  readonly vy = new Float32Array(EFFECT_QUEUE);

  burst(id: BurstId, x: number, y: number, amount = 1, z = 0, vx = 0, vy = 0): void {
    this.push(EFFECT.burst, BURST_INDEX[id], x, y, z, amount, vx, vy);
  }

  /** `gain` 1 is the normal loudness; `pitch` 1 the normal voice. */
  sound(id: SoundId, x: number, y: number, gain = 1, pitch = 1): void {
    this.push(EFFECT.sound, SOUND_INDEX[id], x, y, 0, gain, pitch, 0);
  }

  shake(trauma: number, x: number, y: number): void {
    this.push(EFFECT.shake, 0, x, y, 0, trauma, 0, 0);
  }

  flash(strength: number, x: number, y: number): void {
    this.push(EFFECT.flash, 0, x, y, 0, strength, 0, 0);
  }

  hitStop(ms: number, x: number, y: number): void {
    this.push(EFFECT.stop, 0, x, y, 0, ms, 0, 0);
  }

  /** `force` 1 comes from the hand of a god, less out of a thunderstorm. */
  bolt(x: number, y: number, height: number, force = 1): void {
    this.push(EFFECT.bolt, 0, x, y, height, force, 0, 0);
  }

  /** Trees within `radius` sway hard for a moment. */
  sway(x: number, y: number, radius: number): void {
    this.push(EFFECT.sway, 0, x, y, 0, radius, 0, 0);
  }

  /** A trunk falls: `species` and `stage` as they were, `side` -1 = to the west, 1 = to the east. */
  fell(x: number, y: number, species: number, stage: number, side: number): void {
    this.push(EFFECT.fell, species * 8 + stage, x, y, 0, side, 0, 0);
  }

  /** A shockwave runs out to `radius`. */
  blast(x: number, y: number, radius: number): void {
    this.push(EFFECT.blast, 0, x, y, 0, radius, 0, 0);
  }

  /** A creature has just appeared: it flashes white. */
  born(slot: number, x: number, y: number): void {
    this.push(EFFECT.born, 0, x, y, 0, slot, 0, 0);
  }

  /** The sky darkens for a blink before lightning. */
  darken(ms: number, x: number, y: number): void {
    this.push(EFFECT.dark, 0, x, y, 0, ms, 0, 0);
  }

  /** A shaft of light from above, in the color of an aura; -1 = the light of knowledge. */
  beam(x: number, y: number, aura: number): void {
    this.push(EFFECT.beam, aura + 1, x, y, 0, 1, 0, 0);
  }

  /** Birds within `radius` take off. */
  scatterBirds(x: number, y: number, radius: number): void {
    this.push(EFFECT.birds, 0, x, y, 0, radius, 0, 0);
  }

  clear(): void {
    this.head = this.tail;
  }

  private push(kind: number, id: number, x: number, y: number, z: number, amount: number, vx: number, vy: number): void {
    if (this.muted) return;
    const i = this.tail & (EFFECT_QUEUE - 1);
    this.kind[i] = kind;
    this.id[i] = id;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.amount[i] = amount;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.tail++;
    // Full: the oldest wishes are dropped.
    if (this.tail - this.head > EFFECT_QUEUE) this.head = this.tail - EFFECT_QUEUE;
  }
}
