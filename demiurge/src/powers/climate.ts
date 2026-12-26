import { CLIME } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { callClime, degreesOf } from '../sim/Climes';
import type { PowerDef } from './types';

const signed = (n: number): string => (Math.round(n) > 0 ? `+${Math.round(n)}` : String(Math.round(n)).replace('-', '−'));
const inWorld = ({ s }: { s: Sim }, x: number, y: number): boolean => s.world.at(x, y) >= 0;

/** The dial of the world's temperature. On the map it is a thermometer. */
export const CLIMATE: PowerDef = {
  id: 'climate', category: 'nature', icon: 'climate', nameKey: 'power.climate', descKey: 'power.climate.desc',
  input: 'click', cursor: 'paint', dial: 'climate',
  canApply: inWorld,
  preview({ x, y, out }) {
    out.shape = 'pick';
    out.x = Math.floor(x) + 0.5;
    out.y = Math.floor(y) + 0.5;
    out.tint = 'gold';
  },
  apply({ s, say }, { x, y }) {
    const i = s.world.at(x, y);
    const now = signed(s.seasons.airAt(s.world, i));
    say(t('label.climate', { now, mean: signed(s.world.temperature[i] + s.climes.ahead(s)) }), x, y - 0.6, s.seasons.airAt(s.world, i) < 0 ? 'info' : 'gold');
    s.effects.sound('chime', x, y, 0.35, 1.5);
  },
};

/** Ice for years, or a sun without mercy: both take the whole world. Only one of a kind at a time. */
const spell = (cause: 'iceAge' | 'heatwave', tint: 'info' | 'ember'): PowerDef => ({
  id: cause, category: 'disasters', icon: cause, nameKey: `power.${cause}`, descKey: `power.${cause}.desc`,
  input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
  gauge: (size) => ({ labelKey: 'gauge.degrees', descKey: `gauge.${cause}.desc`, readout: t('gauge.degrees.value', { n: signed(degreesOf(cause, size)) }) }),
  canApply: (ctx, x, y) => inWorld(ctx, x, y) && ctx.s.climes.now(cause) === null,
  preview({ out }) {
    out.shape = 'target';
    out.radius = 3;
    out.tint = tint;
  },
  apply({ s, brush, paused, say }, { x, y }) {
    callClime(s, cause, brush.size);
    s.effects.flash(cause === 'iceAge' ? 0.3 : 0.24, x, y);
    s.effects.burst(cause === 'iceAge' ? 'snow' : 'embers', x, y, 2);
    s.effects.sound(cause === 'iceAge' ? 'freeze' : 'swelter', x, y);
    say(t(paused ? 'label.paused' : `label.${cause}`, { n: signed(degreesOf(cause, brush.size)), years: CLIME[cause].years }), x, y, tint);
  },
});

export const CLIMES_OF_GOD: readonly PowerDef[] = [spell('iceAge', 'info'), spell('heatwave', 'ember')];
