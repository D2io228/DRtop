import { whatFell, whySlide } from '../inspect/slopes';
import { victims } from './EarthNews';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** A slide is news when it has hit somebody: a town, a road, fields, a river. All others only the eye sees. */
export function reportSlides(g: Game, sim: Sim): void {
  sim.events.on('slide.fell', ({ data = {}, x = 0, y = 0 }) => {
    if (g.forward.active || g.sim !== sim) return;
    const { kind, dead, ruined, roads, fields, dam, wave, city } = data;
    const cost = Number(dead) + Number(ruined);
    if (cost + Number(roads) + Number(fields) + Number(dam) + Number(wave) === 0) return;
    const key = cost > 0 ? (city === '' ? 'killed' : 'city') : dam === 1 ? 'dam' : roads === 1 ? 'road' : fields === 1 ? 'fields' : 'wave';
    const text = t(`toast.slide.${key}`, { what: whatFell(String(kind), true), city: String(city), why: whySlide(data as { spark: string; wood: string; year: number }), victims: victims(data) });
    g.toasts.push({ key: `slide ${key}`, icon: 'slide', tone: cost > 0 ? 'danger' : 'warning', light: cost === 0 && dam !== 1, text: () => text, action: { x, y } });
  });
}
