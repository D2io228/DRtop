import { CROP, CROP_AIR, FLOOD, GRASS_AIR, TICKS_PER_YEAR, YEAR } from '../engine/config';
import { seasonOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { cropPace, grassPace, swingAt } from '../sim/Seasons';
import { greatAirRows, groundAir, surfaceRow } from './greatAir';
import type { InspectorRow } from './model';
import { percent, tone, years } from './tile';
import { floodRow } from './water';

const degrees = (n: number): string => String(Math.round(n)).replace('-', '−');

/** What the season makes of the temperature of a place. */
export function airRows(s: Sim, i: number): InspectorRow[] {
  const { world, seasons, tick } = s;
  const off = Math.round(swingAt(tick));
  const season = t(`season.${seasonOf(tick)}`);
  const key = off > 0 ? 'inspect.air.warmer' : off < 0 ? 'inspect.air.colder' : 'inspect.air.even';
  const rows: InspectorRow[] = [
    { label: t('inspect.air'), value: t('inspect.celsius', { n: degrees(seasons.airAt(world, i)) }), why: [t(key, { season, n: Math.abs(off) }), groundAir(s, i)].filter((line) => line !== null).join(' ') },
  ];
  const snow = world.isDeep(i) ? 0 : seasons.snowAt(world, i);
  if (snow > 0.01) {
    rows.push({
      label: t('inspect.snow'), value: percent(snow), bar: snow, tone: 'plain',
      why: world.drift[i] / 255 > snow / 2 ? t('inspect.snow.fresh') : snow < YEAR.deep ? t('inspect.snow.thin', { line: degrees(seasons.line) }) : t('inspect.snow.deep'),
    });
  }
  return [...rows, surfaceRow(s, i), ...greatAirRows(s, i), ...climeRows(s), ...plightRows(s, i)];
}

/** What warms or cools the whole world at the moment, the strongest first. */
function climeRows({ climes, tick }: Sim): InspectorRow[] {
  const off = Math.round(climes.offset);
  if (off === 0) return [];
  const label = t('inspect.climate');
  const value = t(off < 0 ? 'inspect.climate.cold' : 'inspect.climate.warm', { n: Math.abs(off) });
  const main = climes.list.toSorted((a, b) => Math.abs(b.degrees) - Math.abs(a.degrees)).find(({ degrees }) => Math.sign(degrees) === Math.sign(off));
  const cause = main?.cause ?? 'slider';
  return [{ label, value, tone: 'fair', why: t(`inspect.climate.${cause}`, { years: years(Math.max(1, Math.round(((main?.until ?? tick) - tick) / TICKS_PER_YEAR))) }) }];
}

/** Too little water, or too much. */
function plightRows(s: Sim, i: number): InspectorRow[] {
  const { world } = s;
  if (world.flood[i] >= FLOOD.wet) return [floodRow(s, i)];
  const dry = world.dry[i] / 255;
  return dry < 0.12 ? [] : [{ label: t('inspect.drought'), value: percent(dry), bar: dry, tone: dry > 0.5 ? 'bad' : 'fair', why: t('inspect.drought.why') }];
}

/** Why there is less grass than the soil can carry (`limit`, 0..1), as far as the air has to do with it. */
export function grassWeather({ world, seasons }: Sim, i: number, limit: number): string | null {
  const air = seasons.airAt(world, i);
  const n = Math.round(limit * 100);
  return grassPace(air) === 0 ? t('inspect.grass.cold', { n }) : air > GRASS_AIR.hot ? t('inspect.grass.heat', { n }) : null;
}

/** How far the crop on a field has come, and what holds it back. */
export function cropRows({ world, seasons }: Sim, i: number): InspectorRow[] {
  const label = t('inspect.crop');
  const crop = world.crop[i];
  if (crop === CROP.none || world.field[i] === 0) return [];
  const air = seasons.airAt(world, i);
  const pace = cropPace(air);
  if (crop < CROP.sown) return [{ label, value: t('inspect.crop.fallow'), why: pace === 0 ? t('inspect.crop.fallow.frozen') : undefined }];
  if (crop >= CROP.ripe) return [{ label, value: t('inspect.crop.ripe'), bar: 1, tone: 'good', why: t('inspect.crop.ripe.why') }];
  const grown = crop / CROP.ripe;
  const why = pace === 0 ? t('inspect.crop.frozen')
    : pace > 0.95 ? t('inspect.crop.good')
      : t(air < CROP_AIR.good ? 'inspect.crop.cool' : 'inspect.crop.hot', { n: Math.round(pace * 100) });
  return [{ label, value: percent(grown), bar: grown, tone: tone(pace), why }];
}
