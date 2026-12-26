import { FORCE, SHOWER, THUNDER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import { reachOf } from '../sim/Fronts';
import type { InspectorRow } from './model';
import { percent } from './tile';

/** Which of the steps a value has reached. */
const stepOf = (value: number, steps: readonly number[]): number => steps.filter((step) => value >= step).length;

/** The quarter of the sky from which something that moves this way comes. */
export function comingFrom(vx: number, vy: number): string {
  const octant = (Math.round(Math.atan2(-vy, -vx) / (Math.PI / 4)) + 8) % 8;
  return t(`compass.${octant}` as StrKey);
}

/** Is a front on its way to this place? It has to be on the windward side, and wide enough. */
function isExpected({ weather }: Sim, x: number, y: number): boolean {
  return weather.fronts.some((f) => {
    if (f.leaving) return false;
    const ahead = (x - f.x) * f.cos + (y - f.y) * f.sin;
    const aside = Math.abs((y - f.y) * f.cos - (x - f.x) * f.sin);
    return ahead > 0 && ahead < reachOf(f) + f.depth * 2 && aside < f.length * 0.75;
  });
}

/** The weather over a tile, how strong it is, and where it comes from. */
function skyRow(s: Sim, i: number): InspectorRow {
  const { world, weather, rain } = s;
  const x = (i % world.w) + 0.5;
  const y = Math.floor(i / world.w) + 0.5;
  const label = t('inspect.weather');
  if (rain.falling > 0.2 && Math.hypot(rain.x - x, rain.y - y) < rain.radius) return { label, value: t('inspect.weather.rain.2'), bar: rain.falling, tone: 'plain', why: t('inspect.weather.yours') };
  const from = comingFrom(weather.vx, weather.vy);
  const down = weather.rainAt(x, y);
  const storm = weather.thunderAt(x, y) > FORCE.cloud;
  if (down < SHOWER.least) {
    if (weather.cloudAt(x, y) < FORCE.cloud) return { label, value: t('inspect.weather.clear'), why: isExpected(s, x, y) ? t('inspect.weather.coming', { from }) : t('inspect.weather.clear.why') };
    if (storm) return { label, value: t('inspect.weather.storm.dry'), why: t('inspect.weather.dry.why') };
    const thirsty = !world.isDeep(i) && weather.dampAt(x, y) < THUNDER.rain * 2;
    return { label, value: t('inspect.weather.cloudy'), why: thirsty ? t('inspect.weather.desert') : t('inspect.weather.passing', { from }) };
  }
  const kind = weather.snowShare(s, i) > 0.5 ? 'snow' : 'rain';
  const value = storm && kind === 'rain' ? t('inspect.weather.storm') : t(`inspect.weather.${kind}.${stepOf(down, FORCE.rain)}` as StrKey);
  return { label, value: `${value}, ${percent(down)}`, bar: down, tone: 'plain', why: t('inspect.weather.passing', { from }) };
}

/** Weather and wind at a tile. */
export function weatherRows(s: Sim, i: number): InspectorRow[] {
  const { wind } = s;
  const strength = stepOf(wind.strength, FORCE.wind);
  return [
    skyRow(s, i),
    { label: t('inspect.wind'), value: t(`inspect.wind.${strength}` as StrKey, { from: comingFrom(wind.x, wind.y) }), bar: wind.strength, tone: 'plain', why: t('inspect.wind.why') },
  ];
}
