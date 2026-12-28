import { SCALES, type MapModeId, type ScaleId } from '../engine/config';
import { t } from '../engine/strings';
import { tipProps } from './Tooltip';

export function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <li>
      <span className="legend-swatch" style={{ background: color }} />
      {label}
    </li>
  );
}

/** One scale of colors with a few marks below it. */
export function Scale({ id, of, marks, format }: { id: ScaleId; of?: MapModeId; marks: number[]; format: (value: number) => string }) {
  const mode = of ?? (id as MapModeId);
  const stops: ReadonlyArray<readonly [number, string]> = SCALES[id];
  const from = stops[0][0];
  const span = stops[stops.length - 1][0] - from;
  const at = (value: number): string => `${(((value - from) / span) * 100).toFixed(1)}%`;
  return (
    <div className="legend-scale" {...tipProps({ title: t(`mode.${mode}`), desc: t(`mode.${mode}.desc`) })}>
      <div
        className="legend-bar"
        style={{ background: `linear-gradient(to right, ${stops.map(([v, c]) => `${c} ${at(v)}`).join(', ')})` }}
      />
      <div className="legend-marks">
        {marks.map((value) => (
          <span key={value} style={{ left: at(value) }}>
            {format(value)}
          </span>
        ))}
      </div>
    </div>
  );
}
