import { FIRST_RACE, RACES, WAR_TEST } from './config';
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
