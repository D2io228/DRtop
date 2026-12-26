import type { MouseEvent, ReactNode } from 'react';
import type { IconId } from '../render/icons';
import { Icon } from './Icon';
import { tipProps, type Tip } from './Tooltip';

/** A mouse click must not take keyboard focus, or Space would press the button again. */
function keepFocus(event: MouseEvent): void {
  event.preventDefault();
  // Inside an iframe this also blocked the frame itself from getting the keyboard.
  window.focus();
}

interface ButtonProps {
  tip: Tip;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  /** For toggles and radio-like groups; draws the gold selected state. */
  selected?: boolean;
  /** For the tabs of a panel, which say `selected` instead of `pressed`. */
  tab?: boolean;
  /** For buttons that open something right below them. */
  expanded?: boolean;
}

export function Button({ tip, onClick, children, className = '', selected, tab, expanded }: ButtonProps) {
  return (
    <button
      type="button"
      className={`button ${className}`}
      aria-label={tip.title}
      role={tab ? 'tab' : undefined}
      aria-selected={tab ? selected : undefined}
      aria-pressed={tab ? undefined : selected}
      aria-expanded={expanded}
      onMouseDown={keepFocus}
      onClick={onClick}
      {...tipProps(tip)}
    >
      {children}
    </button>
  );
}

export function IconButton({ icon, ...rest }: Omit<ButtonProps, 'children'> & { icon: IconId }) {
  return (
    <Button {...rest} className={`button-icon ${rest.className ?? ''}`}>
      <Icon id={icon} />
    </Button>
  );
}

interface SwitchProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  cap?: string;
}

/** A whole settings row acts as the switch, so the target is large. */
export function SwitchRow({ label, description, checked, onChange, cap }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="switch-row"
      onMouseDown={keepFocus}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-text">
        <span className="switch-label">
          {label}
          {cap && <Keycap>{cap}</Keycap>}
        </span>
        <span className="switch-desc">{description}</span>
      </span>
      <span className="switch-track">
        <span className="switch-knob" />
      </span>
    </button>
  );
}

interface SegmentProps<T extends string> {
  label: string;
  description: string;
  options: ReadonlyArray<{ id: T; name: string }>;
  value: T;
  onChange: (value: T) => void;
}

/** A settings row with a few named choices. */
export function SegmentRow<T extends string>({ label, description, options, value, onChange }: SegmentProps<T>) {
  return (
    <div className="segment-row" role="radiogroup" aria-label={label}>
      <span className="switch-label">{label}</span>
      <span className="switch-desc">{description}</span>
      <div className="segments">
        {options.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            role="radio"
            className="segment"
            aria-checked={id === value}
            onMouseDown={keepFocus}
            onClick={() => onChange(id)}
          >
            <span className="segment-name">{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Keycap({ children }: { children: ReactNode }) {
  return <kbd className="keycap">{children}</kbd>;
}
