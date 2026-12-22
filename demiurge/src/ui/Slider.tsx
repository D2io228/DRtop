import type { CSSProperties } from 'react';
import { Keycap } from './Button';
import { tipProps } from './Tooltip';

interface SliderProps {
  label: string;
  description: string;
  value: number;
  /** The value as the player reads it. */
  readout: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Double click on the row. */
  onReset?: () => void;
  caps?: readonly string[];
}

/** A labeled range input. The filled part of the track is painted from `--fill`. */
export function Slider({ label, description, value, readout, min, max, step, onChange, onReset, caps }: SliderProps) {
  const fill = `${(((value - min) / (max - min)) * 100).toFixed(1)}%`;
  return (
    <label className="slider" onDoubleClick={onReset} {...tipProps({ title: label, desc: description })}>
      <span className="slider-label">
        {label}
        {caps?.map((cap) => <Keycap key={cap}>{cap}</Keycap>)}
      </span>
      <output className="slider-value">{readout}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': fill } as CSSProperties}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        onPointerUp={(event) => event.currentTarget.blur()}
      />
    </label>
  );
}
