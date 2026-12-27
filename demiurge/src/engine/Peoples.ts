import { FIRST_RACE, RACES, SEA_TEST, WAR_TEST } from './config';
import type { Sim } from './Sim';

/** Sets four peoples down on the largest land of a fresh world, around the most beautiful spot: each race on its own side. */
export function settlePeoples(sim: Sim): void {
  const { animals, world } = sim;
  const land = 1 + world.landmassTiles.indexOf(Math.max(...world.landmassTiles));
  const heart = ground(sim, FIRST_RACE, world.beautyX, world.beautyY, land) ?? { x: world.beautyX, y: world.beautyY };
  const scale = world.w / WAR_TEST.size;
  for (let race = 0; race < RACES.length; race++) {
    for (let band = 0; band < WAR_TEST.bands; band++) {
      const angle = (race / RACES.length + band / (RACES.length * WAR_TEST.bands)) * Math.PI * 2;
      const far = (WAR_TEST.near + band * WAR_TEST.step) * scale;
      const home = ground(sim, FIRST_RACE + race, heart.x + Math.cos(angle) * far, heart.y + Math.sin(angle) * far, land) ?? heart;
      for (let n = 0; n < WAR_TEST.heads; n++) {
        const spot = animals.place(sim, FIRST_RACE + race, home.x, home.y, WAR_TEST.spread) ?? home;
        animals.spawn(sim, FIRST_RACE + race, spot.x, spot.y);
      }
    }
  }
}

/** Sets two peoples down on each side of a sea, where the two largest lands are nearest to each other. Returns false when there is only one land. */
export function settleShores(sim: Sim): boolean {
  const { animals, world } = sim;
  const [one, other] = world.landmassTiles.map((tiles, n) => ({ tiles, land: n + 1 })).sort((a, b) => b.tiles - a.tiles);
  if (!other || other.tiles < SEA_TEST.land) return false;
  const [here, there] = [meadows(sim, one.land), meadows(sim, other.land)];
  let least = Infinity;
  let shores: readonly [number, number] = [0, 0];
  for (const a of here) {
    for (const b of there) {
      const d = Math.hypot((a % world.w) - (b % world.w), Math.floor(a / world.w) - Math.floor(b / world.w));
      if (d < least) [least, shores] = [d, [a, b]];
    }
  }
  if (least === Infinity) return false;
  for (let race = 0; race < RACES.length; race++) {
    const land = race % 2 === 0 ? one.land : other.land;
    const shore = shores[race % 2];
    for (let band = 0; band < SEA_TEST.bands; band++) {
      const angle = (race < 2 ? 0 : Math.PI) + (band / SEA_TEST.bands) * Math.PI;
      const far = SEA_TEST.near + band * SEA_TEST.step;
      const home = ground(sim, FIRST_RACE + race, (shore % world.w) + Math.cos(angle) * far, Math.floor(shore / world.w) + Math.sin(angle) * far, land);
      for (let n = 0; home && n < WAR_TEST.heads; n++) {
        const spot = animals.place(sim, FIRST_RACE + race, home.x, home.y, WAR_TEST.spread) ?? home;
        animals.spawn(sim, FIRST_RACE + race, spot.x, spot.y);
      }
    }
  }
  return true;
}

/** Tiles of a land on which a town could live, one here and one there. */
function meadows({ world }: Sim, land: number): number[] {
  const all: number[] = [];
  for (let y = SEA_TEST.grain; y < world.h - SEA_TEST.grain; y += SEA_TEST.grain) {
    for (let x = SEA_TEST.grain; x < world.w - SEA_TEST.grain; x += SEA_TEST.grain) {
      const tile = y * world.w + x;
      if (world.landmass[tile] === land && world.grass[tile] >= WAR_TEST.green) all.push(tile);
    }
  }
  return all;
}

/** A green spot of this land, as near to a point as it gets: nobody settles in the snow on purpose. */
function ground(sim: Sim, species: number, x: number, y: number, land: number): { x: number; y: number } | null {
  const { animals, world } = sim;
  for (let reach: number = WAR_TEST.spread; reach < world.w; reach *= 1.3) {
    const spot = animals.place(sim, species, x, y, reach);
    const tile = spot ? world.at(spot.x, spot.y) : 0;
    if (spot && world.landmass[tile] === land && world.grass[tile] >= WAR_TEST.green) return spot;
  }
  return null;
}
