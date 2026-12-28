import { t } from '../engine/strings';
import { PLATE_COLORS, type PlanetMode } from '../render/PlanetMaps';
import { Scale, Swatch } from './Legend';

/** What the colors on the maps of air, sea and crust mean. */
export function PlanetLegend({ mode }: { mode: PlanetMode }) {
  switch (mode) {
    case 'air':
      return <Scale id="temperature" of="air" marks={[-30, 0, 36]} format={(v) => t('legend.celsius', { value: v })} />;
    case 'ground':
      return <Scale id="ground" marks={[-45, 5, 60]} format={(v) => t('legend.celsius', { value: v })} />;
    case 'pressure':
      return <Scale id="pressure" marks={[985, 1013, 1036]} format={(v) => t('legend.hpa', { value: v })} />;
    case 'currents':
      return <Scale id="currents" marks={[0, 1.1]} format={(v) => t(v === 0 ? 'legend.currents.still' : 'legend.currents.fast')} />;
    case 'wells':
      return <Scale id="wells" marks={[0, 1]} format={(v) => t(v === 0 ? 'legend.wells.empty' : 'legend.wells.full')} />;
    case 'wear':
      return <Scale id="wear" marks={[-60, 0, 30]} format={(v) => t(v < 0 ? 'legend.wear.lost' : v > 0 ? 'legend.wear.won' : 'legend.wear.same', { value: v })} />;
    case 'firm':
      return <Scale id="firm" marks={[0, 1]} format={(v) => t(v === 0 ? 'legend.firm.soft' : 'legend.firm.hard')} />;
    case 'hazards':
      return (
        <>
          <Scale id="hazards" marks={[0, 0.5, 1]} format={(v) => t('legend.percent', { value: v * 100 })} />
          <p className="legend-note">{t('legend.hazards.note')}</p>
        </>
      );
    case 'plates':
      return (
        <ul className="legend-swatches">
          <Swatch color={PLATE_COLORS.presses} label={t('legend.plates.presses')} />
          <Swatch color={PLATE_COLORS.parts} label={t('legend.plates.parts')} />
          <Swatch color={PLATE_COLORS.slips} label={t('legend.plates.slips')} />
          <Swatch color={PLATE_COLORS.land} label={t('legend.plates.land')} />
          <Swatch color={PLATE_COLORS.ocean} label={t('legend.plates.ocean')} />
        </ul>
      );
  }
}
