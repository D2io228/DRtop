import { MIST, PRESSURE, STUFF, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { dayOf } from '../planet/Warmth';
import type { InspectorRow } from './model';
import { percent } from './tile';

/** What a barometer shows here, which air lies over the land, and what is in it. */
export function greatAirRows(s: Sim, i: number): InspectorRow[] {
  const { world, planet: { pressure, dust, mist, hail, smoke } } = s;
  const x = (i % world.w) + 0.5;
  const y = Math.floor(i / world.w) + 0.5;
  const c = pressure.cellAt(x, y);
  const { [c]: now } = pressure.field;
  const turned = now - pressure.slow[c];
  const [high, low] = PRESSURE.tells;
  const way = t(turned > PRESSURE.turns ? 'inspect.pressure.rising' : turned < -PRESSURE.turns ? 'inspect.pressure.falling' : 'inspect.pressure.steady');
  const rows: InspectorRow[] = [{
    label: t('inspect.pressure'), value: t('inspect.pressure.value', { n: Math.round(PRESSURE.mean + now), way }),
    why: t(now > high ? 'inspect.pressure.high' : now < low ? 'inspect.pressure.low' : 'inspect.pressure.even'),
  }];
  const mass = Math.round(pressure.mass[c]);
  if (mass !== 0) {
    const kind = mass > 0 ? 'warm' : 'cold';
    rows.push({ label: t('inspect.mass'), value: t(`inspect.mass.${kind}`, { n: Math.abs(mass) }), why: t(`inspect.mass.${kind}.why`) });
  }
  const size = hail.sizeAt(x, y);
  if (size > 0) rows.push({ label: t('inspect.hail'), value: t('inspect.hail.value', { n: size.toFixed(1) }), tone: 'bad', why: t('inspect.hail.why') });
  const thick = dust.at(x, y);
  if (thick > 0.05) rows.push({ label: t('inspect.dust'), value: percent(thick), bar: thick, tone: thick > 0.4 ? 'bad' : 'fair', why: t('inspect.dust.why') });
  const smoky = smoke.at(x, y);
  if (smoky > 0.05) rows.push({ label: t('inspect.smoke'), value: percent(smoky), bar: smoky, tone: smoky > 0.34 ? 'bad' : 'fair', why: t('inspect.smoke.why') });
  const fog = mist.at(x, y);
  if (fog > MIST.shows) rows.push({ label: t('inspect.mist'), value: percent(fog), bar: fog, tone: 'plain', why: t(world.water[i] === WATER.ocean ? 'inspect.mist.sea' : 'inspect.mist.why') });
  return rows;
}

/** What the surface is made of, how warm it is, and how it takes the days and the seasons. */
export function surfaceRow(s: Sim, i: number): InspectorRow {
  const { stuff, noon, night } = dayOf(s, i);
  const { holds, sun } = STUFF[stuff];
  const how = stuff === 'lava' ? 'lava' : sun < -2 ? 'bright' : holds < 30 ? 'quick' : holds > 100 ? 'slow' : 'even';
  const whole = (n: number): string => String(Math.round(n)).replace('-', '−');
  return {
    label: t('inspect.ground'), value: t('inspect.ground.value', { stuff: t(`stuff.${stuff}`), n: whole((noon + night) / 2) }),
    why: t('inspect.ground.why', { noon: whole(noon), night: whole(night), how: t(`inspect.ground.${how}`) }),
  };
}

/** What the ground itself does to the air above it, or null if there is nothing to say. */
export function groundAir({ world, planet: { pressure } }: Sim, i: number): string | null {
  const c = pressure.cellAt(i % world.w, Math.floor(i / world.w));
  const { [c]: town } = pressure.town;
  if (town > 0.15) return t('inspect.local.town');
  if (pressure.bog[c] > 0.35) return t('inspect.local.bog');
  return pressure.woods[c] > 0.4 ? t('inspect.local.woods') : null;
}
