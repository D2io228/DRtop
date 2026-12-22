import { EFFECT_QUEUE } from './config';

/** Bursts of particles the simulation can ask for. The renderer decides how they look. */
export const BURSTS = [
  'dust', 'debris', 'splash', 'droplets', 'leaves', 'fur', 'steam', 'sparkle', 'heart', 'dizzy', 'sparks',
  'embers', 'smoke', 'sand', 'clods', 'snow', 'poof', 'zzz', 'ring', 'dustRing', 'fireball', 'warmth',
] as const;
export type BurstId = (typeof BURSTS)[number];

export const SOUNDS = [
  'ignite', 'crackle', 'thunder', 'whistle', 'boom', 'splash', 'thud', 'whoosh', 'spawn', 'poof',
  'sheep', 'deer', 'rabbit', 'wolf', 'howl', 'bear', 'fish', 'hurt', 'hiss', 'chime', 'treefall', 'rumble',
] as const;
export type SoundId = (typeof SOUNDS)[number];

export const EFFECT = { burst: 0, sound: 1, shake: 2, flash: 3, stop: 4, bolt: 5, sway: 6, birds: 7 } as const;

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
    this.push(EFFECT.burst, BURSTS.indexOf(id), x, y, z, amount, vx, vy);
  }

  /** `gain` 1 is the normal loudness; `pitch` 1 the normal voice. */
  sound(id: SoundId, x: number, y: number, gain = 1, pitch = 1): void {
    this.push(EFFECT.sound, SOUNDS.indexOf(id), x, y, 0, gain, pitch, 0);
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

  bolt(x: number, y: number, height: number): void {
    this.push(EFFECT.bolt, 0, x, y, height, 1, 0, 0);
  }

  /** Trees within `radius` sway hard for a moment. */
  sway(x: number, y: number, radius: number): void {
    this.push(EFFECT.sway, 0, x, y, 0, radius, 0, 0);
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
