import type { SocietyMode } from '../engine/config';
import { t, type StrKey } from '../engine/strings';
import { houseHex, tongueHex } from '../render/SocietyMap';
import { Button } from './Button';
import { useEngine, useSlice } from './engine';
import { Scale } from './Legend';

const whole = (value: number): string => t('legend.coins', { value });
const share = (value: number): string => `${Math.round(value * 100)} %`;

/** Marks below each scale, and what they count. */
const SCALES_OF: Readonly<Record<Exclude<SocietyMode, 'tongues' | 'houses'>, { readonly marks: number[]; readonly format: (value: number) => string; readonly what: StrKey }>> = {
  wealth: { marks: [0, 20, 45, 90], format: whole, what: 'legend.coins.what' },
  density: { marks: [0, 6, 14, 30], format: whole, what: 'legend.density.what' },
  loyalty: { marks: [0, 25, 50, 75, 100], format: whole, what: 'legend.loyalty.what' },
  sickness: { marks: [0, 0.12, 0.25, 0.45], format: share, what: 'legend.share.what' },
  letters: { marks: [0, 0.3, 0.6, 1], format: share, what: 'legend.share.what' },
  hunger: { marks: [0, 2.5, 5, 10], format: whole, what: 'legend.bread.what' },
  lore: { marks: [0, 2, 4, 6, 8], format: whole, what: 'legend.lore.what' },
};

/** A scale with the first and the last towns, or the families that share the land. */
export function SocietyLegend({ mode }: { mode: SocietyMode }) {
  const rows = useSlice('society');
  const { cmd } = useEngine();
  const family = mode === 'tongues' || mode === 'houses';
  const color = mode === 'tongues' ? tongueHex : houseHex;
  return (
    <>
      {!family && <Scale id={mode} marks={SCALES_OF[mode].marks} format={SCALES_OF[mode].format} />}
      {!family && <p className="legend-note">{t(SCALES_OF[mode].what)}</p>}
      {rows.length === 0 && <p className="legend-note">{t(mode === 'houses' ? 'legend.houses.none' : 'legend.towns.none')}</p>}
      <ul className={family ? 'legend-swatches legend-realms' : 'legend-swatches legend-realms legend-towns'}>
        {rows.map((row) => (
          <li key={row.key}>
            {row.family !== 0 && <span className="legend-swatch" style={{ background: color(row.family) }} />}
            <Button className="person-link" tip={{ title: row.label, desc: t('legend.town.tip') }} onClick={() => cmd.visitCity(row.city)}>
              <span>{row.label}</span>
            </Button>
            <span className="legend-count">{row.value}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
