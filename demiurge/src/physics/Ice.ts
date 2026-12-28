import { BIOME, ICE, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import type { Push } from './Push';

/** Ticks between two visits of the same tile. */
const SPAN = ICE.every * ICE.slices;

/** Does the ice on a tile carry somebody? */
export const bears = (world: World, i: number): boolean => world.ice[i] >= ICE.bears;

/**
 * Ice on lakes, rivers and cold seas. By Stefan's law the frost has to get through the ice that is
 * there already, so it grows fast at first and slowly later. It carries whoever walks over it, holds
 * boats back, and breaks up in the thaw.
 */
export class Ice implements System {
  readonly id = 'ice';
  readonly every = ICE.every;
  /** Tiles whose ice carries somebody. */
  firm = 0;
  private turn = 0;
  private counted = 0;
  /** Of so many tiles that break one sends out a floe. */
  private broken = 0;
  private cracked = -Infinity;
  private readonly push: Push = { x: 0, y: 0 };

  /** A world begins with the ice that its winter has left. */
  init(s: Sim): void {
    const { world } = s;
    this.turn = this.counted = this.broken = 0;
    this.cracked = -Infinity;
    this.firm = 0;
    for (let i = 0; i < world.size; i++) {
      world.ice[i] = 0;
      if (world.water[i] === WATER.none) continue;
      const frost = freezesAt(world, i) - s.seasons.airAt(world, i);
      if (frost > 0) world.ice[i] = Math.min(255, Math.sqrt(ICE.grows * frost * 60));
      if (bears(world, i)) this.firm++;
    }
  }

  tick(s: Sim): void {
    const { world } = s;
    const { turn } = this;
    for (let y = turn; y < world.h; y += ICE.slices) this.row(s, y);
    this.turn = (turn + 1) % ICE.slices;
    if (this.turn !== 0) return;
    this.firm = this.counted;
    this.counted = 0;
  }

  /** Share of its pace that ice leaves to a boat. */
  drag(world: World, i: number): number {
    return i < 0 ? 1 : 1 - Math.min(1, world.ice[i] / ICE.bears) * (1 - ICE.boats);
  }

  private row(s: Sim, y: number): void {
    const { world, seasons, weather, seas, waters } = s;
    const { water, ice, temperature } = world;
    const { swing } = seasons;
    const stormy = weather.fronts.length > 0;
    for (let i = y * world.w, end = i + world.w; i < end; i++) {
      if (water[i] === WATER.none) {
        ice[i] = 0;
        continue;
      }
      const { [i]: had } = ice;
      const line = freezesAt(world, i);
      let air = temperature[i] + swing;
      // Most water is far from any frost.
      if (had === 0 && air > line && !stormy) continue;
      const x = i - y * world.w;
      if (stormy) air -= weather.chillAt(x + 0.5, y + 0.5);
      let frost = line - air;
      if (had === 0 && frost <= 0) continue;
      if (water[i] === WATER.river) {
        waters.currentAt(i, this.push);
        frost -= Math.max(0, frost) * Math.min(1, Math.hypot(this.push.x, this.push.y) * ICE.current);
      }
      let thick = frost > 0 ? Math.sqrt(had * had + ICE.grows * frost * SPAN) : had + ICE.melts * frost * SPAN;
      if (water[i] === WATER.ocean && had < 255) {
        const waves = seas.heightAt(x + 0.5, y + 0.5);
        if (waves > 0.05) thick = thick < ICE.closes * waves * 2 ? 0 : thick - ICE.ground * waves * SPAN;
      }
      ice[i] = thick <= 0 ? 0 : thick >= 255 ? 255 : Math.round(thick);
      if (ice[i] >= ICE.bears) this.counted++;
      else if (had >= ICE.bears && frost < 0) this.crack(s, i);
    }
  }

  /** It does not carry anybody any more. Here and there a floe drifts away from it. */
  private crack(s: Sim, i: number): void {
    const { world, rng, things, waters } = s;
    if (++this.broken % ICE.breaks.floes !== 0) return;
    const x = (i % world.w) + 0.5;
    const y = Math.floor(i / world.w) + 0.5;
    waters.currentAt(i, this.push);
    things.drop(s, 'floe', x + rng.range(-0.3, 0.3), y + rng.range(-0.3, 0.3), 0, this.push.x, this.push.y);
    if (s.tick - this.cracked < ICE.breaks.every) return;
    this.cracked = s.tick;
    s.effects.sound('icebreak', x, y, 0.8, rng.range(0.85, 1.15));
  }
}

/** Air colder than this makes ice on this water. */
export function freezesAt({ water, biome }: World, i: number): number {
  const { freezes } = ICE;
  if (water[i] === WATER.lake) return freezes.lake;
  if (water[i] === WATER.river) return freezes.river;
  return biome[i] === BIOME.shallows ? freezes.shallows : biome[i] === BIOME.deepOcean ? freezes.deep : freezes.ocean;
}
