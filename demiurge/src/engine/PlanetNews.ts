import { FORCES, HAIL, LOADS } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of the slow forces: rivers that change their ways, seas that rise, ice that comes down. */
export function reportPlanet(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;

  sim.events.on('river.captured', ({ x = 0, y = 0 }) => {
    if (quiet()) return;
    g.stage.fx.labels.add(t('label.captured'), x, y, 'shallow');
    g.toasts.push({ key: 'captured', icon: 'river', tone: 'info', light: true, text: () => t('toast.captured'), action: { x, y } });
  });
  for (const type of ['sea.risen', 'sea.fallen'] as const) {
    sim.events.on(type, ({ data }) => {
      if (quiet()) return;
      const level = Number(data?.level);
      const back = type === 'sea.risen' ? level < 0 : level > 0;
      const text = t(back ? `toast.${type}.back` : `toast.${type}`, { n: (Math.abs(level) * FORCES.meters).toFixed(1) });
      g.toasts.push({ key: 'sea', icon: 'shallowWater', tone: type === 'sea.risen' ? 'warning' : 'info', light: true, text: () => text });
    });
  }
  sim.events.on('dust.began', ({ x = 0, y = 0 }) => {
    if (quiet()) return;
    g.stage.fx.labels.add(t('label.dust'), x, y, 'desert');
    g.toasts.push({ key: 'dust', icon: 'tornado', tone: 'info', light: true, text: () => t('toast.dust'), action: { x, y } });
  });
  sim.events.on('firewhirl', ({ x = 0, y = 0 }) => {
    if (quiet()) return;
    g.stage.fx.labels.add(t('label.firewhirl'), x, y, 'ember');
    g.toasts.push({ key: 'firewhirl', icon: 'fire', tone: 'danger', text: () => t('toast.firewhirl'), action: { x, y } });
  });
  sim.events.on('smoke.over', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) g.toasts.push({ key: 'smoke', icon: 'fire', tone: 'warning', light: true, text: () => t('toast.smoke', { name: String(data?.name) }), action: { x, y } });
  });
  for (const type of ['bridge.fell', 'ice.broke'] as const) {
    sim.events.on(type, ({ data, x = 0, y = 0 }) => {
      if (quiet()) return;
      const n = Number(data?.n);
      g.stage.fx.labels.add(t(type === 'bridge.fell' ? 'label.bridge' : 'label.ice'), x, y, 'shallow');
      if (n >= LOADS.told) g.toasts.push({ key: type, icon: type === 'bridge.fell' ? 'collapse' : 'blizzard', tone: 'warning', light: true, text: () => t(type === 'bridge.fell' ? 'toast.bridge' : 'toast.ice', { n }), action: { x, y } });
    });
  }
  sim.events.on('veil.began', () => {
    if (!quiet()) g.toasts.push({ key: 'veil', icon: 'climate', tone: 'danger', text: () => t('toast.veil') });
  });
  sim.events.on('age.passed', ({ data }) => g.toasts.push({ key: 'age', icon: 'hourglass', tone: 'info', text: () => t('toast.ages', { n: Number(data?.years).toLocaleString('en') }) }));
  sim.events.on('veil.over', () => {
    if (!quiet()) g.toasts.push({ key: 'veil', icon: 'climate', tone: 'success', text: () => t('toast.veil.over') });
  });
  sim.events.on('hail.fell', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [crops, roofs] = [Number(data?.crops), Number(data?.roofs)];
    g.stage.fx.labels.add(t('label.hail', { n: Number(data?.size) }), x, y, 'snow');
    const key = roofs >= HAIL.worth.roofs ? 'toast.hail.roofs' : crops > 0 ? 'toast.hail.crops' : 'toast.hail';
    g.toasts.push({ key: 'hail', icon: 'blizzard', tone: 'warning', light: roofs === 0, text: () => t(key, { name: String(data?.name), n: roofs >= HAIL.worth.roofs ? roofs : crops, size: Number(data?.size) }), action: { x, y } });
  });
  sim.events.on('river.cutoff', ({ x = 0, y = 0 }) => {
    if (!quiet()) g.stage.fx.labels.add(t('label.cutoff'), x, y, 'shallow');
  });
}
